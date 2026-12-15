'use strict';
// Per-installation settings. Only getSettings()'s allowlisted fields may be returned to the browser.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const official='https://api.openai.com/v1';
const parseURL=require('./api-url.js');
const canRemember=process.platform==='win32';
function problem(message){const e=new Error(message);e.publicMessage=message;throw e}
const failure=e=>({error:e.publicMessage||'AI 接口操作失败，请检查设置和本机文件写入权限。'});
function base(value,mode,consent){
 const dest=parseURL(value,mode);
 if(dest.error)problem(dest.error);
 if(dest.lan&&consent!==true)problem('局域网 HTTP 会明文传输密钥和构筑数据。仅在可信网络中确认后使用。');
 return dest.base
}
function target(c){return parseURL(c.baseURL,c.mode).url}
function modelName(value){
 const model=typeof value==='string'?value.trim():'';
 if(!model||model.length>160||/[\u0000-\u001f\u007f<>]/.test(model))problem('请填写服务商提供的模型名称。');
 return model
}
function keyText(value){
 if(value==null||value==='')return '';
 if(typeof value!=='string'||value.length>4096||!(/^[\x21-\x7E]*$/).test(value.trim()))problem('密钥格式错误，请检查空格和换行。');
 return value.trim();
}

// Send the key only through stdin. DPAPI binds the ciphertext to this Windows account
// and to the exact API destination. Changing the settings file cannot retarget a saved key.
function crypt(c,value,decrypt=false){
 if(!canRemember)problem('当前系统只支持本次使用密钥。');
 const operation=decrypt?'Unprotect':'Protect';
 const script="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+
  "$parts=[Console]::In.ReadToEnd().Split(':');"+
  "$result=[Security.Cryptography.ProtectedData]::"+operation+"([Convert]::FromBase64String($parts[0]),[Convert]::FromBase64String($parts[1]),[Security.Cryptography.DataProtectionScope]::CurrentUser);"+
  "[Console]::Out.Write([Convert]::ToBase64String($result))";
 const bytes=decrypt?value:Buffer.from(value,'utf8').toString('base64');
 const entropy=crypto.createHash('sha256').update(JSON.stringify(['atlas-v1',target(c),c.model])).digest('base64');
 const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const result=cp.spawnSync(ps,['-NoProfile','-NonInteractive','-Command',script],
  {windowsHide:true,input:bytes+':'+entropy,encoding:'utf8',timeout:9000,maxBuffer:32768});
 if(result.status!==0||!result.stdout||!/^[A-Za-z0-9+/]+=*$/.test(result.stdout.trim()))
  problem('Windows 无法加密或解密密钥。请重新输入密钥并取消记住。');
 return decrypt?Buffer.from(result.stdout.trim(),'base64').toString('utf8'):result.stdout.trim()
}
function defaults(){
 const useAPI=process.env.ATLAS_AI_PROVIDER==='openai';
 const mode=useAPI?'responses':'codex',model=useAPI?process.env.ATLAS_AI_MODEL||'':'';
 const revision=crypto.createHash('sha256').update(JSON.stringify(['default-v1',mode,model])).digest('hex').slice(0,24);
 return {mode,baseURL:official,model,key:useAPI?process.env.OPENAI_API_KEY||'':'',source:useAPI?'env':'default',revision,remember:false};
}
function load(file){
 if(!fs.existsSync(file))return defaults();
 try{
  const a=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!['responses','chat','codex'].includes(a.mode)||!/^[a-f0-9]{24}$/.test(a.revision))throw Error();
  const c={mode:a.mode,revision:a.revision,source:'local',key:'',remember:false,baseURL:official,model:''};
  if(c.mode==='codex')return c;
  c.baseURL=base(a.baseURL,a.mode,a.allowLanHttp);c.model=modelName(a.model);
  c.requiresKey=!!a.requiresKey;
  if(a.protectedKey){
   try{c.key=keyText(crypt(c,a.protectedKey,true));c.remember=!!c.key}
   catch{c.warning='未能解密本机密钥，请在接口设置里重新填写。';c.requiresKey=true}
  }
  return c
 }catch{
  // Do not send a profile to a fallback API after a malformed local configuration.
  return {...defaults(),mode:'codex',source:'local',key:'',model:'',revision:'invalid',warning:'接口配置文件无效，请重新保存设置。'}
 }
}
function verifyKey(c){
 if(c.mode==='codex')return;
 const dest=parseURL(c.baseURL,c.mode);
 if(!c.key&&(c.requiresKey||!(dest.local||dest.lan)))
  problem('请在 AI 接口设置填写密钥。更换接口地址或类型后需要重新输入。');
}
function candidate(body,current){
 if(!body||typeof body!=='object'||Array.isArray(body))problem('无效的接口设置。');
 if(body.revision!=null&&body.revision!==current.revision)problem('接口设置已变化，请重新打开设置。');
 if(body.clear===true)return defaults();
 const mode=body.mode;
 if(!['responses','chat','codex'].includes(mode))problem('请选择正确的接口类型。');
 const c={mode,baseURL:official,model:'',source:'local',revision:crypto.randomBytes(12).toString('hex'),key:'',remember:false};
 if(mode==='codex')return c;
 c.baseURL=base(body.baseURL,mode,body.allowLanHttp);c.model=modelName(body.model);
 const same=mode===current.mode&&c.baseURL===current.baseURL;
 c.key=keyText(body.apiKey)||(same?current.key:'');
 c.requiresKey=!!c.key||!!(same&&current.requiresKey);
 verifyKey(c);
 c.remember=body.remember===true&&!!c.key;
 return c
}

async function invoke(c,prompt,schema){
 verifyKey(c);
 const model=modelName(c.model),headers={'Content-Type':'application/json'};
 if(c.key)headers.Authorization='Bearer '+keyText(c.key);
 let body;
 if(c.mode==='responses'){
  body={model,store:false,input:prompt};
  if(schema)body.text={format:{type:'json_schema',name:'advice',strict:true,schema}};
 }else{
  const messages=[];
  if(schema)messages.push({role:'system',content:'只输出一个符合以下 JSON Schema 的 JSON 对象，所有必填字段都要返回。\n'+JSON.stringify(schema)});
  messages.push({role:'user',content:prompt});
  body={model,messages};
 }
 let data;
 try{
  const res=await fetch(target(c),{method:'POST',redirect:'manual',signal:AbortSignal.timeout(schema?145000:25000),headers,body:JSON.stringify(body)});
  if(res.status>=300&&res.status<400)problem('接口返回重定向，已停止请求。请填写反代最终的 API 地址。');
  if(!res.ok){
   const msg=({400:'请检查模型名和接口格式。',401:'请检查密钥。',403:'请检查密钥和模型访问权限。',404:'请检查模型名和预览路径。反代只支持 /v1/chat/completions 时请选择 Chat Completions。',405:'请核对反代的 POST 路径和所选协议。',502:'反代无法连接上游模型服务，请检查反代日志。',503:'上游服务暂不可用。',504:'反代等待上游模型超时。',429:'请稍后重试或检查额度。'})[res.status];
   problem('AI 接口返回 '+res.status+'。'+(msg||'请检查服务商和接口配置。'));
  }
  if(/text\/event-stream/i.test(res.headers.get('content-type')||''))problem('反代返回了流式响应，请开启非流式 JSON 输出。');
  data=await res.json();
 }catch(e){
  if(e.publicMessage)throw e;
  if(e.name==='TimeoutError')problem('AI 接口响应超时，请稍后重试。');
  if(e instanceof SyntaxError)problem('接口未返回 JSON，请核对预览路径，确认填的是 API 地址而非反代管理页。');
  const code=e.cause?.code;
  if(code==='ECONNREFUSED')problem('连接被拒绝，请检查反代是否已启动、监听地址和端口。若使用 localhost，可尝试 127.0.0.1。');
  if(code==='ENOTFOUND'||code==='EAI_AGAIN')problem('无法解析接口域名，请检查主机名。');
  if(['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','ENETUNREACH','EHOSTUNREACH'].includes(code))problem('无法连接到反代，请检查网络、端口和服务监听地址。');
  if(code==='ERR_SSL_WRONG_VERSION_NUMBER')problem('TLS 握手失败，请核对反代端口使用 HTTP 还是 HTTPS。');
  problem('AI 接口连接失败，请核对网络、端口和 HTTPS 证书。')
 }
 const raw=c.mode==='responses'?
  (data?.output_text||(Array.isArray(data?.output)&&data.output.flatMap(o=>o?.content||[]).find(o=>o?.type==='output_text')?.text)):
  data?.choices?.[0]?.message?.content;
 if(typeof raw!=='string'||!raw.trim())problem('AI 接口没有返回可用文本，请检查接口类型和模型。');
 if(c.key&&raw.includes(c.key))problem('AI 接口返回了敏感内容，已丢弃本次结果。');
 return raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i,'$1')
}

function createSettings(directory=path.join(__dirname,'profiles')){
 const file=path.join(directory,'ai-settings.json');
 let current=load(file),testing=false;
 function getSettings(){
  const {mode,baseURL,model,remember,revision,source,warning}=current;
  return {mode,baseURL,model,remember,revision,source,canRemember,hasKey:!!current.key,...(warning?{warning}:{})}
 }
 function applySettings(body){
  let tmp;
  try{
   const c=candidate(body,current);
   if(body.clear===true)fs.rmSync(file,{force:true});
   else{
    const {mode,baseURL,model,revision,requiresKey}=c;
    const record={mode,baseURL,model,revision,requiresKey};
    if(mode!=='codex'&&parseURL(baseURL,mode).lan)record.allowLanHttp=true;
    if(c.remember)record.protectedKey=crypt(c,c.key);
    fs.mkdirSync(directory,{recursive:true});
    tmp=file+'.'+revision+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(record),{mode:0o600,flag:'wx'});
    fs.renameSync(tmp,file)
   }
   current=c;return getSettings()
  }catch(e){if(tmp)try{fs.rmSync(tmp,{force:true})}catch{}return failure(e)}
 }
 async function testSettings(body){
  if(testing)return {error:'已有连接测试正在执行。'};
  testing=true;
  try{
   const c=candidate(body,current);
   if(body.clear||c.mode==='codex')problem('请选择 API 类型后再测试连接。');
   await invoke(c,'Reply only with OK.');
   return {ok:true,message:'已收到模型回复，未发送角色资料。生成完整报告还需模型支持 JSON 输出。'}
  }catch(e){return failure(e)}finally{testing=false}
 }
 async function runAPI(prompt,schema,revision){
  if(current.mode==='codex'||current.revision!==revision)problem('AI 接口设置已变化，请刷新后重试。');
  return invoke(current,prompt,schema)
 }
 return {getSettings,applySettings,testSettings,runAPI}
}
module.exports={...createSettings(),createSettings};

'use strict';
// Per-installation settings. Only getSettings()'s allowlisted fields may be returned to the browser.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const official='https://api.openai.com/v1';
const endpoint={responses:'/responses',chat:'/chat/completions'};
const canRemember=process.platform==='win32';
function problem(message){const e=new Error(message);e.publicMessage=message;throw e}
const failure=e=>({error:e.publicMessage||'AI 接口操作失败，请检查设置和本机文件写入权限。'});
const local=url=>['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname);

function base(value,mode){
 const raw=typeof value==='string'?value.trim():'';
 if(!raw||raw.length>512||!/^(?:https?):\/\//i.test(raw)||/[\s\\?#@]/.test(raw))
  problem('请填写完整的接口地址，不要在地址里放密钥、参数或片段。');
 let u;
 try{u=new URL(raw)}catch{problem('接口地址格式有误。')}
 if(u.username||u.password||!(u.protocol==='https:'||u.protocol==='http:'&&local(u.href)))
  problem('远程接口需要 HTTPS。本机可用 http://127.0.0.1 或 http://localhost。');
 const p=u.pathname.replace(/\/+$/,'');
 const suffix=Object.values(endpoint).find(s=>p.endsWith(s));
 if(suffix&&suffix!==endpoint[mode])problem('地址末尾与所选接口类型不一致，请切换类型或只填写基础地址。');
 const prefix=suffix?p.slice(0,-suffix.length):p;
 // Non-standard root endpoints must remain distinguishable from a bare API hostname.
 return u.origin+(prefix||(suffix?suffix:'/v1'));
}
function target(c){return c.baseURL.endsWith(endpoint[c.mode])?c.baseURL:c.baseURL+endpoint[c.mode]}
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
  c.baseURL=base(a.baseURL,a.mode);c.model=modelName(a.model);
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
 if(c.mode!=='codex'&&!c.key&&(c.requiresKey||!local(c.baseURL)))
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
 c.baseURL=base(body.baseURL,mode);c.model=modelName(body.model);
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
  const res=await fetch(target(c),{method:'POST',redirect:'error',signal:AbortSignal.timeout(schema?145000:25000),headers,body:JSON.stringify(body)});
  if(!res.ok){
   const msg=({400:'请检查模型名和接口格式。',401:'请检查密钥。',403:'请检查密钥和模型访问权限。',404:'请检查接口地址和模型名。',429:'请稍后重试或检查额度。'})[res.status];
   problem('AI 接口返回 '+res.status+'。'+(msg||'请检查服务商和接口配置。'));
  }
  data=await res.json();
 }catch(e){
  if(e.publicMessage)throw e;
  if(e.name==='TimeoutError')problem('AI 接口响应超时，请稍后重试。');
  if(e instanceof SyntaxError)problem('AI 接口未返回 JSON，请检查接口地址。');
  problem('AI 接口连接失败，请确认网络、地址和证书。出于密钥保护，接口不能重定向。')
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

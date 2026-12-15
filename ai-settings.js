'use strict';

// Only the non-secret view of the local service is kept in the page.
const aiSettingsUI = (() => {
 const official='https://api.openai.com/v1';
 const modes={codex:'本机 Codex',responses:'Responses',chat:'Chat Completions'};
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let current=null,unavailable=false;
 function read(data){
  if(!data||!Object.hasOwn(modes,data.mode))throw Error();
  const {mode,baseURL,model,hasKey,remember,revision,canRemember,source,warning}=data;
  return {mode,baseURL:baseURL||official,model:model||'',hasKey:!!hasKey,remember:!!remember,
   revision:revision||'default',canRemember:!!canRemember,source,warning:typeof warning==='string'?warning:''};
 }
 async function request(path='',body){
  const headers={'X-Journal':'1'};
  if(body)headers['Content-Type']='application/json';
  const res=await fetch('/api/ai-settings'+path,{method:body?'POST':'GET',headers,
   body:body?JSON.stringify(body):undefined,redirect:'error',mode:'same-origin',cache:'no-store',
   signal:AbortSignal.timeout(path?60000:body?20000:4000)});
  const data=await res.json();
  if(!res.ok&&!data?.error)throw Error();
  return data;
 }
 async function load(){
  if(!online)return;
  try{current=read(await request());unavailable=false}
  catch{unavailable=true}
 }
 function summary(){
  if(!online)return '离线预览';
  if(unavailable)return '暂时无法读取本机设置';
  if(!current||current.mode==='codex')return modes.codex;
  let host='';
  try{host=new URL(current.baseURL).host}catch{}
  return [current.model||modes[current.mode],host].filter(Boolean).join(' · ');
 }
 function panel(){
  const desc=!online?'启动本机服务后可设置 OpenAI 或兼容接口。':
   unavailable?'请检查本机服务是否为最新版本。':
   !current||current.mode==='codex'?'可切换到 OpenAI 或兼容接口，填写地址、模型和密钥。':
   modes[current.mode]+' · '+(current.source==='env'?'使用环境配置':current.hasKey?current.remember?'密钥已在本机加密保存':'密钥仅在本次服务运行期间有效':'未配置密钥');
  return `<section class="panel aiConfigBar" aria-label="AI 服务">
    <div><div class="aiConfigName"><span>当前服务</span><b>${escape(summary())}</b></div><small>${escape(current?.warning||desc)}</small></div>
    <button type="button" id="openAISettings" aria-haspopup="dialog" onclick="openAISettings()">AI 接口设置 ${icon('next')}</button>
   </section>`;
 }
 function open(){
  const initial=current||{mode:'codex',model:'',baseURL:official};
  const disabled=!online||unavailable||!current;
  show(`<h2 id="aiSettingsTitle">${icon('coach')} AI 接口设置</h2>
   <form method="dialog" id="aiSettingsForm" autocomplete="off" aria-labelledby="aiSettingsTitle">
    <p class="apiCurrent">${!online?'离线模式仅供预览。请启动本机服务并导入构筑后再配置。':disabled?'无法读取设置，请检查本机服务后刷新页面。':'当前使用 '+escape(summary())+'。保存后对本机所有构筑生效。'}</p>
    <fieldset ${disabled?'disabled':''}>
     <label>接口协议
      <select name="mode">
       <option value="responses">OpenAI · Responses</option>
       <option value="chat">OpenAI 兼容 · Chat Completions</option>
       <option value="codex">本机 Codex</option>
      </select>
     </label>
     <div id="apiFields">
      <label>接口地址（Base URL）
       <input name="baseURL" type="text" dir="ltr" inputmode="url" required maxlength="512" spellcheck="false" autocapitalize="off" placeholder="${official}" aria-describedby="apiEndpoint">
      </label>
      <small id="apiEndpoint"></small>
      <small>本机反代示例 <code>http://127.0.0.1:1234/v1</code>。粘贴完整端点会匹配协议。只提供聊天接口的反代请选择 Chat Completions。</small>
      <label class="apiRemember" id="apiLanWarning" hidden><input type="checkbox" name="allowLanHttp">我信任此局域网和反代，允许通过 HTTP 明文传输密钥和构筑数据。</label>
      <label>密钥（API Key）
       <input name="apiKey" type="password" dir="ltr" maxlength="4096" autocomplete="new-password" spellcheck="false" autocapitalize="off" aria-describedby="apiKeyHelp">
      </label>
      <small id="apiKeyHelp"></small>
      <label class="apiRemember" ${initial.canRemember?'':'hidden'}><input type="checkbox" name="remember">在此 Windows 账户下加密保存密钥</label>
      <p class="apiNote">仅填写你信任的服务地址。分析时会发送构筑数据和问卷回答。测试仅发送简短请求，可能消耗少量额度。</p>
      <label for="apiModelName">模型名称</label>
      <div class="modelRow"><input name="model" id="apiModelName" type="text" dir="ltr" required maxlength="160" spellcheck="false" autocapitalize="off" placeholder="手填或从接口选择模型 ID">
       <button id="apiModels" type="button">读取模型</button></div>
      <select id="modelChoices" aria-label="选择接口返回的模型" hidden></select>
      <small>读取列表只向上方服务请求 /models，不发送构筑。选好后请测试连接。</small>
     </div>
     <p id="apiCodex" hidden>使用本机 Codex CLI 的登录状态。保存后可直接在 AI 顾问中生成方案。</p>
     <details id="apiHistory"><summary>本次启动的 API 用量</summary><small>仅在内存保留最近 30 次模型请求。用量来自接口，未返回时标为未知。连接成功不代表分析通过验证。</small><div></div></details>
     <div id="apiFeedback" role="status" aria-live="polite"></div>
     <div class="apiActions">
      <button id="apiReset" type="button" ${initial.source==='local'?'':'hidden'}>恢复默认</button>
      <button id="apiTest" type="button">测试连接</button>
      <button class="gold" type="submit">保存设置</button>
     </div>
    </fieldset>
   </form>`);
  const form=modal.querySelector('#aiSettingsForm'),find=q=>form.querySelector(q);
  const mode=form.elements.mode,url=form.elements.baseURL,model=form.elements.model,key=form.elements.apiKey,remember=form.elements.remember;
  const fields=find('#apiFields'),test=find('#apiTest'),reset=find('#apiReset'),feedback=find('#apiFeedback'),group=find('fieldset');
  const choices=find('#modelChoices'),history=find('#apiHistory');
  function clearChoices(){choices.hidden=true;choices.replaceChildren()}
  choices.onchange=()=>{if(choices.value){model.value=choices.value;update()}};
  history.ontoggle=async()=>{
   if(!history.open||disabled)return;
   const box=history.querySelector('div');
   box.textContent='正在读取…';
   try{
    const {records}=await request('/usage');
    box.textContent=records.length?'':'暂无 API 请求。';
    for(const r of records){
     const row=document.createElement('p'),name=document.createElement('b'),details=document.createElement('small');
     name.textContent=r.model+' · '+r.kind+' · '+(r.ok?'已收到回复':'未完成');
     details.textContent=new Date(r.at).toLocaleTimeString()+'　'+(r.ms/1000).toFixed(1)+' 秒　输入 '+(r.input??'未知')+' / 输出 '+(r.output??'未知')+' tokens';
     row.append(name,details);box.append(row)
    }
   }catch{box.textContent='用量读取失败。'}
  };
  // A Codex user opens this dialog to configure an API. Show the address immediately.
  mode.value=initial.mode==='codex'?'responses':initial.mode;
  url.value=initial.baseURL||official;
  model.value=initial.mode==='codex'?'':initial.model;
  remember.checked=!!initial.remember&&!!initial.canRemember;
  const consent=form.elements.allowLanHttp;
  const saved=atlasApiURL(initial.baseURL,initial.mode);
  consent.checked=!!saved.lan;
  let confirming=false;
  function status(message='',error=false){
   feedback.classList.toggle('apiError',error);
   feedback.textContent=message;
   if(message)feedback.scrollIntoView({block:'nearest'});
  }
  function update(){
   confirming=false;reset.textContent='恢复默认';status();
   const codex=mode.value==='codex';
   test.hidden=fields.hidden=codex;
   find('#apiCodex').hidden=!codex;
   for(const el of [url,model,key,remember])el.disabled=codex;
   if(codex){consent.disabled=true;return}
   const dest=atlasApiURL(url.value,mode.value);
   const same=!dest.error&&initial.mode===mode.value&&dest.base===saved.base;
   const reuse=same&&initial.hasKey,optional=dest.local||dest.lan;
   const hint=dest.wildcard?'0.0.0.0 是监听地址，已按同机反代处理。':'';
   find('#apiEndpoint').textContent=dest.error||hint+'请求将发往 '+dest.url;
   find('#apiEndpoint').classList.toggle('apiError',!!dest.error);
   url.setCustomValidity(dest.error||'');
   find('#apiLanWarning').hidden=consent.disabled=!dest.lan;
   consent.required=!!dest.lan;
   key.required=!reuse&&!optional;
   key.placeholder=reuse?'已配置，留空沿用原密钥':optional?'反代未启用鉴权时可留空':'粘贴当前服务的 API Key';
   find('#apiKeyHelp').textContent=initial.hasKey&&!same&&!optional?'更改地址或协议后需重新填写密钥。':
    remember.checked?'密钥由 Windows 加密保存，仅限当前系统账户使用。':
    reuse&&initial.source==='env'?'留空使用服务端环境变量中的密钥。':'密钥默认只在本机服务运行期间有效。';
  }
  update();
  form.oninput=e=>{
   if([url,mode,key,consent].includes(e.target))clearChoices();
   if(e.target===model)choices.value=model.value;
   if(e.target===url||e.target===mode){key.value='';consent.checked=false}
   if(e.target===url){
    const {detected}=atlasApiURL(url.value,mode.value);
    if(detected)mode.value=detected;
   }
   update();
  };
  modal.addEventListener('close',()=>{key.value=''}, {once:true});
  async function send(action){
   if(disabled||group.disabled)return;
   const clear=action==='clear',testing=action==='test',listing=action==='models';
   if(listing){
    clearChoices();
    if(![url,consent,key].every(el=>el.reportValidity()))return
   }else if(!clear&&!form.reportValidity())return;
   const body=clear?{clear:true}:mode.value==='codex'?{mode:'codex'}:{
    mode:mode.value,baseURL:url.value.trim(),allowLanHttp:!consent.disabled&&consent.checked,model:model.value.trim(),apiKey:key.value.trim(),remember:remember.checked&&!!initial.canRemember};
   body.revision=initial.revision;
   group.disabled=true;
   status(listing?'正在读取可用模型…':testing?'正在测试连接…':'正在保存…');
   try{
    const data=await request(listing?'/models':testing?'/test':'',body);
    if(listing&&(!modal.open||!form.isConnected))return;
    if(data.error){
     if(String(data.error).includes('设置已变化')){await load();onAISettingsChanged()}
     status(String(data.error),true);return;
    }
    if(listing){
     choices.add(new Option('选择模型（共 '+data.total+' 个'+(data.total>data.models.length?'，显示前 '+data.models.length+' 个':'')+'）',''));
     for(const id of data.models)choices.add(new Option(id,id));
     choices.hidden=false;
     if(data.models.includes(model.value))choices.value=model.value;
     status('已读取模型。列表可能包含不支持文本分析的模型，未修改原设置。');
     return
    }
    if(testing){
     status(data.ok?'连接成功。保存设置后即可使用。':'未能确认连接，请检查接口地址和模型。',!data.ok);
     return;
    }
    current=read(data);
    key.value='';
    if(form.isConnected&&modal.open)modal.close();
    onAISettingsChanged();
   }catch{
    status(listing?'未能读取模型，仍可手填模型 ID。':testing?'测试未完成，请检查本机服务和网络。':'无法确认保存结果，请刷新页面检查本机设置。',true);
   }finally{
    group.disabled=false;
    if(!modal.open||!form.isConnected)key.value='';
   }
  }
  form.onsubmit=e=>{e.preventDefault();send('save')};
  test.onclick=()=>send('test');
  find('#apiModels').onclick=()=>send('models');
  reset.onclick=()=>{
   if(confirming){send('clear');return}
   confirming=true;reset.textContent='确认恢复';
   status('恢复默认会清除自定义接口和本机保存的密钥。再次点击确认。',true);
  };
 }
 return {panel,open,load,mode:()=>current?.mode,revision:()=>current?.revision||'default'};
})();
function loadAISettings(){return aiSettingsUI.load()}
function aiSettingsRevision(){return aiSettingsUI.revision()}
function aiSettingsPanel(){return aiSettingsUI.panel()}
function openAISettings(){aiSettingsUI.open()}

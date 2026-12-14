'use strict';
// Reference material belongs to the active character. Importing never requests a URL.
const journalGuide = (() => {
 const maxLength=8000,maxFile=256*1024;
 const escape=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 function redact(value){
  return String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
   .replace(/[\x00-\x08\x0b-\x1f\x7f\u200b\u202a-\u202e\u2066-\u2069]/g,'')
   .replace(/(?:https?:\/\/|www\.)[^\s<>"'，。；、！？）】]+/gi,'[链接已移除]')
   .replace(/(?:#?\/share\/|分享码\s*[:：=]?\s*|share_code["']?\s*[:=]\s*["']?)[A-Za-z0-9_-]{12,}/gi,'[分享码已移除]')
   .replace(/(?:\b(?:sk|rk|pk|sess)-[A-Za-z0-9_-]{8,}|\b(?:gh[pousr]_|github_pat_|AIza)[A-Za-z0-9_-]{12,}|(?:\bBearer\s+|(?:api[_ -]?key|access[_ -]?token|密钥|令牌)["']?\s*[:：=]\s*["']?)[^\s"',，；。]+)/gi,'[密钥已移除]')
   .replace(/[A-Za-z0-9_-]{48,}/g,'[长标识已移除]').trim()
 }
 function sourceURL(value){
  if(!value)return '';
  if(typeof value!=='string'||value.length>500||!/^https:\/\//i.test(value)||/[\s\\]/.test(value))throw Error('请填写公开的 HTTPS 地址，或留空。');
  let u;
  try{u=new URL(value)}catch{throw Error('来源地址格式有误。')}
  if(u.username||u.password||u.port||!/\.[a-z]{2,}$/i.test(u.hostname)||/\.(local|localhost|internal|lan|home)$/i.test(u.hostname))throw Error('仅支持公开的 HTTPS 来源地址。');
  u.search='';u.hash='';
  let path;
  try{path=decodeURIComponent(u.pathname)}catch{throw Error('来源路径格式有误。')}
  if(u.href.length>500||redact(path)!==path||/\/helper\/poe2\/?$/i.test(path))throw Error('请移除来源地址中的分享码或密钥。');
  return u.href
 }
 function normalize(raw){
  if(!raw||typeof raw.text!=='string')throw Error('请先粘贴攻略正文或选择文件。');
  const original=raw.text.trim(),text=redact(original),initial=String(raw.title??'').trim();
  const title=redact(initial).replace(/\s+/g,' ')||'我的流派攻略';
  const source=sourceURL(String(raw.source??'').trim());
  if(original.length>maxLength)throw Error('正文最多 8,000 字，请保留适合当前阶段的部分。');
  if(title.length>80)throw Error('攻略标题最多 80 字。');
  if(!text.replace(/\[(链接|分享码|密钥|长标识)已移除\]/g,'').trim())throw Error('需要可读的攻略正文。请复制文档内容，链接只作来源备注。');
  return {title,text,source}
 }
 function current(){
  try{return normalize(saved.importGuide)}catch{return null}
 }
 function panel(){
  const g=current();
  return '<section class="panel guideCard" aria-label="流派攻略"><div><div class="guideName"><span>流派攻略</span><b>'+
   (g?escape(g.title):'导入自己的 BD 攻略')+'</b></div><small>'+
   (g?'已保存 '+g.text.length.toLocaleString('zh-CN')+' 字，下次提交分析时将对照当前构筑。':'粘贴攻略或选择 TXT、Markdown 文件，让 AI 对照你的技能、天赋和装备。')+
   '</small></div><button type="button" id="guideOpen" aria-haspopup="dialog" onclick="journalGuide.open()">'+
   (g?'查看与编辑':'导入攻略')+' '+icon('next')+'</button></section>'
 }
 function commit(g){
  if(g)saved.importGuide=g;
  else delete saved.importGuide;
  // The previous report's cache key may contain the old guide.
  delete saved.analysis;
  saved.autoCoach=false;
  save();modal.close();onGuideChanged()
 }
 function open(){
  const prev=current();
  show('<h2 id="guideHeading">流派攻略</h2>'+
   '<form id="guideForm" method="dialog" aria-labelledby="guideHeading" autocomplete="off">'+
   '<p>保存在当前构筑中。换流派时可重新导入。</p>'+
   '<label>标题（选填）<input name="guideTitle" maxlength="80" placeholder="例如 冰霜法师 · 异界前期"></label>'+
   '<div class="guideCaption"><label for="guideText">攻略正文</label><button type="button" id="guideBrowse">选择 TXT / MD 文件</button></div>'+
   '<input type="file" id="guideFile" accept=".txt,.md,.markdown" hidden>'+
   '<textarea name="guideText" id="guideText" rows="7" spellcheck="false" placeholder="可粘贴主技能与辅助、关键天赋、装备门槛、过渡方案。请勿填写账号信息或密钥。"></textarea>'+
   '<div class="guideCaption"><small>UTF-8 文件，最大 256 KB</small><small id="guideCount"></small></div>'+
   '<label>来源链接（选填，仅供回看）<input name="guideSource" type="url" maxlength="500" placeholder="https://docs.qq.com/doc/…" spellcheck="false"></label>'+
   '<small>手记不会抓取链接。腾讯文档请复制正文，或导出为纯文本。来源中的查询参数和片段会被移除。</small>'+
   '<details id="guidePreview"><summary>预览保存内容</summary><b></b><pre></pre><a target="_blank" rel="noreferrer noopener" hidden>查看来源 ↗</a></details>'+
   '<small>点击保存不会调用 AI。提交分析时，攻略标题和正文会发送至所选模型。修改后需重新选择是否自动分析。</small>'+
   '<p id="guideStatus" role="status" aria-live="polite"></p>'+
   '<div class="guideButtons"><button type="button" id="guideRemove" '+(prev?'':'hidden')+'>移除攻略</button>'+
   '<button type="button" id="guideCancel">取消</button><button type="submit" class="gold">保存攻略</button></div></form>');
  const form=modal.querySelector('#guideForm'),q=sel=>form.querySelector(sel);
  const {guideTitle:title,guideText:body,guideSource:source}=form.elements;
  const file=q('#guideFile'),preview=q('#guidePreview'),status=q('#guideStatus'),remove=q('#guideRemove'),submit=q('[type=submit]');
  if(!prev&&typeof isMain==='function'&&isMain()&&J.guide&&online){
   const local=document.createElement('button');
   local.id='guideFromLocal';local.type='button';local.textContent='填入原攻略';
   q('#guideBrowse').before(local);
   local.onclick=async()=>{
    if(body.value.trim()||title.value.trim()||source.value.trim()){status.textContent='请先清空输入框，以免覆盖正在编辑的内容。';return}
    local.disabled=true;
    const token=++version;
    try{
     const response=await fetch('/api/local-guide/main',{headers:linkHeaders});
     if(!response.ok)throw Error();
     const {text}=await response.json();
     if(token!==version||!modal.open||!form.isConnected)return;
     title.value=text.split(/\r?\n/)[0].slice(0,80);source.value=J.guide;body.value=text;
     update();local.hidden=true
    }catch{status.textContent='原攻略暂不可用，可粘贴正文或选择文件。'}
    finally{local.disabled=false}
   }
  }
  if(prev){title.value=prev.title;body.value=prev.text;source.value=prev.source}
  let confirms=false,version=0;
  function update(){
   version++;
   confirms=false;remove.textContent='移除攻略';status.textContent='';
   const size=body.value.trim().length;
   q('#guideCount').textContent=size.toLocaleString('zh-CN')+' / 8,000 字';
   q('#guideCount').classList.toggle('guideWarn',size>maxLength);
   const ref=q('#guidePreview a');
   ref.hidden=true;ref.removeAttribute('href');
   q('#guidePreview b').textContent='';q('#guidePreview pre').textContent='';
   submit.disabled=true;
   try{
    const g=normalize({title:title.value,text:body.value,source:source.value});
    if(g.text!==body.value.trim()||g.title!==title.value.trim()&&title.value.trim())status.textContent='已处理疑似密钥、分享码、链接或格式字符。请打开预览核对。';
    q('#guidePreview b').textContent=g.title;q('#guidePreview pre').textContent=g.text;
    if(g.source){ref.href=g.source;ref.hidden=false}
    submit.disabled=false;return g
   }catch(e){if(size||source.value)status.textContent=e.message;return null}
  }
  form.oninput=e=>{if(e.target!==file)update()};
  q('#guideBrowse').onclick=()=>file.click();
  file.onchange=async()=>{
   const selected=file.files[0];file.value='';if(!selected)return;
   const token=++version;
   if(!/\.(txt|md|markdown)$/i.test(selected.name)||selected.size>maxFile){status.textContent='请选择不超过 256 KB 的 TXT 或 Markdown 文件。';return}
   try{
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());
    if(token!==version||!form.isConnected||!modal.open)return;
    if(!raw.trim()||raw.includes('\0'))throw Error();
    body.value=raw;
    title.value=redact(selected.name.replace(/\.[^.]+$/,'')).slice(0,80);
    source.value='';
    update();preview.open=true
   }catch{if(token===version)status.textContent='文件为空或编码不支持，请另存为 UTF-8 纯文本。'}
  };
  remove.onclick=()=>{
   if(confirms){commit(null);return}
   confirms=true;remove.textContent='确认移除';status.textContent='移除后会同时清除本机当前构筑的旧分析。再次点击确认。'
  };
  q('#guideCancel').onclick=()=>modal.close();
  form.onsubmit=e=>{
   e.preventDefault();
   const g=update();if(!g)return;
   if(JSON.stringify(g)===JSON.stringify(prev)){modal.close();return}
   commit(g)
  };
  update()
 }
 return {current,panel,open,normalize,redact}
})();
function guidePanel(){return journalGuide.panel()}
function guideInput(){return journalGuide.current()}
function guideReport(report){
 const guide=guideInput();
 if(!guide||!report)return '';
 const rows=report.guideCheck||[];
 return '<section class="guideReport panel"><h3>攻略对照</h3><small>'+cleanText(guide.title)+'</small>'+
  (rows.length?rows.map(row=>'<div><b>'+cleanText(row.status)+'</b><div><strong>「'+cleanText(row.quote)+'」</strong><p>'+
   cleanText(row.note)+'</p></div></div>').join(''):'<p>模型没有提供能从原文核实的摘录。可在「查看与编辑」中缩短攻略后重新分析。</p>')+'</section>'
}
if(typeof module!=='undefined')module.exports=journalGuide;

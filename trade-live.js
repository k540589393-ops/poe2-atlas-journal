'use strict';
const coinNames={exalted:'崇高石',chaos:'混沌石',divine:'神圣石'};
const coinUnits={exalted:'E',chaos:'C',divine:'D'};
const coinText=obj=>Object.entries(obj).filter(([,n])=>n>0).map(([k,n])=>n+' '+coinNames[k]).join(' ＋ ');
let liveState={busy:false,status:'',wallet:null,count:2,request:'',relax:true,evidence:true,result:'',key:''};
const liveKey=()=>JSON.stringify([identity,hash,league(),aiSettingsRevision(),saved.strategy,saved.price,pointCounts(),saved.interview,saved.dialog,guideInput(),dpsAdvice()]);
function livePanel(){
 const f=liveState,valid=f.key===liveKey(),policy=marketPolicy();
 const {kept,allowed,group}=marketCore.liveGear(P,{vocation,marketGear,protect,itemValues},saved.strategy?.locked||[]);
 const main=allowed.find(g=>['Weapon','Weapon2'].includes(g.slot));
 const weaponHint=main?'可查主手 '+cleanText(main.kind)+'。':group==='auto'?'主武器组未确认，暂不查主手。':'主手受保护或类别不明，暂不查主手。';
 const onlineAPI=['responses','chat'].includes(aiSettingsUI.mode());
 const bridge=document.documentElement.dataset.atlasCn==='1';
 return `<section class="panel content liveTrade"><div class="head"><h2>${icon('market')} 国服市集 · 多件联查</h2><button class="more" onclick="openAISettings()">AI 接口设置 ${icon('next')}</button></div>
 <div class="liveStrip"><span>${cleanText(league())}</span><span>${onlineAPI?'AI 接口已选择':'需配置 AI API'}</span><span>${bridge?'扩展已连接':'未检测到市集扩展'}</span>${external('https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(league()),'打开官方市集')}</div>
 <p>AI 先分配各部位要补的属性，再按官方挂单选整套。输入各币种的整套上限，留空或填 0 就不查该币种，三种通货不折算。</p>
 <form id="liveForm"><fieldset ${f.busy?'disabled':''}><div class="wallet">
 <label>同时更换<select name="quantity"><option value="2">两件</option><option value="3" ${f.count===3?'selected':''}>三件</option></select></label>
 ${Object.keys(coinNames).map(k=>`<label>${coinNames[k]} · ${coinUnits[k]}<input name="${k}" type="number" step="1" min="0" max="99999" placeholder="不查" value="${f.wallet?.[k]??(k==='exalted'?policy.budget??saved.price??10:'')}"></label>`).join('')}</div>
 <label>换装目标<input name="request" maxlength="120" placeholder="例如 保留两枚输出戒指，优先补电抗和智慧，鞋子至少 25 移速" value="${cleanText(f.request)}"></label>
 <label class="liveOption"><input type="checkbox" name="relax" ${f.relax?'checked':''}>缺货时仅降低该部位的起搜数值，自动重查一次。预算、装备类别和等级限制保持不变。</label>
 <label class="liveOption"><input type="checkbox" name="evidence" ${f.evidence?'checked':''}>向所选模型提供已导入的攻略正文、近期问答与有效 DPS 试算（如有）。</label>
 <small>${weaponHint}崇高石另受单件 ${saved.price||10} E${policy.budget!=null?'、总额 '+policy.budget+' E':''} 限制。${kept.length?'本轮保护 '+kept.map(g=>slots[g.slot]).join('、')+'。':''}</small>
 <div class="liveFooter"><button class="gold" ${!online||policy.budget===0?'disabled':''}>${f.busy?'正在联查…':'查询在售并让 AI 组装'}</button><small>最多调用两次所选 AI API，发送脱敏构筑、目标与候选属性和原价。只读查询，不购买。</small></div>
 </fieldset></form>
 <details ${(!bridge||!onlineAPI)&&!f.busy?'open':''}><summary>首次使用与数据范围</summary><p>在 Chrome 或 Edge 的扩展管理中开启开发者模式，选择「加载已解压的扩展程序」，选手记目录下的 trade-export 文件夹。刷新本页，在同一浏览器打开并登录国服市集。扩展通过官方页面发起查询，不向手记或 AI 提交登录凭据。</p><p>在「AI 接口设置」选择 Responses 或 Chat Completions。每个部位按每种启用的币种读取最多 8 个低价候选。结果只代表此次样本，购买前请回到市集核对属性、价格和库存。</p></details>
 <div id="liveStatus" role="status">${cleanText(valid?f.status:f.key?'资料或目标有变化，旧结果已隐藏。':'')}</div><div id="liveOutput">${valid?f.result:''}</div></section>`
}
function officialQuery(plan){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(null,'国服市集响应超时，请稍后再试。'),130000);
  function finish(batches,error){
   clearTimeout(timer);window.removeEventListener('message',receive);
   if(error||!Array.isArray(batches))reject(Error(error||'未取得市集数据。'));else resolve(batches)
  }
  function receive(e){
   if(e.origin!==location.origin||e.source!==window||e.data?.type!=='atlas-answer-cn'||e.data.id!==plan.id)return;
   finish(e.data.result?.batches,e.data.result?.error)
  }
  window.addEventListener('message',receive);
  window.postMessage({type:'atlas-query-cn',id:plan.id,queries:plan.queries,league:plan.league},location.origin)
 })
}
async function livePost(data){
 const res=await fetch('/api/trade-live/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(165000)});
 if(!res.ok)throw Error('本机服务不支持联查或暂时不可用，请重启新版手记。');
 const value=await res.json();if(value.error)throw Error(value.error);return value
}
function stockLink(l,q){
 return external('https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(l)+'/'+encodeURIComponent(q),'回到官方搜索')
}
function bindOffers(query){
 const button=$('#readOffers'),box=$('#latestOffers');
 if(!button||!box)return;
 const realm=league(),priceFilter=query?.filters?.trade_filters?.filters?.price;
 button.disabled=!online||!priceFilter;
 button.textContent='查看实时报价';
 box.textContent='';
 async function load(){
  const fresh=()=>button.isConnected&&button.onclick===load&&realm===league();
  if(!fresh()||button.disabled)return;
  if(document.documentElement.dataset.atlasCn!=='1'){
   box.textContent='直接读取报价需要手记扩展和同一浏览器中已登录的官方市集页。也可点「一键搜索国服市集」查看。';return
  }
  button.disabled=true;
  box.textContent='正在从国服市集读取在售报价，不调用 AI…';
  try{
   const {option:currency,max:price}=priceFilter;
   const [batch]=await officialQuery({id:crypto.randomUUID(),league:realm,queries:[{query,currency,price}]});
   if(!fresh())return;
   if(!batch||!Array.isArray(batch.items)||!Number.isSafeInteger(batch.total)||batch.total<0||!/^[\w-]{1,128}$/.test(batch.queryId||''))throw Error('市集返回格式异常，请重新查询。');
   const offers=batch.items.filter(x=>x?.currency===currency&&Number.isFinite(x.price)&&x.price>0&&x.price<=price&&Array.isArray(x.mods)).slice(0,8);
   const esc=v=>cleanText(String(v||'').slice(0,280));
   box.innerHTML='<p>'+stamp(Date.now(),true)+' 查询　匹配 '+batch.total+' 条，读取 '+offers.length+' 条有效报价。'+stockLink(realm,batch.queryId)+'</p>'+
    offers.map(x=>'<details><summary>'+esc(x.name||x.base)+'　'+x.price+' '+coinNames[currency]+'</summary><small>'+esc(x.base)+'　'+esc(x.props)+'<br>'+esc(x.req)+'<br>'+x.mods.slice(0,24).map(esc).join('<br>')+'</small></details>').join('')+
    '<small>'+(offers.length?'报价可能变化。购买前请刷新并在官网确认。':batch.total?'匹配项暂无有效同币种报价，可稍后刷新。':'没有匹配结果，可放宽一档再查。')+'</small>';
  }catch(e){if(fresh())box.textContent=e.message}
  finally{if(fresh()){button.disabled=false;button.textContent='刷新实时报价'}}
 }
 button.onclick=load
}
function showCombination(d,league){
 const esc=cleanText;
 const output=`<p><b>${esc(d.decision)}</b></p><small>本轮可用候选 ${d.count} 条　${(d.absent||[]).map(k=>slots[k]+'缺货或无合规报价').join('、')}</small>`;
 if(!d.items?.length)return output+'<p>'+esc(d.risks)+'</p>';
 const misses=Object.entries(d.missing).map(([k,n])=>tradeNames[k]+'差 '+n).join(' · ');
 const changes=Object.entries(d.loss).filter(([,n])=>n).map(([k,n])=>tradeNames[k]+' '+(n>0?'+':'')+n).join(' · ');
 return output+`<div class="sumLine"><b>合计　${esc(coinText(d.paid))}</b><p>试算火 / 冰 / 电 / 混　${rkeys.map(k=>Math.min(75,d.after[k])+'%').join(' / ')}　　力 / 敏 / 智　${['str','dex','int'].map(k=>d.after[k]).join(' / ')}</p><small>${esc(misses||'按识别的三抗和属性目标达标')}　${esc(changes)}</small></div>
 <div class="quoteGrid">${d.items.map(x=>`<article><small>${slots[x.slot]}　·　${esc(x.base)}</small><h3>${esc(x.name||x.base)}</h3><b>${esc(x.price)} ${coinNames[x.currency]}</b><p>${esc(x.why)}</p><details><summary>核对挂单词缀</summary><p>${esc(x.props)}<br>${esc(x.req)}<br>${x.mods.map(esc).join('<br>')}</p></details>${stockLink(league,x.queryId)}</article>`).join('')}</div>
 <p>${esc(d.risks)}</p><small>原面板可能隐藏溢出抗性。血盾仅比较装备直接数值，条件效果、天赋倍率和技能可用性需游戏核对。</small>`
}
function initLivePanel(){
 const form=$('#liveForm');if(!form)return;
 const f=liveState;
 function read(){
  const data=Object.fromEntries(new FormData(form));
  f.request=data.request;f.relax=!!data.relax;f.evidence=!!data.evidence;f.count=Number(data.quantity);
  f.wallet=Object.fromEntries(Object.keys(coinNames).map(k=>[k,data[k]||'']))
 }
 form.oninput=()=>{read();f.key='';f.result='';f.status='';f.stock=null;$('#liveStatus').textContent='';$('#liveOutput').innerHTML=''};
 async function recheck(status,verify){
  const {result,realm,records}=f.stock;
  f.result=records;
  const {option,changed}=await marketCore.confirmStock(result,async(queries,i)=>{
   status(i?'原挂单已变化，正在复核替代组合…':'正在复核所选挂单的库存和原价…');
   const rows=await officialQuery({id:crypto.randomUUID(),league:realm,queries});verify();
   return rows
  }).catch(err=>{
   f.result='<button type="button" id="recheckStock" class="more">重试库存复核 · 不调用 AI</button>'+records;
   throw err
  });
  const affected=changed.map(x=>slots[x]).join('、');
  if(!option)throw Error(affected+'挂单已变价或下架，没有通过复核的替代组合。请重新联查或查看官方搜索记录。');
  const msg=changed.length?'已切换至备用方案。原组合的'+affected+'挂单已变价或下架。':'';
  f.result='<button type="button" id="recheckStock" class="more">刷新库存和原价 · 不调用 AI</button>'+showCombination({...option,decision:msg+option.decision},realm)+records;
  status('国服市集查询完成　'+stamp(Date.now(),true)+'　已复核库存及原价，购买前请再次确认。')
 }
 $('#liveOutput').onclick=async e=>{
  if(e.target.id!=='recheckStock'||f.busy||!f.stock||f.key!==liveKey())return;
  f.busy=true;form.querySelector('fieldset').disabled=true;
  const key=f.key;
  const verify=()=>{if(key!==liveKey())throw Error('资料有变化，请重新联查。')};
  const status=t=>{
   f.status=t;
   if($('#liveStatus')&&key===liveKey()){$('#liveStatus').textContent=t;$('#liveOutput').innerHTML=f.result}
  };
  try{await recheck(status,verify)}catch(err){status(err.message)}
  finally{f.busy=false;if($('#liveForm')){$('#liveForm fieldset').disabled=false;$('#liveForm .gold').textContent='查询在售并让 AI 组装'}}
 };
 form.onsubmit=async e=>{
  e.preventDefault();if(f.busy)return;
  read();f.key=liveKey();f.busy=true;f.result='';f.stock=null;
  function status(t){
   f.status=t;
   if($('#liveStatus')&&f.key===liveKey()){$('#liveStatus').textContent=t;$('#liveOutput').innerHTML=f.result}
  }
  function verify(){if(f.key!==liveKey())throw Error('角色或设置已变化，已丢弃本轮结果。')}
  try{
   if(!hasSync)throw Error('请先立即同步角色。');
   if(!['responses','chat'].includes(aiSettingsUI.mode()))throw Error('请先在 AI 接口设置中选择 Responses 或 Chat Completions。');
   if(document.documentElement.dataset.atlasCn!=='1')throw Error('未检测到扩展，请按上方说明加载 trade-export 后刷新。');
   if(document.documentElement.dataset.atlasStock!=='1')throw Error('请重新加载 1.1.0 或更新的市集扩展，刷新手记和国服市集页后再试。');
   const wallet=Object.fromEntries(Object.entries(f.wallet).map(([k,v])=>[k,Number(v)]));
   if(!Object.values(wallet).some(Boolean))throw Error('请至少填写一种通货的预算。');
   form.querySelector('fieldset').disabled=true;
   status('检查官方市集标签页…');
   await officialQuery({id:crypto.randomUUID(),queries:[],league:league()});verify();
   status('1 / 3　AI 正在按角色和预算拆分条件…');
   const info=coachInput();
   const evidence=f.evidence?{guide:info.guide,dialog:info.dialog,dps:info.dps}:{};
   const plan=await livePost({phase:'plan',hash,settingsRevision:aiSettingsRevision(),strategy:info.strategy,answers:{...info.answers,备注:[f.request,info.answers?.备注].filter(Boolean).join('。')},points:info.points,targets:info.targets,count:f.count,wallet,league:league(),relax:f.relax,...evidence});
   verify();status('2 / 3　'+plan.why+'　正在查国服官方市集，共 '+plan.queries.length+' 组筛选。');
   async function run(batchPlan,round){
    const batches=await officialQuery(batchPlan);verify();
    f.result+='<details><summary>'+round+'</summary>'+batchPlan.queries.map((q,i)=>'<p>'+slots[q.slot]+'　'+(q.key==='totalEle'?'总元素抗性':marketCore.weaponLabels[q.key]||tradeNames[q.key])+' ≥ '+q.min+'　≤ '+q.price+' '+coinNames[q.currency]+'　·　'+Number(batches[i].total)+' 条　'+stockLink(batchPlan.league,batches[i].queryId)+'</p>').join('')+'</details>';
    status('3 / 3　正在按实际在售词缀与原价比较方案…');
    const result=await livePost({phase:'choose',id:batchPlan.id,batches,hash,settingsRevision:aiSettingsRevision()});
    verify();return result
   }
   let result=await run(plan,'官方搜索记录');
   if(result.retry){
    status('部分部位没有挂单，保持预算和类别，放宽起搜值重查…');
    result=await run(result.retry,'放宽后的搜索记录')
   }
   if(result.items?.length){
    f.stock={result,realm:plan.league,records:f.result};
    return await recheck(status,verify)
   }
   f.result=showCombination(result,plan.league)+f.result;
   status('国服市集查询完成　'+stamp(Date.now(),true))
  }catch(err){status(err.name==='TimeoutError'?'API 超时，未生成采购建议。':err.message)}
  finally{f.busy=false;if($('#liveForm')){$('#liveForm').querySelector('fieldset').disabled=false;$('#liveForm .gold').textContent='查询在售并让 AI 组装'}}
 }
}

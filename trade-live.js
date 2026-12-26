'use strict';
const coinNames={exalted:'崇高石',chaos:'混沌石',divine:'神圣石'};
const coinUnits={exalted:'E',chaos:'C',divine:'D'};
const coinText=obj=>Object.entries(obj).filter(([,n])=>n>0).map(([k,n])=>n+' '+coinNames[k]).join(' ＋ ');
let liveState={busy:false,status:'',wallet:null,count:2,request:'',relax:true,evidence:true,result:'',key:''};
const livePobKey=()=>liveState.evidence&&typeof currentPobKey==='function'?currentPobKey():undefined;
const liveKey=()=>JSON.stringify([identity,hash,league(),aiSettingsRevision(),saved.strategy,saved.price,typeof squireUI!=='undefined'?squireUI.input():null,pointCounts(),saved.interview,saved.dialog,guideInput(),dpsAdvice(),livePobKey()]);
function livePanel(){
 const f=liveState,valid=f.key===liveKey(),policy=marketPolicy();
 const {kept,allowed,group}=marketCore.liveGear(P,{vocation,marketGear,protect,itemValues},saved.strategy?.locked||[]);
 const main=allowed.find(g=>['Weapon','Weapon2'].includes(g.slot));
 const weaponHint=main?'可查主手 '+cleanText(main.kind)+'。':group==='auto'?'主武器组未确认，暂不查主手。':'主手受保护或类别不明，暂不查主手。';
 const onlineAPI=['responses','chat'].includes(aiSettingsUI.mode());
 const bridge=document.documentElement.dataset.atlasCn==='1';
 return `<section class="panel content liveTrade"><div class="head"><h2>${icon('market')} 国服市集 · 多件联查</h2><button class="more" onclick="openAISettings()">AI 接口设置 ${icon('next')}</button></div>
 <div class="liveStrip"><span>${cleanText(league())}</span><span>${onlineAPI?'AI 接口已选择':'需配置 AI API'}</span><span>${bridge?document.documentElement.dataset.atlasPanel==='1'?'扩展已连接 · 支持面板补查':'面板补查需 1.4.0 版扩展':'未检测到市集扩展'}</span>${external('https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(league()),'打开官方市集')}</div>
 ${main?weaponPanel(main,policy):''}
 <p>AI 按低预算、性价比、长期三个目标，从本轮官方挂单里挑选不同组合。每档都遵守同一套预算，合适的候选不足时会少于三档。各币种上限独立计算，留空或填 0 就不查该币种。</p>
 <form id="liveForm"><fieldset ${f.busy?'disabled':''}><div class="wallet">
 <label>同时更换<select name="quantity"><option value="2">两件</option><option value="3" ${f.count===3?'selected':''}>三件</option></select></label>
 ${Object.keys(coinNames).map(k=>`<label>${coinNames[k]} · ${coinUnits[k]}<input name="${k}" type="number" step="1" min="0" max="99999" placeholder="不查" value="${f.wallet?.[k]??(k==='exalted'?policy.budget??saved.price??10:'')}"></label>`).join('')}</div>
 <label>换装目标<input name="request" maxlength="120" placeholder="例如 保留两枚输出戒指，优先补电抗和智慧，鞋子至少 25 移速" value="${cleanText(f.request)}"></label>
 <label class="liveOption"><input type="checkbox" name="relax" ${f.relax?'checked':''}>允许自动补查一次。没有合格单件或整套都不达标时调整筛选，保留锁定件、分币种预算、类别、等级和穿戴要求。市集物理秒伤虚高时按当前面板复核。</label>
 <label class="liveOption"><input type="checkbox" name="recover" ${f.recover?'checked':''}>首次复核时若每套都有挂单失效，自动补查受影响部位并让 AI 重新组装一次，最多增加 1 次 API 调用。手动刷新库存仍只查价。</label>
 <label class="liveOption"><input type="checkbox" name="evidence" ${f.evidence?'checked':''}>向所选模型提供攻略、近期问答、DPS 试算和已附加的 PoB2 改前属性需求摘要。联查会保留同武器组的本体主动和辅助宝石需求，自动选组时仅核对试算组。</label>
 <small>${weaponHint}崇高石另受单件 ${saved.price||10} E${policy.budget!=null?'、总额 '+policy.budget+' E':''} 限制。${kept.length?'本轮保护 '+kept.map(g=>slots[g.slot]).join('、')+'。':''}</small>
 <div class="liveFooter"><button class="gold" ${!online||policy.budget===0?'disabled':''}>${f.busy?'正在联查…':'查询在售并让 AI 组装'}</button><small>常规联查最多调用两次所选 AI API，发送脱敏构筑、目标与候选属性和原价。只读查询，不购买。</small></div>
 </fieldset></form>
 <details ${(!bridge||!onlineAPI)&&!f.busy?'open':''}><summary>首次使用与数据范围</summary><p>在 Chrome 或 Edge 的扩展管理中开启开发者模式，选择「加载已解压的扩展程序」，选手记目录下的 trade-export 文件夹。刷新本页，在同一浏览器打开并登录国服市集。扩展通过官方页面发起查询，不向手记或 AI 提交登录凭据。</p><p>在「AI 接口设置」选择 Responses 或 Chat Completions。每个部位按每种启用的币种读取最多 8 个低价候选。结果只代表此次样本，购买前请回到市集核对属性、价格和库存。</p></details>
 <div id="liveStatus" role="status">${cleanText(valid?f.status:f.key?'资料或目标有变化，旧结果已隐藏。':'')}</div><div id="liveOutput">${valid?f.result:''}</div></section>`
}
function weaponPanel(main,policy){
 const options=marketCore.weaponOptions(main.kind);
 return `<details class="weaponLookup"><summary>单查${slots[main.slot]} · ${cleanText(main.kind)}　无需 AI</summary>
 <form id="weaponForm"><fieldset ${policy.budget===0?'disabled':''}><div class="wallet">
 <label>武器条件<select name="stat">${options.map(key=>'<option value="'+key+'">'+(marketCore.weaponLabels[key]||tradeNames[key])+'</option>').join('')}</select></label>
 <label>当前下限<input name="minimum" required min="1" max="3000" type="number" placeholder="输入最低值"></label>
 <label>单件价格上限<input name="price" required min="1" max="999" type="number" placeholder="输入本币种限价" value="${marketPrice()}"></label>
 <label>仅查此币种<select name="currency">${Object.entries(coinNames).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label></div>
 <p id="weaponRule"></p><div class="buyrow">${linkBuy('weaponSearch','一键搜索国服市集')}<button type="button" id="weaponOffers">查看实时报价</button></div>
 </fieldset></form><div id="weaponResult" aria-live="polite"></div></details>`
}
function bindWeapon(){
 const form=$('#weaponForm');
 if(!form)return;
 const main=marketCore.liveGear(P,{vocation,marketGear,protect,itemValues},saved.strategy?.locked||[]).allowed.find(g=>['Weapon','Weapon2'].includes(g.slot));
 const {stat,minimum,price,currency}=form.elements;
 function update(){
  const metric=['pdps','dps','edps'].includes(stat.value);
  minimum.max=metric?3000:999;
  price.max=currency.value==='exalted'?marketPrice():99999;
  const valid=main&&marketPolicy().budget!==0&&form.checkValidity();
  const query=valid?marketCore.tradeQuery({slot:main.slot,kind:main.kind,values:{[stat.value]:Number(minimum.value)},price:Number(price.value),lvl:P.level,currency:currency.value}):null;
  const cap=currency.value==='exalted'?'单件最多 '+price.max+' 崇高石。':'按填写的单件价格查询，不换算通货。';
  $('#weaponRule').textContent=marketPolicy().budget===0?'总预算为 0，暂停查询。':'需求等级 ≤ '+P.level+'，'+cap+(metric?'市集秒伤可能高于当前面板，报价按物品现有伤害和攻速复核。武器秒伤不能代表技能 DPS。':'查询只看指定词缀，换装前请核对其他属性。')+(valid?'':' 请填写有效的下限和价格。');
  prepare($('#weaponSearch'),query);
  bindOffers(query,'#weaponOffers','#weaponResult')
 }
 form.onsubmit=e=>e.preventDefault();
 currency.onchange=()=>{price.value='';update()};
 form.oninput=update;update()
}
function auditText(a){
 return a?marketCore.weaponLabels[a.key]+'　当前面板 '+(a.current??'未知')+' / 市集 '+(a.official??'未返回')+'　下限 '+a.min+(a.reason?' · '+a.reason:''):''
}
function reviewOffers(batch,query,panelMin){
 const rule=marketCore.panel.rule(query,panelMin);
 return batch.items.map(x=>({...x,audit:marketCore.panel.inspect(x.weapon,rule)}))
}
function sampleText(batch,query,panelMin){
 const r=marketCore.panel.rule(query,panelMin),p=batch.panel;
 let line='市集匹配 '+Number(batch.total)+' 条，抽查 '+Number(batch.inspected??batch.items.length)+' 条';
 if(r&&p&&Number.isInteger(p.checked)&&Number.isInteger(p.passed))line+='，核验报价 '+p.checked+' 条中 '+p.passed+' 条达标';
 if(r&&panelMin)line+='。补查按市集 ≥ '+r.officialMin+' 筛选，当前面板仍需 ≥ '+r.min;
 return line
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
function bindOffers(query,buttonId='#readOffers',boxId='#latestOffers'){
 const button=$(buttonId),box=$(boxId);
 if(!button||!box)return;
 const realm=league(),priceFilter=query?.filters?.trade_filters?.filters?.price;
 button.disabled=!online||!priceFilter;
 button.textContent='查看实时报价';
 box.textContent='';
 async function load(event,probe){
  const fresh=()=>button.isConnected&&button.onclick===load&&realm===league();
  if(!fresh()||button.disabled)return;
  if(document.documentElement.dataset.atlasCn!=='1'){
   box.textContent='直接读取报价需要手记扩展和同一浏览器中已登录的官方市集页。也可点「一键搜索国服市集」查看。';return
  }
  if(document.documentElement.dataset.atlasQuote!=='2'){box.textContent='请加载 1.4.0 版市集扩展，刷新手记和官方市集页。';return}
  button.disabled=true;
  box.textContent='正在从国服市集读取在售报价，不调用 AI…';
  try{
   const {option:currency,max:price}=priceFilter;
   const search=probe||{query};
   const [batch]=await officialQuery({id:crypto.randomUUID(),league:realm,queries:[{...search,currency,price}]});
   if(!fresh())return;
   if(!batch||!Array.isArray(batch.items)||!Number.isSafeInteger(batch.total)||batch.total<0||!/^[\w-]{1,128}$/.test(batch.queryId||''))throw Error('市集返回格式异常，请重新查询。');
   const reviewed=reviewOffers(batch,search.query,search.panelMin).filter(x=>x?.currency===currency&&Number.isFinite(x.price)&&x.price>0&&x.price<=price&&Array.isArray(x.mods)).slice(0,8);
   const offers=reviewed.filter(x=>!x.audit?.reason),skipped=reviewed.filter(x=>x.audit?.reason);
   const esc=v=>cleanText(String(v||'').slice(0,280));
   box.innerHTML='<p>'+stamp(Date.now(),true)+' 查询　'+sampleText(batch,search.query,search.panelMin)+'，展示 '+offers.length+' 条有效报价。'+stockLink(realm,batch.queryId)+'</p>'+
    offers.map(x=>'<details><summary>'+esc(x.name||x.base)+'　'+x.price+' '+coinNames[currency]+'　'+esc(auditText(x.audit))+'</summary><small>'+esc(x.base)+'　'+esc(x.props)+'<br>'+esc(x.req)+'<br>'+x.mods.slice(0,24).map(esc).join('<br>')+'</small></details>').join('')+
    (skipped.length?'<details><summary>未通过面板核验 '+skipped.length+' 条</summary>'+skipped.map(x=>'<p>'+esc(x.name||x.base)+'　'+esc(auditText(x.audit))+'</p>').join('')+'</details>':'')+
    '<small>'+(offers.length?'报价可能变化。购买前请刷新并在官网确认。':batch.total?'当前样本没有通过核验的报价，可刷新或查看更多官方结果。':'没有匹配结果，可放宽一档再查。')+'</small>';
   const next=!probe&&!offers.length&&marketCore.panel.refine(batch,query);
   if(next){
    const more=document.createElement('button');
    more.type='button';more.className='more';more.textContent='补查市集 ≥ '+next.query.filters.equipment_filters.filters.pdps.min+' · 面板仍需 ≥ '+next.panelMin;
    more.onclick=e=>load(e,next);box.append(more)
   }
  }catch(e){if(fresh())box.textContent=e.message}
  finally{if(fresh()){button.disabled=false;button.textContent='刷新实时报价'}}
 }
 button.onclick=load
}
function showCombination(d,league){
 const esc=cleanText;
 const lab=d.lab;
 const output=`<p><b>${esc(d.decision)}</b></p><small>本轮可用候选 ${d.count} 条　${(d.absent||[]).map(k=>slots[k]+'未找到合规样本').join('、')}</small>`+
  (lab?'<details><summary>整套试算 '+lab.total+' 套，符合已核验条件 '+lab.passed+' 套，交给 AI 比较 '+lab.shown+' 套</summary><p>'+
   (Object.entries(lab.rejected).map(([name,n])=>esc(name)+' '+n+' 套').join('　')||'没有触发拦截。')+
   '</p><small>每套只统计首个拦截原因。最多选 18 套比较预算、属性、输出与生存。仅覆盖本轮挂单样本。</small></details>':'');
 if(!d.items?.length)return output+'<p>'+esc(d.risks)+'</p>';
 const misses=Object.entries(d.missing).map(([k,n])=>tradeNames[k]+'差 '+n).join(' · ');
 const changes=Object.entries(d.loss).filter(([,n])=>n).map(([k,n])=>tradeNames[k]+' '+(n>0?'+':'')+n).join(' · ');
 return output+`<div class="sumLine"><b>合计　${esc(coinText(d.paid))}</b><p>试算总抗 火 / 冰 / 电 / 混　${rkeys.map(k=>d.after[k]+'%').join(' / ')}　　力 / 敏 / 智　${['str','dex','int'].map(k=>d.after[k]).join(' / ')}</p><small>${esc(misses||(d.squire&&!d.squire.resist.confirmed?'仅为场景试算，购买前需核对实测总抗和上限':'按识别的三抗和属性目标达标'))}　${esc(changes)}</small></div>
 ${d.squire?squireUI.detail(d.squire):''}
 ${d.sequence?.length?'<div class="swapSequence"><b>建议换装顺序</b><ol>'+d.sequence.map(x=>'<li>'+esc(slots[x.slot])+'　换后力量 '+x.str+' · 敏捷 '+x.dex+' · 智慧 '+x.int+'</li>').join('')+'</ol><small>按当前加点假设逐件替换。每步核对已识别的装备与技能需求，实际操作前请确认游戏面板。</small></div>':''}
 <div class="quoteGrid">${d.items.map(x=>`<article><small>${slots[x.slot]}　·　${esc(x.base)}</small><h3>${esc(x.name||x.base)}</h3><b>${esc(x.price)} ${coinNames[x.currency]}</b><p>${esc(x.why)}</p>${x.audit?'<small>'+esc(auditText(x.audit))+'</small>':''}<details><summary>核对挂单词缀</summary><p>${esc(x.props)}<br>${esc(x.req)}<br>${x.mods.map(esc).join('<br>')}</p></details>${stockLink(league,x.queryId)}</article>`).join('')}</div>
 <p>${esc(d.risks)}</p><small>原面板可能隐藏溢出抗性。血盾仅比较装备直接数值，条件效果、天赋倍率和技能可用性需游戏核对。</small>`
}
function initLivePanel(){
 bindWeapon();
 const form=$('#liveForm');if(!form)return;
 const f=liveState;
 function showTiers(pick){
  const {realm,records}=f.stock;
  f.verified=pick;
  const others=f.confirmed.filter(o=>o.gearKey&&o!==pick);
  const gear=pick.gearKey?'<button type="button" class="gold" id="compareBasket">'+(others.length?'用 PoB2 对比 '+(others.length+1)+' 套与现装':'用 PoB2 试穿整套')+'</button>':'<small>'+cleanText(pick.gearError||'缺少试算资料，请更新手记与市集扩展。')+'</small>';
  const choices=f.confirmed.map((o,i)=>`<button type="button" class="more" data-plan="${i}" aria-pressed="${o===pick}">${i+1} · ${cleanText(o.tier||'备选')}　${cleanText(coinText(o.paid))}</button>`).join('');
  f.result='<div class="buyrow planTabs">'+choices+'</div>'+showCombination(pick,realm)+
   '<div class="buyrow"><button type="button" id="recheckStock" class="more">刷新各档库存和原价 · 不调用 AI</button>'+gear+'</div>'+records
 }
 function read(){
  const data=Object.fromEntries(new FormData(form));
  f.request=data.request;f.relax=!!data.relax;f.recover=!!data.recover;f.evidence=!!data.evidence;f.count=Number(data.quantity);
  f.wallet=Object.fromEntries(Object.keys(coinNames).map(k=>[k,data[k]||'']))
 }
 function clearQuotes(){
  f.verified=null;f.confirmed=[];f.stock=null;f.result=''
 }
 form.oninput=()=>{read();clearQuotes();f.key='';f.status='';$('#liveStatus').textContent='';$('#liveOutput').innerHTML=''};
 async function chooseBatch(batchPlan,round,status,verify){
  const batches=await officialQuery(batchPlan);verify();
  if(batches.some(b=>b.items?.some(it=>!/^[a-f0-9]{64}$/.test(it.fingerprint))))throw Error('缺少物品校验码，请重新加载市集扩展并刷新官方页面。');
  f.result+='<details><summary>'+round+'</summary>'+batchPlan.queries.map((q,i)=>'<p>'+slots[q.slot]+'　'+(q.label?cleanText(q.label):q.key==='totalEle'?'总元素抗性':marketCore.weaponLabels[q.key]||tradeNames[q.key])+' ≥ '+q.min+'　≤ '+q.price+' '+coinNames[q.currency]+'　·　'+sampleText(batches[i],q.query,q.panelMin)+'　'+stockLink(batchPlan.league,batches[i].queryId)+reviewOffers(batches[i],q.query,q.panelMin).filter(x=>x.audit).map(x=>'<br><small>'+cleanText(x.name||x.base||'武器')+'　'+cleanText(auditText(x.audit))+'</small>').join('')+'</p>').join('')+'</details>';
  status('正在按实际在售词缀与原价比较方案…');
  const result=await livePost({phase:'choose',id:batchPlan.id,batches,hash,settingsRevision:aiSettingsRevision()});
  verify();return result
 }
 async function recoverStock(status,verify){
  verify();
  const {result,realm,records,checks}=f.stock;
  if(!checks||!result.recovery)throw Error('补查已结束，请重新联查。');
  f.stock=null;f.result=records;
  if(Date.now()>=result.recoveryUntil)throw Error('补查已过期，请重新联查。');
  status('正在核对失效部位和原始筛选条件…');
  const plan=await livePost({phase:'recover',id:result.recovery,batches:checks,hash,settingsRevision:aiSettingsRevision()});
  verify();
  const affected=[...new Set(plan.queries.map(q=>slots[q.slot]))].join('、');
  status('正在补查'+affected+'，保留已复核且未失效的报价…');
  const replacement=await chooseBatch(plan,'失效补查 · '+affected,status,verify);
  if(!replacement.items?.length){
   f.result=showCombination(replacement,realm)+f.result;
   status('补查结束，未找到合适的完整组合。');
   return
  }
  f.stock={result:replacement,realm,records:f.result,recovered:affected};
  await recheck(status,verify)
 }
 async function recheck(status,verify,automatic=false){
  const {result,realm,records}=f.stock;
  if(linkedPob?.quoted)linkedPob=null;
  f.verified=null;f.confirmed=[];
  f.result=records;
  const checks=[];
  const {option,confirmed,changed}=await marketCore.confirmStock(result,async(queries,i)=>{
   status('正在复核第 '+(i+1)+' 套的库存、属性和原价…');
   const rows=await officialQuery({id:crypto.randomUUID(),league:realm,queries});verify();
   checks.push(rows);return rows
  },true).catch(err=>{
   f.result='<button type="button" id="recheckStock" class="more">重试库存复核 · 不调用 AI</button>'+records;
   throw err
  });
  const affected=changed.map(x=>slots[x]).join('、');
  if(!option&&result.recovery){
   if(Date.now()>=result.recoveryUntil)throw Error(affected+'挂单已失效，补查已过期，请重新联查。');
   f.stock.checks=checks;
   if(automatic)return await recoverStock(status,verify);
   f.result='<button type="button" id="recoverStock" class="more">补查'+affected+'并重新组装 · 最多 1 次 AI 调用</button>'+records;
   status(affected+'挂单已失效，所有方案均受影响。可在本轮选案后 5 分钟内补查一次。');
   return
  }
  if(!option)throw Error(affected+'挂单属性、价格或库存已变，没有通过复核的替代组合。请重新联查或查看官方搜索记录。');
  f.confirmed=confirmed;
  showTiers(option);
  const msg=(f.stock.recovered?'已补查'+f.stock.recovered+'并重组。':'')+(option!==result?'已切换至备用方案。':'')+(changed.length?affected+'有挂单发生变化，相关方案已移除。':'');
  status('国服市集查询完成　'+stamp(Date.now(),true)+'　'+confirmed.length+' 套通过库存、原价及物品属性复核。'+msg+'购买前请再次确认。')
 }
 $('#liveOutput').onclick=async e=>{
  if(e.target.hasAttribute('data-plan')&&!f.busy&&f.stock&&f.key===liveKey()){
   const choice=f.confirmed[Number(e.target.dataset.plan)];
   if(choice){showTiers(choice);$('#liveOutput').innerHTML=f.result}
   return
  }
  if(e.target.id==='compareBasket'&&!f.busy&&f.stock&&f.key===liveKey()&&f.verified?.gearKey){
   const choice=f.verified;
   window.addEventListener('hashchange',()=>{
    const panel=$('#pobTrial');
    if(!panel||f.verified!==choice||f.key!==liveKey())return;
    panel.open=true;
    const form=panel.querySelector('form');
    form.pendingGear=choice;
    form.pendingTiers=[choice,...f.confirmed.filter(o=>o.gearKey&&o!==choice)];
    panel.scrollIntoView({block:'start'});
    importPobProfile(form.querySelector('button[type=button]'))
   },{once:true});
   location.hash='skills';return
  }
  if(!['recheckStock','recoverStock'].includes(e.target.id)||f.busy||!f.stock||f.key!==liveKey())return;
  f.busy=true;form.querySelector('fieldset').disabled=true;
  const key=f.key;
  const verify=()=>{if(key!==liveKey())throw Error('资料有变化，请重新联查。')};
  const status=t=>{
   f.status=t;
   if($('#liveStatus')&&key===liveKey()){$('#liveStatus').textContent=t;$('#liveOutput').innerHTML=f.result}
  };
  try{if(e.target.id==='recoverStock')await recoverStock(status,verify);else await recheck(status,verify)}catch(err){status(err.message)}
  finally{f.busy=false;if($('#liveForm')){$('#liveForm fieldset').disabled=false;$('#liveForm .gold').textContent='查询在售并让 AI 组装'}}
 };
 form.onsubmit=async e=>{
  e.preventDefault();if(f.busy)return;
  clearQuotes();
  read();f.key=liveKey();f.busy=true;
  function status(t){
   f.status=t;
   if($('#liveStatus')&&f.key===liveKey()){$('#liveStatus').textContent=t;$('#liveOutput').innerHTML=f.result}
  }
  function verify(){if(f.key!==liveKey())throw Error('角色或设置已变化，已丢弃本轮结果。')}
  try{
   if(!hasSync)throw Error('请先立即同步角色。');
   if(!['responses','chat'].includes(aiSettingsUI.mode()))throw Error('请先在 AI 接口设置中选择 Responses 或 Chat Completions。');
   if(document.documentElement.dataset.atlasCn!=='1')throw Error('未检测到扩展，请按上方说明加载 trade-export 后刷新。');
   if(document.documentElement.dataset.atlasQuote!=='2')throw Error('请重新加载 1.4.0 或更新的市集扩展，刷新手记和国服市集页后再试。');
   const wallet=Object.fromEntries(Object.entries(f.wallet).map(([k,v])=>[k,Number(v)]));
   if(!Object.values(wallet).some(Boolean))throw Error('请至少填写一种通货的预算。');
   form.querySelector('fieldset').disabled=true;
   status('检查官方市集标签页…');
   await officialQuery({id:crypto.randomUUID(),queries:[],league:league()});verify();
   status('1 / 3　AI 正在按角色和预算拆分条件…');
   const info=coachInput();
   const evidence=f.evidence?{guide:info.guide,dialog:info.dialog,dps:info.dps,pobKey:livePobKey()}:{};
   const plan=await livePost({phase:'plan',hash,settingsRevision:aiSettingsRevision(),strategy:info.strategy,squire:info.squire,answers:{...info.answers,备注:[f.request,info.answers?.备注].filter(Boolean).join('。')},points:info.points,targets:info.targets,count:f.count,wallet,league:league(),relax:f.relax,...evidence});
   verify();
   if(plan.pobNote)f.result='<p>'+cleanText(plan.pobNote)+'</p>';
   status('2 / 3　'+plan.why+'　正在查国服官方市集，共 '+plan.queries.length+' 组筛选。');
   let result=await chooseBatch(plan,'官方搜索记录',status,verify);
   if(result.retry){
    status((result.retry.reason||'部分部位未找到合格样本。')+' 正在补查，原预算和硬性条件不变…');
    result=await chooseBatch(result.retry,'补查记录',status,verify)
   }
   // The server replaces the previous quote tickets when it returns items.
   // The attached baseline was checked before the model and the final choice.
   if(result.items&&linkedPob?.quoted){
    if(evidence.pobKey)f.result+='<p>原市集对比的报价凭据已随新结果失效。如需补查，请附加现装试算重新联查。</p>';
    linkedPob=null;f.key=liveKey()
   }
   if(result.items?.length){
    f.stock={result,realm:plan.league,records:f.result};
    return await recheck(status,verify,f.recover)
   }
   f.result=showCombination(result,plan.league)+f.result;
   status('国服市集查询完成　'+stamp(Date.now(),true))
  }catch(err){status(err.name==='TimeoutError'?'API 超时，未生成采购建议。':err.message)}
  finally{f.busy=false;if($('#liveForm')){$('#liveForm').querySelector('fieldset').disabled=false;$('#liveForm .gold').textContent='查询在售并让 AI 组装'}}
 }
}

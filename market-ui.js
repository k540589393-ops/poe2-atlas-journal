'use strict';
// The strategy budget covers the whole plan. Keep the user's per-item limit
// separate, including when the total is zero or smaller than that limit.
function marketPolicy(){
 const x=saved.strategy||{};
 const locked=Array.isArray(x.locked)?[...new Set(x.locked.filter(k=>typeof k==='string'&&Object.hasOwn(cats,k)))]:[];
 const budget=Number.isInteger(x.budget)&&x.budget>=0&&x.budget<=99999?x.budget:null;
 return {budget,locked}
}
function marketPrice(price=saved.price||10){
 return Math.min(marketPolicy().budget??999,Math.max(1,Math.min(999,Math.floor(Number(price)||1))))
}
function marketBlock(g){
 const {budget,locked}=marketPolicy();
 if(budget===0)return '总预算为 0 E，已暂停购买建议和市集搜索。仍可试算属性、对比已有装备。';
 if(locked.includes(g?.slot))return slots[g.slot]+'已锁定，仅可对比。需要替换时请先在 AI 顾问中取消锁定。';
 return ''
}
function marketNotice(){
 const {budget,locked}=marketPolicy(),lines=[];
 if(budget===0)lines.push(marketBlock());
 else if(budget!==null)lines.push('本次总预算 '+budget+' E。单件搜索取总预算与单件限价的较低值。各方案独立试算，购买后请自行更新剩余预算。');
 if(locked.length)lines.push('已从换装建议中排除锁定部位「'+locked.map(k=>slots[k]).join('、')+'」。');
 return lines.length?'<p class="marketFine" id="marketNotice">'+lines.join(' ')+' <a href="#coach">调整方案</a></p>':''
}
const pointKeys=['int','str','dex'];
const pointStamp=()=>[P.level,P.int,P.str,P.dex,hash].join('/');
function pointCounts(){
 const x=saved.pointPlan,ok=x&&x.stamp===pointStamp();
 return Object.fromEntries(pointKeys.map(k=>[k,ok&&Number.isInteger(x[k])&&Math.abs(x[k])<=30?x[k]:0]))
}
function pointStats(counts=pointCounts()){return marketCore.pointsPlan(P,buildNeeds(),counts)}
function pointSummary(){
 const counts=pointCounts(),x=pointStats(counts);
 return pointKeys.filter(k=>counts[k]).map(k=>tradeNames[k]+' '+P[k]+' → '+x.result[k]).join('，')
}
function pointsPanel(){
 const n=pointCounts(),needs=buildNeeds(),gm=needs.gm,skipped=saved.pointPlan&&saved.pointPlan.stamp!==pointStamp();
 const lines=pointKeys.map(k=>`<label>${tradeNames[k]}　${P[k]}<input name="${k}" type="number" min="-30" max="30" step="1" required value="${n[k]}" aria-label="${tradeNames[k]}节点数"></label>`).join('');
 const quick=gm?.gap>0&&gm.gap<=150?`<button type="button" onclick="suggestInt(${Math.ceil(gm.gap/5)})">试算 +${Math.ceil(gm.gap/5)} 个智慧点</button>`:'';
 return marketNotice()+`<details class="planner panel" ${pointSummary()?'open':''}><summary>天赋补属性　<small>${pointSummary()|| (skipped?'角色已变化，旧试算已暂停':gm?.gap?'智慧差 '+gm.gap+'，可试算 '+Math.ceil(gm.gap/5)+' 个节点':'把属性点计入搜索')}</small></summary>
 <p>按每个过路属性点 5 点试算。新点填正数，改点时原属性填负数、目标属性填正数。请在<a href="#talents">天赋路线</a>核对连线，并在游戏中确认剩余点数。</p>
 <form id="pointsForm" oninput="previewPoints()" onsubmit="applyPoints(event)">
 <div class="pointFields">${lines}</div>
 <div id="pointNote" aria-live="polite"></div>
 <div class="buyrow"><button class="gold">应用到筛选和 AI 分析</button>${quick}<button type="button" onclick="clearPoints()">清空试算</button>${external('https://doryani-s-institute.github.io/poe2-skilltree-planner/','天赋模拟器')}</div>
 </form></details>`
}
function previewPoints(){
 const f=$('#pointsForm');if(!f)return;
 const n=Object.fromEntries(pointKeys.map(k=>[k,Number(f.elements[k].value)])),x=pointStats(n);
 const sum=Object.values(n).reduce((a,b)=>a+b,0);
 const info=pointKeys.map(k=>tradeNames[k]+' '+x.result[k]+(x.remaining[k]?'（差 '+x.remaining[k]+'）':'')).join('　');
 const {counts}=supportStats();
 const warn=[...x.warnings,...pointKeys.filter(k=>n[k]<0&&x.result[k]<counts[k]*5).map(k=>tradeNames[k]+'可能不够辅助宝石使用')];
 $('#pointNote').innerHTML=`<b>${info}</b>　${sum>0?'另需 '+sum+' 个可用点':sum===0?'净用点 0':'退回 '+(-sum)+' 点'}<br><small class="${warn.length?'warn':''}">${warn.length?warn.join('。')+'。请先调整方案。':'仅用于模拟。确认游戏内装备、技能和辅助仍可用后再改点。'}</small>`;
 return {n,warn}
}
function suggestInt(n){const f=$('#pointsForm');for(const k of pointKeys)f.elements[k].value=k==='int'?n:0;previewPoints()}
function applyPoints(e){
 e.preventDefault();const {n,warn}=previewPoints();if(warn.length)return;
 saved.pointPlan={stamp:pointStamp(),...n};refreshCalculation()
}
function clearPoints(){delete saved.pointPlan;refreshCalculation()}
function refreshCalculation(){
 saved.autoCoach=false;if(coachDraft)coachDraft.auto=false;
 clearTimeout(coachTimer);saved.lastAIHash=hash;save();draft=null;coachTried='';coachError='';render(true)
}
function onGuideChanged(){
 if(coachDraft)coachDraft.auto=false;
 refreshCalculation();notifySync(guideInput()?'攻略已保存到当前构筑，点「生成提升计划」提交分析。':'已清除当前构筑的攻略。')
}
function manualGoal(g,v){
 const adjusted=marketCore.withPoints(v,itemValues(g),pointStats(),buildNeeds(),P);
 return {...v,...adjusted}
}
function queryFor(g,values=targetFor(g),price=saved.price||10,lvl=P.level,strict=false,currency='exalted'){
 if(marketBlock(g))return null;
 const old=itemValues(g),stats=pointStats().result;
 const requirements=strict?Object.fromEntries(pointKeys.map(k=>[k,Math.max(0,stats[k]-old[k])])):null;
 return marketCore.tradeQuery({slot:g.slot,values,currency,price:currency==='exalted'?marketPrice(price):price,lvl,kind:g.kind||g.props||'',requirements})
}
function variantsFor(g,v){return marketCore.variants(v,itemValues(g),buildNeeds().gaps)}
function offerValues(g,v){
 if(!draft||draft.slot!==g.slot||!$('#tradeSummary'))return v;
 return Object.fromEntries(draft.on.filter(k=>draft.v[k]>0).map(k=>[k,draft.v[k]]))
}
function offerDetail(g,v){
 const old=itemValues(g),needs=buildNeeds(),plan=pointStats();
 const gaps=rkeys.slice(0,3).map((k,j)=>[tradeNames[k].slice(1),75-P.res[j]+old[k]-(v[k]||0),'%']);
 for(const k of pointKeys)gaps.push([tradeNames[k],needs.targets[k]-plan.result[k]+old[k]-(v[k]||0),'']);
 const parts=gaps.filter(([,n])=>n>0).map(([s,n,u])=>s+'差 '+n+u);
 const loss=['minion','spirit','es','esRate','life','move'].filter(k=>old[k]>(v[k]||0)).map(k=>tradeNames[k]+' '+old[k]);
 return [parts.length?'按下限仍有'+parts.join('、'):'按下限三抗与力敏智达标',loss.length?'另核对原有'+loss.join('、'):''].filter(Boolean).join('。')
}
function altLinks(g,v,i){
 return variantsFor(g,v).slice(1).map(({label,values},j)=>`<div class="altSearch">${linkBuy('option'+i+'-'+j,label)}<span>${labels(values)}<small>${offerDetail(g,values)}</small></span></div>`).join('')
}
function relaxMarket(){
 const g=marketItem(),v=offerValues(g,draft.v),options=variantsFor(g,v);
 const alt=options[1];
 if(!alt){$('#tradeSummary').textContent='已无可放宽的词缀。可手动调整最高等级或预算。';return}
 draft.v={...draft.v,...alt.values};draft.on=Object.keys(alt.values);draft.strict=false;render(true)
}
function applyFocusedSearch(i){
 const offer=upgradePlan().picks[i];if(!offer)return;
 resetMarket(offer.g.slot);$('.shop')?.scrollIntoView({block:'start'})
}
function refreshOffers(){
 const {picks}=upgradePlan();
 const custom=$('.shop')?draft:null,price=marketPrice(custom?.currency&&custom.currency!=='exalted'?saved.price:custom?.price),lvl=custom?.lvl||P.level;
 if(custom){
  const reason=marketBlock(custom),link=$('#tradeSearch'),desc=$('#tradeSummary');
  if(reason){
   if(link){link.removeAttribute('href');link.setAttribute('aria-disabled','true');link.textContent='已暂停搜索'}
   if(desc)desc.textContent=reason;
   if(!price&&$('.emptyPlan'))$('.emptyPlan').hidden=true
  }else if(desc&&(!custom.currency||custom.currency==='exalted')&&price<custom.price){
   desc.textContent=desc.textContent.replace('≤ '+custom.price+' E','单件搜索上限 '+price+' E')
  }
 }
 if($('#planLimit'))$('#planLimit').textContent='每件 ≤ '+price+'E，需求等级 ≤ '+lvl+'。';
 picks.forEach(({g,v},i)=>{
  const a=$('#plan'+i),edited=custom&&(!custom.currency||custom.currency==='exalted')&&custom.slot===g.slot;
  const use=edited?offerValues(g,v):v;
  if(a){
   a.innerHTML=(edited?'按下方条件':'按目标搜索')+' ≤ '+price+'E '+icon('up');
   prepare(a,queryFor(g,use,price,lvl,!!edited&&custom.strict));
   const alt=$('#alternatives'+i);
   if(alt){
    alt.innerHTML=altLinks(g,use,i);
    variantsFor(g,use).slice(1).forEach(({values},j)=>prepare($('#option'+i+'-'+j),queryFor(g,values,price,lvl)))
   }
   const info=$('#offerStatus'+i);
   if(info)info.textContent=edited?'实际筛选 · '+(labels(use)||'不限词缀')+'。'+offerDetail(g,use):offerDetail(g,v)
  }
  if(!i&&$('#quickBuy')){
   const a=$('#quickBuy'),max=marketPrice();
   a.innerHTML='搜'+slots[g.slot]+' ≤ '+max+'E '+icon('up');
   prepare(a,queryFor(g,v,max,P.level))
  }
 })
}
function buildOffers(){
 const plan=basePlan(),report=activeAdvice()?.report;
 if(marketPolicy().budget===0)return {...plan,picks:[]};
 plan.picks=plan.picks.filter(({g})=>!marketBlock(g));
 for(const p of plan.picks){
  p.v=manualGoal(p.g,p.v);
  const old=itemValues(p.g);
  for(const k of pointKeys){
   if(p.v[k]>old[k])p.gains[k]=p.v[k]-old[k];else delete p.gains[k]
  }
 }
 const ai=report?.market,idx=plan.picks.findIndex(p=>p.g.slot===report?.pick);
 if(idx>0)plan.picks.unshift(...plan.picks.splice(idx,1));
 if(ai?.slot&&ai.slot===report.pick&&Object.hasOwn(cats,ai.slot)){
  const g=marketGear().find(x=>x.slot===ai.slot);
  const safe=Object.fromEntries(Object.entries(ai.values||{}).filter(([k,n])=>(k==='es'||Object.hasOwn(dataPoB.stat,k))&&Number.isInteger(n)&&n>0&&n<=3000).slice(0,3));
  if(g&&!marketBlock(g)&&(typeof protect!=='function'||!protect(g))&&Object.keys(safe).length){
   const v={...Object.fromEntries(Object.keys(tradeNames).map(k=>[k,0])),...safe};
   const record={g,v,ai:true,gains:{},left:offerDetail(g,v)};
   plan.picks=[record,...plan.picks.filter(x=>x.g.slot!==g.slot)].slice(0,3)
  }
 }
 return plan
}

'use strict';
const expectation=require('./squire-expectation.cjs');
const staff=require('./staff-lab.cjs');
const hits=require('./squire-hits.cjs');
const validRange=r=>Array.isArray(r)&&r.length===2&&r.every(Number.isFinite);
function bounds(ranges){
 if(!ranges.length||!ranges.every(validRange))return null;
 return [Math.min(...ranges.map(x=>x[0])),Math.max(...ranges.map(x=>x[1]))]
}
function measure(left,right,estimate,levels,cache){
 const model=expectation.compare(left,right,estimate,levels,false,cache);
 const trial=expectation.compareWindow(left,right,estimate,levels,model,cache);
 return {model,trial}
}
// Keep opportunity and hit-conditioned observations separate. A replay
// cannot imply that a different weapon will repeat the same sequence.
function envelope(model,trial){
 if(!model?.rows)return null;
 const observed=model.rows.some(x=>x.mode==='observed'&&x.targets.every(t=>t.pace&&t.attempts?.wave&&t.attempts?.impact));
 const modes=model.rows.filter(x=>observed?x.mode==='observed':x.mode!=='observed');
 if(!modes.length)return null;
 const rows=modes[0].targets.map(({id},i)=>{
  const byLevel=modes.map(x=>x.targets[i]);
  const read=k=>bounds(byLevel.map(t=>t.attempts?.[k]));
  const cases=trial?.cases?.map(c=>bounds(modes.map(r=>c.rows?.find(q=>q.mode===r.mode)?.targets[i]?.pct)));
  return {id,pace:bounds(byLevel.map(t=>t.pace)),impact:read('impact'),wave:read('wave'),
   ...(trial?{window:cases?bounds(cases):null}:{})}
 });
 return {observed,rows,assumed:model.assumed.some(Boolean)}
}
function project(left,right,levels,training,cache){
 const {delta,settings:{whirling,bell}}=training;
 if(!delta&&!whirling&&!bell)return null;
 const common={...right.common,mods:{...right.common.mods}};
 if(delta)for(const k of ['minionDamage','allyDamage'])common.mods[k]+=delta[k];
 const adjusted={...right,common};
 const estimate=staff.joint(left.actor,right.actor,left.common,common,left.item,right.item);
 if(!estimate.ok)return {unavailable:estimate.reason};
 // Extra levels here must have a source independent of either trial
 // weapon. Never add the weapon bonus to an observed level a second time.
 const rows=levels.rows.map(r=>{
  const move=(pair,n)=>[pair[0],pair[1]==null?null:pair[1]+n];
  return {mode:r.mode,whirling:move(r.whirling,whirling),bell:move(r.bell,bell)}
 });
 if(rows.some(x=>(whirling&&(!x.whirling[1]||x.whirling[1]>40))||(bell&&(!x.bell[1]||x.bell[1]>40))))
  return {unavailable:'额外等级超出 1 至 40 级范围或缺少对应技能等级。'};
 const {model,trial}=measure(left,adjusted,estimate,{rows},cache);
 return envelope(model,trial)??{unavailable:model?.unavailable||'无法核对整体变化。'}
}
function reference(actor,common,item,training,cache){
 const {delta,settings}=training;
 if(!delta&&!settings.whirling&&!settings.bell)return null;
 const side={actor,common,item};
 const estimate=staff.joint(actor,actor,common,common,item,item);
 if(!estimate.ok)return {unavailable:estimate.reason};
 const levels=hits.compare(item.basis,item.basis,estimate);
 const passives=delta?project(side,side,levels,{delta,settings:{whirling:0,bell:0}},cache):null;
 const skills=settings.whirling||settings.bell?project(side,side,levels,{settings},cache):null;
 return {passives,skills,both:skills&&passives?project(side,side,levels,training,cache):null}
}
function assess(view){
 if(!view)return {state:'unknown'};
 const pace=bounds(view.rows.map(t=>t.pace)),window=bounds(view.rows.map(t=>t.window));
 const replay=view.rows.some(t=>Object.hasOwn(t,'window'));
 const components=[pace,...(replay?[window]:[])];
 if(!replay)for(const k of ['impact','wave'])components.push(bounds(view.rows.map(t=>t[k])));
 const worst=bounds(components);
 const state=!worst?'unknown':worst[0]>0?'higher':worst[1]<0?'lower':!worst[1]&&!worst[0]?'equal':'mixed';
 return {state,pace,window,low:worst?.[0]??null,high:worst?.[1]??null,assumed:view.assumed}
}
// Per-currency, no FX table. Do not rank an assumed full-hit ceiling as a
// confirmed gain. Never mix a skill-level hypothesis into the price basis.
function tiers(rows){
 const result=[];
 for(const currency of ['exalted','chaos','divine']){
  const picks=rows.filter(r=>Object.keys(r.paid).length===1&&r.paid[currency]>0&&r.evidence.state==='higher'&&
   !r.evidence.assumed&&r.linkMode!=='unknown'&&(!r.bellTrial||r.bellTrial.quality!=null&&
    !r.bellTrial.overLimit&&!r.bellTrial.cases?.some(x=>x.unknownElements))&&
   (r.bellTrial||!r.expectation?.flip));
  if(!picks.length)continue;
  const money=r=>r.paid[currency],gain=r=>r.evidence.low;
  const safer=r=>Math.max(...(r.stress??[Infinity]));
  const minGaps=Math.min(...picks.map(x=>Object.keys(x.missing).length));
  const candidates=picks.filter(x=>Object.keys(x.missing).length===minGaps);
  const high=(a,b)=>gain(b)-gain(a)||safer(a)-safer(b)||money(a)-money(b);
  const cheapest=(a,b)=>money(a)-money(b)||high(a,b);
  const compare=[
   ['低预算',cheapest],['性价比',(a,b)=>gain(b)/money(b)-gain(a)/money(a)||cheapest(a,b)],
   ['长期',(a,b)=>safer(a)-safer(b)||high(a,b)]
  ];
  for(const [label,cmp] of compare){
   const x=candidates.reduce((best,r)=>cmp(r,best)<0?r:best);
   let record=result.find(v=>v.row===x);
   if(!record){record={row:x,currency,labels:[]};result.push(record)}
   record.labels.push(label)
  }
 }
 return result
}
module.exports={measure,envelope,project,reference,assess,tiers};

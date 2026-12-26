'use strict';
// A window is a controlled comparison of the same landed hits. The
// supplied final averages are deliberately not used as raw damage.
function variations(row,per,limit){
 const series=new Map();
 for(const count of ['spent','contacts','capped'])for(const include of [false,true])for(const last of [true,false]){
  const sums=new Map();
  for(const t of row.timeline){
   if(!t.landed||!t.wave||(!last&&t.wave.last))continue;
   const elements=t.wave.elements??'无';
   const n=t.wave[count==='capped'?'contacts':count]-(include?0:1);
   const stacks=per?(count==='capped'?Math.min(limit,n):n):0;
   const key=elements+'-'+stacks;
   if(!sums.has(key))sums.set(key,{elements,stacks,n:0});
   sums.get(key).n++
  }
  const values=[...sums.values()];
  series.set(JSON.stringify(values),values)
 }
 return [...series.values()]
}
// Prepare one compact set of distinct wave samples per durability rule.
// Keep the original addition order inside each hypothesis (even at a
// rounding boundary); ids deduplicate computation, never event counts.
function compile(row,per,limit,cache){
 let plan=cache?.plans.get(row);
 if(plan&&plan.per===per&&plan.limit===limit)return plan;
 const list=[],index=new Map();
 const groups=variations(row,per,limit).map(values=>values.map(({elements,stacks,n})=>{
  const key=elements+'-'+stacks;
  let id=index.get(key);
  if(id==null){
   id=list.length;
   index.set(key,id);
   list.push({elements,scale:1+stacks*(per??0)/100})
  }
  return {id,n}
 }));
 const maxContacts=row.timeline.reduce((n,t)=>t.landed&&t.wave?Math.max(n,t.wave.contacts):n,0);
 plan={groups,list,per,limit,maxContacts,hit:row.hit};
 cache?.plans.set(row,plan);
 return plan
}
function sums(plan,f,ctx){
 const {hit}=plan;
 let stored=ctx.windows?.get(plan);
 const saved=stored?.get(f.key);
 if(saved)return saved;
 const base=(hit.strike?hit.strike*ctx.at(f.strike)?.landed:0)+(hit.impact?hit.impact*ctx.at(f.impact)?.landed:0);
 const samples=plan.list.map(v=>ctx.at(f.wave*v.scale,v.elements)?.landed);
 const values=plan.groups.map(waves=>{
  let sum=base;
  for(const {n,id} of waves)sum+=n*samples[id];
  return sum
 });
 if(ctx.windows){
  if(!stored)ctx.windows.set(plan,stored=new Map());
  if(stored.size>=16)stored.delete(stored.keys().next().value);
  stored.set(f.key,values)
 }
 return values
}
function compare({replay,bell},model,comparison,groups,sides,fn,cache){
 if(!replay||!model?.rows||!bell)return null;
 const {bounds,gain,coefficients,chance,one}=fn;
 const per=bell.morePerHitPct;
 const skip=reason=>({unavailable:reason});
 if(replay.actions.unresolved)return skip('这段记录有未确认的出手。');
 if(replay.cases.some(r=>r.timeline.some(t=>t.reason==='swap')))return skip('记录含换组，无法确认各次使用的节杖。');
 const levels=comparison.rows.map(level=>({mode:level.mode,factors:[0,1].map(i=>{
  const f=coefficients(level,i);
  return {...f,key:[f.strike,f.impact,f.wave].join('/')}
 })}));
 const cases=replay.cases.map(row=>{
  const {unknown,totals,mode,hit}=row;
  if(totals.invalid||unknown.impact||unknown.wave||!Object.values(hit).some(Boolean))
   return {mode,...skip('有无效事件、未确认的命中，或没有打中目标。')};
  const plan=compile(row,per,bell.hitLimit,cache),variants=plan.groups.length;
  function trial(factors,enemy){
   const id=enemy.id;
   if(factors.some(f=>hit.strike&&!f.strike||hit.impact&&!f.impact||hit.wave&&!f.wave||
    row.peakBells&&!(f.max>=row.peakBells)))return {id,...skip('等级不明或并存上限不足。')};
   const scores=[];
   for(const group of groups){
    const left=Array(variants).fill(0),right=Array(variants).fill(0);
    for(const scene of group){
     const selected=fn.resolve?fn.resolve(scene,sides,enemy):scene.packets.map((p,i)=>{
      const rate=chance(sides[i].item.precision,enemy,p.banner);
      return {rate,at:(factor,elements)=>one(p,enemy,factor,scene.scene.crit[i],rate,elements)}
     });
     if(!(selected[0].rate>0&&selected[1].rate>0))return {id,...skip('缺少命中依据或零命中与固定命中记录冲突。')};
     const a=sums(plan,factors[0],selected[0]),b=sums(plan,factors[1],selected[1]);
     for(let j=0;j<variants;j++){
      left[j]+=scene.w*a[j];right[j]+=scene.w*b[j]
     }
    }
    for(let j=0;j<variants;j++)scores.push(gain(left[j],right[j]))
   }
   return {id,pct:bounds(scores)}
  }
  const rows=levels.map(level=>({mode:level.mode,targets:sides[0].actor.staff.targets.map(e=>trial(level.factors,e))}));
  return {mode,variants,unknownElements:row.rhythm.unknownElements,maxContacts:plan.maxContacts,rows}
 });
 const all=cases.flatMap(c=>(c.rows||[]).flatMap(r=>r.targets.flatMap(t=>t.pct||[])));
 const reversed=all.some(n=>n<0)&&all.some(n=>n>0);
 const conflict=cases.some(c=>c.rows?.some(r=>r.targets.some(t=>{
  const pace=model.rows.find(x=>x.mode===r.mode)?.targets.find(y=>y.id===t.id)?.pace;
  return t.pct&&pace&&(pace[0]>0&&t.pct[0]<=0||pace[1]<0&&t.pct[1]>=0)
 })));
 const overLimit=!!per&&cases.some(c=>c.maxContacts>bell.hitLimit);
 return {cases,reversed,conflict,quality:per,assumed:model.assumed,overLimit,
  scope:'按相同命中记录比较已识别的伤害，时间权重近似命中分布。命中仅参与暴击确认，不再乘命中率、速度或手填均伤。每口钟独立，品质按计次或接触、含或不含本击、末次有或无震波分别试算。'+
   (overLimit?'冷却内接触使累计敲击超过耐久。按接触累积品质时分别试算以耐久封顶和不封顶，均未实测。':'')+
   '品质未知时省略，缺失的钟上异常按无作参考。区间仅覆盖所列假设，不能推断换装后节奏或实战 DPS。'}
}
module.exports={compare};

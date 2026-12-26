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
function compare({replay,bell},model,comparison,groups,sides,fn){
 if(!replay||!model?.rows||!bell)return null;
 const {bounds,gain,coefficients,chance,one}=fn;
 const per=bell.morePerHitPct;
 const skip=reason=>({unavailable:reason});
 if(replay.actions.unresolved)return skip('这段记录有未确认的出手。');
 if(replay.cases.some(r=>r.timeline.some(t=>t.reason==='swap')))return skip('记录含换组，无法确认各次使用的节杖。');
 const cases=replay.cases.map(row=>{
  const {unknown,totals,mode,hit}=row;
  if(totals.invalid||unknown.impact||unknown.wave||!Object.values(hit).some(Boolean))
   return {mode,...skip('有无效事件、未确认的命中，或没有打中目标。')};
  const plans=variations(row,per,bell.hitLimit);
  const maxContacts=row.timeline.reduce((n,t)=>t.landed&&t.wave?Math.max(n,t.wave.contacts):n,0);
  function trial(level,enemy){
   const factors=[0,1].map(i=>coefficients(level,i));
   const id=enemy.id;
   if(factors.some(f=>hit.strike&&!f.strike||hit.impact&&!f.impact||hit.wave&&!f.wave||
    row.peakBells&&!(f.max>=row.peakBells)))return {id,...skip('等级不明或并存上限不足。')};
   const scores=[];
   for(const group of groups){
    const totals=sides.map((s,i)=>{
     const values=plans.map(()=>0);
     for(const {scene,w,packets} of group){
      const packet=packets[i];
      const rate=chance(s.item.precision,enemy,packet.banner);
      if(!(rate>0))return null;
      const onHit=(k,scale=1,elements)=>one(packet,enemy,factors[i][k]*scale,scene.crit[i],rate,elements)?.landed;
      const base=(hit.strike?hit.strike*onHit('strike'):0)+(hit.impact?hit.impact*onHit('impact'):0);
      const cache=new Map();
      for(const [j,waves] of plans.entries()){
       let sum=base;
       for(const {n,elements,stacks} of waves){
        const key=elements+'-'+stacks;
        if(!cache.has(key))cache.set(key,onHit('wave',1+stacks*(per??0)/100,elements));
        sum+=n*cache.get(key)
       }
       values[j]+=w*sum
      }
     }
     return values
    });
    if(totals.includes(null))return {id,...skip('缺少命中依据或零命中与固定命中记录冲突。')};
    for(let j=0;j<plans.length;j++)scores.push(gain(totals[0][j],totals[1][j]))
   }
   return {id,pct:bounds(scores)}
  }
  const rows=comparison.rows.map(level=>({mode:level.mode,targets:sides[0].actor.staff.targets.map(e=>trial(level,e))}));
  return {mode,variants:plans.length,unknownElements:row.rhythm.unknownElements,maxContacts,rows}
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

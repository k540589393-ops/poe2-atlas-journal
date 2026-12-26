'use strict';
// One engine run per independent basket. Only server-side tickets from the
// current character and search can supply equipment or prices.
const pob=require('./pob.cjs'),gear=require('./pob-gear.cjs'),steps=require('./pob-steps.cjs');
const {isDeepStrictEqual}=require('node:util');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
function baseline(scene){
 const {skillId,group,weaponSet,tree,enemy,sheet,freeSpirit,requirements,levelRequirements,pools,dps,unit}=scene;
 return {skillId,group,weaponSet,tree,enemy,sheet,freeSpirit,requirements,levelRequirements,pools,dps,
  showAverage:scene.showAverage,averageDamage:scene.averageDamage,statSet:scene.statSet,
  unit:unit&&[unit.id,unit.action,unit.count,unit.hitDps,unit.spiritCost]}
}
function summary(r,control,ticket,index){
 const state=r.after.map;
 const row={index,tier:ticket?.tier||'保留现装',paid:ticket?.paid||{},quoted:ticket?.time,
  items:ticket?.items.map(x=>({slot:x.slot,base:x.base}))||[],
  gaps:steps.deficits(state),intermediate:r.steps.slice(0,-1).filter(s=>s.gaps.length).map(s=>({kind:s.kind,gaps:s.gaps})),
  sheet:state.sheet,requirements:state.requirements,levelRequirements:state.levelRequirements,freeSpirit:state.freeSpirit,manaCost:state.manaCost,manaRate:state.manaRate,life:state.pools.Life,es:state.pools.EnergyShield};
 for(const key of ['map','boss']){
  check(isDeepStrictEqual(baseline(r.before[key]),baseline(control.before[key])),'各档的试算基准不一致，已停止比较。');
  const end=r.after[key];
  row[key]={dps:end.dps,ehp:end.pools.TotalEHP??null,fromOriginal:r.delta[key],
   fromRetained:steps.difference(control.after[key],end)};
  if(Number.isFinite(end.averageDamage)){
   const from=control.after[key];
   Object.assign(row[key],{showAverage:end.showAverage,statSet:end.statSet,averageDamage:end.averageDamage});
   row[key].fromRetained.averageDamagePct=from.averageDamage>0&&from.statSet===end.statSet?
    100*(end.averageDamage/from.averageDamage-1):null
  }
  if(end.unit)Object.assign(row[key],{hitDps:end.unit.hitDps,total:end.unit.scenario?.total??null,reason:end.unit.reason})
 }
 return row
}
async function compare(card,keys,args,current,calculate=pob.compare){
 check(Array.isArray(keys)&&keys.length>=1&&keys.length<=3&&keys.every(x=>typeof x==='string'&&x)&&new Set(keys).size===keys.length,
  '请选择本次联查的 1 至 3 套不同组合。');
 function tickets(){
  check(current(),'角色已变化，跨方案试算已停止。');
  return keys.map(key=>gear.recall(card,key))
 }
 const offers=tickets();
 const run=(opts,ticket)=>calculate(opts,undefined,card.archive.profile,card.pobGroups,ticket);
 const control=await run({...args,checkRewards:true});
 const rows=[summary(control,control,null,0)];
 let detail,selected=0;
 for(const [i,ticket] of offers.entries()){
  tickets();
  try{
   const result=await run({...args,checkRewards:false},ticket);
   rows.push(summary(result,control,ticket,i+1));
   if(!detail){detail=result;selected=i+1}
  }catch(e){
   if(!e.publicMessage)throw e;
   rows.push({index:i+1,tier:ticket.tier,paid:ticket.paid,quoted:ticket.time,error:e.publicMessage})
  }
 }
 tickets();
 const result=detail||control;
 result.calibration=control.calibration;
 result.tiers={selected,rows};
 return result
}
module.exports={compare,summary};

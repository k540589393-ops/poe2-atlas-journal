'use strict';
// One engine run per independent basket. Only server-side tickets from the
// current character and search can supply equipment or prices.
const pob=require('./pob.cjs'),gear=require('./pob-gear.cjs'),steps=require('./pob-steps.cjs');
const {isDeepStrictEqual}=require('node:util');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
function baseline(scene){
 const {skillId,group,weaponSet,tree,enemy,sheet,freeSpirit,requirements,levelRequirements,pools,dps,unit}=scene;
 return {skillId,group,weaponSet,tree,enemy,sheet,freeSpirit,requirements,levelRequirements,pools,dps,
  maximumHit:scene.maximumHit,resistCaps:scene.resistCaps,armourSockets:scene.armourSockets,enemyDefense:scene.enemyDefense,playerHitStats:scene.playerHitStats,playerHitDamage:scene.playerHitDamage,
  manaCost:scene.manaCost,manaRate:scene.manaRate,payable:scene.payable,unsupported:scene.unsupported,
  showAverage:scene.showAverage,averageDamage:scene.averageDamage,statSet:scene.statSet,
  unit:unit&&[unit.id,unit.action,unit.count,unit.hitDps,unit.spiritCost]}
}
function sameBaseline(a,b){
 const banner=x=>x.audit28?.banner?.before;
 return a.engine===b.engine&&(!banner(a)||!banner(b)||isDeepStrictEqual(banner(a),banner(b)))&&
  ['map','boss'].every(k=>isDeepStrictEqual(baseline(a.before[k]),baseline(b.before[k])))
}
// The MCP defense pool uses *ResistTotal. The character sheet has the
// effective (capped) values. An absent pool must never become a zero.
function defenses(scene){
 const totalResist={};
 for(const k of ['FireResist','ColdResist','LightningResist','ChaosResist']){
  if(Number.isFinite(scene.pools[k]))totalResist[k]=scene.pools[k]
 }
 return {sheet:scene.sheet,...(scene.resistCaps?{resistCaps:scene.resistCaps}:{}),...(Object.keys(totalResist).length?{totalResist}:{}),
  life:scene.pools.Life,es:scene.pools.EnergyShield,freeSpirit:scene.freeSpirit,
  manaCost:scene.manaCost,manaRate:scene.manaRate,payable:scene.payable}
}
function sceneEvidence(end){
 const out={dps:end.dps??null,ehp:end.pools.TotalEHP??null,maximumHit:end.maximumHit};
 if(Number.isFinite(end.averageDamage))Object.assign(out,{showAverage:end.showAverage,statSet:end.statSet,averageDamage:end.averageDamage});
 if(end.unit)Object.assign(out,{hitDps:end.unit.hitDps,total:end.unit.scenario?.total??null,reason:end.unit.reason});
 return out
}
function summary(r,control,ticket,index){
 check(sameBaseline(r,control),'各档的试算基准不一致，已停止比较。');
 const state=r.after.map;
 const row={index,tier:ticket?.tier||'保留现装',paid:ticket?.paid||{},quoted:ticket?.time,
  items:ticket?.items.map(x=>({slot:x.slot,base:x.base}))||[],
  gaps:steps.deficits(state),intermediate:r.steps.slice(0,-1).filter(s=>s.gaps.length).map(s=>({kind:s.kind,gaps:s.gaps})),
  ...defenses(state),requirements:state.requirements,levelRequirements:state.levelRequirements};
 if(r.audit28?.banner)row.banner=r.audit28.banner.after;
 if(r.runeTrial)row.runeTrial=require('./pob-rune-trial.cjs').brief(r.runeTrial);
 if(r.audit28?.scenario)row.spiritScenario=r.audit28.scenario[1];
 if(!steps.manaGap(state)&&steps.manaGap(r.after.boss))row.gaps.push('标准首领场景魔力池不足以使用一次主技能');
 for(const key of ['map','boss']){
  const end=r.after[key];
  row[key]={...sceneEvidence(end),fromOriginal:r.delta[key],
   fromRetained:steps.difference(control.after[key],end)};
  // The 0.28 audit already removes unverified actors, DoT and trigger data.
  for(const [field,source] of [['enemyDefense','enemies'],['playerHitStats','hits'],['playerHitDamage','damage']]){
   const value=r.audit28?.[source]?.after?.[key];
   if(value)row[key][field]=value
  }
  if(key==='boss'&&(end.manaCost!==state.manaCost||end.payable!==state.payable)){
   row[key].manaCost=end.manaCost??null;
   row[key].payable=end.payable??null
  }
  if(Number.isFinite(end.averageDamage)){
   const from=control.after[key];
   row[key].fromRetained.averageDamagePct=from.averageDamage>0&&from.statSet===end.statSet?
    100*(end.averageDamage/from.averageDamage-1):null
  }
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
module.exports={compare,summary,sameBaseline,defenses,sceneEvidence};

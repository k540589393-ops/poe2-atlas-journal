'use strict';
// Pinned PoB2 0.28.0 e149e23, MIT (POB-NOTICE.txt). Data/Misc.lua
// monsterArmourTable/monsterEvasionTable, ConfigOptions.lua None/Boss,
// CalcDefence.lua hitChance/armourReductionF and CalcOffence.lua.
// The Squire actor is unavailable in the upstream time model.
const armourByLevel=[
 3,6,8,10,13,16,19,22,26,30,34,39,43,49,54,60,67,73,81,89,97,106,116,126,
 137,149,161,174,189,204,220,237,255,274,295,317,340,364,391,418,448,479,512,
 547,585,624,666,711,758,808,861,917,976,1039,1105,1176,1250,1329,1412,1500,
 1594,1692,1796,1906,2023,2146,2276,2413,2558,2712,2874,3044,3225,3416,3617,
 3829,4053,4290,4540,4803,5081,5375,5684,6011,6355
];
const evasionByLevel=[
 24,30,36,43,49,56,63,70,77,84,91,98,105,113,120,128,136,144,152,160,
 168,176,185,193,202,211,220,229,238,247,257,266,276,286,296,306,316,326,337,347,
 358,369,380,391,403,414,426,438,449,462,474,486,499,511,524,537,551,564,578,591,
 605,619,634,648,663,677,692,708,723,738,754,770,786,803,819,836,853,870,887,905,
 923,941,959,977,996
];
const elements=['fire','cold','lightning','chaos'];
const keys=['armour',...elements];
function check(valid,message){
 if(!valid)throw Object.assign(Error(message),{publicMessage:message})
}
function prepare(raw,playerLevel){
 const level=raw.targetLevel??(Number.isInteger(playerLevel)&&playerLevel>0?Math.min(playerLevel,85):null);
 const list=[];
 if(level!=null){
  check(Number.isInteger(level)&&level>=1&&level<=85,'对照怪物等级请填 1 至 85 的整数。');
  const base={level,armour:armourByLevel[level-1],evasion:evasionByLevel[level-1],chaos:0};
  for(const id of ['map','boss']){
   const resist=id==='map'?0:30;
   list.push({id,...base,fire:resist,cold:resist,lightning:resist})
  }
 }
 const e=raw.enemy;
 if(e!=null){
  check(typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length===keys.length&&
   keys.every(k=>Object.hasOwn(e,k)&&Number.isInteger(e[k])&&
    (k==='armour'?e[k]>=0&&e[k]<=1e7:e[k]>=-200&&e[k]<=90)),
   '自定敌人需同时填写护甲（0 至 1000 万）及火、冰、电、混沌有效抗性（各 -200 至 90），均取整数。');
  list.push({id:'custom',...Object.fromEntries(keys.map(k=>[k,e[k]]))})
 }
 return list
}
const pair=r=>Array.isArray(r)&&r.length===2&&Number.isFinite(r[0])&&Number.isFinite(r[1])&&r[0]>=0&&r[0]<=r[1];
function mean(r,scale){
 return (Math.floor(r[0]*scale+.5)+Math.floor(r[1]*scale+.5))/2
}
// Scale the physical portion before calculating armour. Keep all other
// types separate until after rounding, crit and their own resistance.
function branch(armour,physical,untyped,fire,cold,lightning,chaos,rf,rc,rl,rx,m){
 const d=physical*m;
 const reduction=d?Math.min(.75,armour/(armour+10*d)):0;
 return d*(1-reduction)+untyped*rf+fire*m*rf+cold*m*rc+lightning*m*rl+chaos*m*rx
}
// A caller with many skill factors can validate and bind the same
// pre-mitigation ranges and opponent once. No input arrays are modified.
function bind(ranges,target,multiplier,options){
 if(!Number.isFinite(multiplier)||multiplier<1)return null;
 if(!Array.isArray(ranges?.untyped)||!keys.every(k=>Number.isFinite(target?.[k]))||target.armour<0)return null;
 const {armour,fire,cold,lightning,chaos}=target;
 // Mixed unnamed elemental damage is usable only when all three
 // multipliers are identical. Never assume that a coloured line is fire.
 if(ranges.untyped.length&&(fire!==cold||cold!==lightning))return null;
 const {physical,fire:f,cold:c,lightning:l,chaos:x,untyped}=ranges;
 if(!pair(physical)||!pair(f)||!pair(c)||!pair(l)||!pair(x))return null;
 for(const r of untyped)if(!pair(r))return null;
 const rf=1-fire/100,rc=1-cold/100,rl=1-lightning/100,rx=1-chaos/100;
 const chance=options?.chance,critEffective=options?options.crit*chance/100:0,p=critEffective/100;
 return factor=>{
  if(!Number.isFinite(factor)||factor<=0)return null;
  const scale=factor/100,d=mean(physical,scale),a=mean(f,scale),b=mean(c,scale),e=mean(l,scale),z=mean(x,scale);
  let n=0,k=0;
  for(const r of untyped){
   const u=mean(r,scale);
   n+=u;k+=u*multiplier
  }
  const critical=branch(armour,d,k,a,b,e,z,rf,rc,rl,rx,multiplier);
  if(!Number.isFinite(critical))return null;
  if(!options)return critical;
  const normal=branch(armour,d,n,a,b,e,z,rf,rc,rl,rx,1);
  const onHit=normal*(1-p)+critical*p,perAttempt=onHit*(chance/100);
  return Number.isFinite(onHit)?{normal,critical,critEffective,onHit,perAttempt}:null
 }
}
function hit(ranges,factor,target,multiplier=1){
 return bind(ranges,target,multiplier)?.(factor)??null
}
// Effective accuracy already includes any distance adjustment. A skill
// which cannot be evaded should use 100 directly, outside this formula.
function accuracyChance(accuracy,evasion){
 if(!Number.isFinite(accuracy)||!Number.isFinite(evasion)||accuracy<0||evasion<0||(!accuracy&&!evasion))return null;
 const chance=accuracy*1.25/(accuracy+evasion*.3)*100;
 return Number.isFinite(chance)?Math.max(5,Math.min(100,Math.round(chance))):null
}
// No block, lucky rolls or special crit rules. PoB confirms a rolled
// critical with accuracy. Failure leaves an ordinary landed hit. Only
// attempts (not an observed count of landed hits) pay for misses as well.
function bindExpected(ranges,target,options){
 const {chance,crit,multiplier}=options||{};
 if(![chance,crit].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||!Number.isFinite(multiplier)||multiplier<1)return null;
 return bind(ranges,target,multiplier,options)
}
function expected(ranges,factor,target,options){
 return bindExpected(ranges,target,options)?.(factor)??null
}
module.exports={prepare,hit,accuracyChance,expected,bindExpected};

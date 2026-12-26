'use strict';
// Pinned PoB2 0.28.0 e149e23, MIT (POB-NOTICE.txt). Data/Misc.lua
// monsterArmourTable, ConfigOptions.lua None/Boss, CalcDefence.lua
// armourReductionF and CalcOffence.lua. Assumes a normal landed hit.
// The Squire actor is unavailable in the upstream time model.
const armourByLevel=[
 3,6,8,10,13,16,19,22,26,30,34,39,43,49,54,60,67,73,81,89,97,106,116,126,
 137,149,161,174,189,204,220,237,255,274,295,317,340,364,391,418,448,479,512,
 547,585,624,666,711,758,808,861,917,976,1039,1105,1176,1250,1329,1412,1500,
 1594,1692,1796,1906,2023,2146,2276,2413,2558,2712,2874,3044,3225,3416,3617,
 3829,4053,4290,4540,4803,5081,5375,5684,6011,6355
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
  const base={level,armour:armourByLevel[level-1],chaos:0};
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
function hit(ranges,factor,target){
 if(!Number.isFinite(factor)||factor<=0)return null;
 const {armour,fire,cold,lightning}=target;
 // Mixed unnamed elemental damage is usable only when all three
 // multipliers are identical. Never assume that a coloured line is fire.
 if(ranges.untyped.length&&(fire!==cold||cold!==lightning))return null;
 const scale=factor/100;
 // The PoB hit pass rounds each endpoint per damage type before
 // computing the mean. Rounding a combined elemental roll can differ.
 const mean=([lo,hi])=>(Math.floor(lo*scale+.5)+Math.floor(hi*scale+.5))/2;
 const physical=mean(ranges.physical);
 const reduction=physical?Math.min(.75,armour/(armour+10*physical)):0;
 let total=physical*(1-reduction)+ranges.untyped.reduce((n,r)=>n+mean(r),0)*(1-fire/100);
 for(const k of elements)total+=mean(ranges[k])*(1-target[k]/100);
 return Number.isFinite(total)?total:null
}
module.exports={prepare,hit};

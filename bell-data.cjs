'use strict';
// Derived attack percentages, in level order, checked independently against
// the CN 1.0 stat sets and PoB2 0.26.0. No event or hit count is inferred.
// Keep only the two damage components. The parent stat set deals no damage.
const impact=[100,110,122,133,145,157,170,182,193,205,
 219,233,249,266,285,305,328,352,379,408,
 440,474,510,550,592,638,688,741,798,860,
 926,998,1075,1158,1247,1344,1448,1559,1680,1810];
const shockwave=[45,49,54,59,63,68,72,76,79,83,
 86,89,93,96,100,104,107,111,115,119,
 123,127,131,135,140,144,149,154,159,164,
 170,176,181,187,194,200,207,214,221,228];
const valid=(n,q,a)=>Number.isInteger(n)&&n>=1&&n<=40&&
 Number.isInteger(q)&&q>=0&&q<=100&&typeof a==='boolean';
// Alternate is the EXTRA quality effect of Advanced Thaumaturgy, not
// ordinary gem quality. As in CalcTools.lua, truncate each effect once.
function bellData(level,quality=0,alternate=false){
 if(!valid(level,quality,alternate))return null;
 return {level,quality,alternate,combo:4,comboExpiryMs:6000,durationMs:6000,hitLimit:10+(alternate?Math.floor(quality/4):0),
  maxBells:Math.min(4,1+Math.floor(level/8)),shockwaveCooldownMs:300,cooldownMs:500,attackSpeedMultiplier:1.2,
  impactPct:impact[level-1],shockwavePct:shockwave[level-1],morePerHitPct:Math.floor(quality*15/100),
  physicalAsExtraPerAilmentPct:30}
}
function whirlingData(level,quality=0,alternate=false){
 if(!valid(level,quality,alternate))return null;
 // The simulation module also consumes these functions.
 const {attackPct}=require('./simulation.cjs');
 return {level,quality,alternate,attackPct:attackPct[level-1],additionalAttackTimeMs:1500,
  stunMorePct:Math.floor(quality*3/2),physicalMorePct:alternate?quality:0,hitsPerUse:null}
}
// Static magnitudes only. Skill compatibility, the target's isolation and the
// elemental fraction of the hit have to be established by the caller.
const supportData=Object.freeze({
 vorana:Object.freeze({areaIncPct:35,isolatedHitMorePct:25,isolationRadiusM:6}),
 elementalArmament:Object.freeze({elementalAttackMorePct:25}),
 feedingFrenzy:Object.freeze({minionDamageMorePct:35,minionTakenMorePct:30})
});
// Final flat values (BaseResolvedValues), before applying the link caster's
// maximum life. No range, uptime, or target selection can be inferred here.
const fireLow=[8,9,10,12,13,15,17,19,21,23,25,27,30,32,35,37,40,43,46,49,
 52,56,59,62,66,69,73,77,81,85,89,93,98,102,107,111,116,121,126,131];
const fireHigh=[11,12,14,16,19,21,24,26,29,32,35,38,42,45,49,52,56,60,64,69,
 73,78,82,87,92,97,102,108,113,119,125,131,137,143,149,156,162,169,176,183];
function holyflameData(level,quality=0){
 if(!valid(level,quality,false))return null;
 // Keep the signed quality modifier separate from the magnitude of the
 // negative base stat. No net damage reduction is assumed by the model.
 return {level,quality,minFire:fireLow[level-1],maxFire:fireHigh[level-1],lifePct:2,
  baseMinionTakenLessPct:34+level,qualityTakenModPct:Math.floor(quality/4),
  graceMs:5000,canLinkMinions:true,rangeM:null}
}
module.exports={bellData,whirlingData,supportData,holyflameData};

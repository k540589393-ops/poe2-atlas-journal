'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {bellData,whirlingData,supportData,holyflameData}=require('../bell-data.cjs');

test('落地和震波的基础倍率独立，可用钟数在 8、16、24 级提高',()=>{
 for(const [level,max,impact,wave,whirl] of [
  [1,1,100,45,40],[7,1,170,72,68],[8,2,182,76,73],[15,2,285,100,114],
  [16,3,305,104,122],[18,3,352,111,141],[23,3,510,131,204],
  [24,4,550,135,220],[40,4,1810,228,724]
 ]){
  const b=bellData(level),w=whirlingData(level);
  assert.deepEqual([b.maxBells,b.impactPct,b.shockwavePct,w.attackPct],[max,impact,wave,whirl]);
  assert.equal(w.hitsPerUse,null)
 }
});
test('连击失效、钟寿命、放置冷却和震波间隔分列，不能由动作时间推算命中次数',()=>{
 const b=bellData(18);
 assert.equal(b.combo,4);assert.equal(b.comboExpiryMs,6000);assert.equal(b.durationMs,6000);
 assert.equal(b.cooldownMs,500);assert.equal(b.attackSpeedMultiplier,1.2);
 assert.equal(b.shockwaveCooldownMs,300);assert.equal(b.physicalAsExtraPerAilmentPct,30);
 assert.equal(whirlingData(18).additionalAttackTimeMs,1500)
});
test('品质按各自效果截去小数，只有奇术深造另外增加可承受的击中次数',()=>{
 for(const [q,damage,hits] of [[0,0,10],[6,0,11],[7,1,11],[13,1,13],[14,2,13],[19,2,14],[20,3,15]]){
  const b=bellData(18,q),extra=bellData(18,q,true);
  assert.equal(b.morePerHitPct,damage);assert.equal(b.hitLimit,10);
  assert.equal(extra.morePerHitPct,damage);assert.equal(extra.hitLimit,hits)
 }
 const normal=whirlingData(18,20),advanced=whirlingData(18,20,true);
 assert.deepEqual([normal.stunMorePct,normal.physicalMorePct],[30,0]);
 assert.deepEqual([advanced.stunMorePct,advanced.physicalMorePct],[30,20])
});
test('圣焰羁绊使用逐级基础火伤，承伤品质独立，未推断距离',()=>{
 for(const [n,min,max,less] of [[1,8,11,35],[18,43,60,52],[20,49,69,54],[40,131,183,74]]){
  const h=holyflameData(n,20);
  assert.deepEqual([h.minFire,h.maxFire,h.lifePct,h.baseMinionTakenLessPct,h.qualityTakenModPct],[min,max,2,less,5]);
  assert.equal(h.canLinkMinions,true);assert.equal(h.rangeM,null);assert.equal(h.graceMs,5000);
  assert.equal(holyflameData(n).qualityTakenModPct,0)
 }
});
test('辅助保留独立条件，禁止把范围、元素与承伤合并成单一全伤乘数',()=>{
 assert.deepEqual(supportData.vorana,{areaIncPct:35,isolatedHitMorePct:25,isolationRadiusM:6});
 assert.deepEqual(supportData.elementalArmament,{elementalAttackMorePct:25});
 assert.deepEqual(supportData.feedingFrenzy,{minionDamageMorePct:35,minionTakenMorePct:30})
});
test('越界、缺等级、浮点或文本输入不能静默套用默认值',()=>{
 for(const get of [bellData,whirlingData,holyflameData]){
  for(const n of [undefined,null,'18',0,41,18.1,Infinity,NaN])assert.equal(get(n),null);
  for(const q of [null,'20',-1,101,.5,Infinity,NaN])assert.equal(get(18,q),null)
 }
 assert.equal(bellData(18,20,'false'),null);assert.equal(whirlingData(18,20,1),null)
});

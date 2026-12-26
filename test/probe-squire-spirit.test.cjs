'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {probe}=require('../tools/probe-squire-spirit.cjs');

// No real engine here. Only the explicit CLI runs the local PoB2 installation.
function sample(free){
 const row={skillId:'SquireCompanionPlayer',group:1,tree:'1_0',weaponSet:1,
  sheet:{Spirit:400,Str:111,Dex:111,Int:107},freeSpirit:free,
  levelRequirements:{character:82,item:40,gem:78},requirements:{Dex:75,Int:75}};
 return {before:{map:row,boss:structuredClone(row)}}
}
test('合成骑士的四组对照严格分组，复现差异也保留待核提示',async()=>{
 const calls=[],values=[400,400,370,370,310,310,316,316];
 const report=await probe(async({code,checkRewards})=>{
  assert.equal(checkRewards,true);
  assert.match(code,/\+300 to Spirit/);
  const groups=code.match(/<Skill [^>]+>.*?<\/Skill>/g);
  assert.match(groups[0],/SquireCompanion.*WhirlingAssault.*TempestBell/);
  const legacy=calls.length%2===1,n=[0,1,3,3][Math.floor(calls.length/2)];
  assert.equal(groups.length,legacy?2:n+1);
  assert.equal(code.includes('EnduringLegacyReservation'),legacy);
  assert.equal((code.match(/Banner" level=/g)||[]).length,n);
  if(calls.length>=6)assert.match(code,/WarBanner" level="6" quality="20".*DefianceBanner" level="12" quality="20".*DreadBanner" level="17" quality="0"/);
  calls.push(code);
  return sample(values.shift())
 });
 assert.equal(new Set(calls).size,8);
 assert.equal(report.status,'known-gap-reproduced');
 assert.match(report.note,/需在游戏中校准/);
 assert.deepEqual(report.rows.map(r=>r.legacyBaseBeforeEfficiency),[0,60,180,180]);
 assert.deepEqual(report.rows.map(r=>r.legacy.reserved),[0,30,90,84])
});
test('引擎保留漂移需要复审，切组、漏数据或两场景矛盾直接中止',async()=>{
 const changed=await probe(async()=>sample(400));
 assert.equal(changed.status,'review-required');
 assert.deepEqual(changed.rows.map(r=>r.matches),[true,false,false,false]);
 for(const edit of [r=>r.group=2,r=>r.sheet.Dex=30,r=>r.levelRequirements.gem=83,
   r=>delete r.freeSpirit,r=>r.freeSpirit=390,r=>r.skillId='SparkPlayer']){
  const x=sample(400);edit(x.before.map);
  await assert.rejects(()=>probe(async()=>x),/无法核实|不一致/)
 }
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {probe,probeGrants,evidence}=require('../tools/probe-squire-spirit.cjs');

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
  assert.match(groups[0],/source="Tree:52006"/);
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
const grantSource='Item:2:The Fallen Formation, Lamellar Mail';
function engineRow({removed=false,separate=false}={}){
 const gem=(skillId,level=18)=>({skillId,level,quality:0,enabled:true});
 const groups=[{index:1,enabled:true,gems:['SquireCompanionPlayer','WhirlingAssaultPlayer','TempestBellPlayer'].map(id=>gem(id))}];
 const flags=[gem('WarBannerReservationPlayer',6),gem('DefianceBannerReservationPlayer',12),gem('DreadBannerReservationPlayer',17)];
 let xml='<Item id="2">\nThe Fallen Formation\nLamellar Mail\n'+(removed?'':'Grants Skill: Level 18 Enduring Legacy\n')+
  '</Item><Slot itemId="2" name="Body Armour"/><Skill enabled="true" source="Tree:52006"></Skill>';
 if(removed)xml+='<Skill removed="true" removedSource="'+grantSource+'" removedSkillId="EnduringLegacyReservationPlayer"></Skill>';
 else{
  groups.push({index:2,slot:'Body Armour',enabled:true,gems:[gem('EnduringLegacyReservationPlayer'),...separate?[]:flags]});
  xml+='<Skill enabled="true" slot="Body Armour" source="'+grantSource+'"></Skill>';
  if(separate){
   groups.push({index:3,slot:'Body Armour',enabled:true,gems:flags});
   xml+='<Skill enabled="true" slot="Body Armour"></Skill>'
  }
 }
 const result=sample(null);
 for(const row of Object.values(result.before))row[Symbol.for('atlas.probeSpirit')]=removed?400:310;
 return {result,xml,list:{mainSocketGroup:1,groups}}
}
test('授予回读须保留来源，区分同槽独立组、已移除缓存和私有诊断精魂',()=>{
 const bound=evidence(engineRow(),'试验');
 assert.equal(bound.bound,true);assert.equal(bound.attached.length,3);assert.equal(bound.reserved,90);
 const separated=evidence(engineRow({separate:true}),'试验');
 assert.equal(separated.bound,true);assert.equal(separated.attached.length,0);assert.equal(separated.outside.length,3);
 const removed=evidence(engineRow({removed:true}),'试验');
 assert.equal(removed.bound,false);assert.equal(removed.legacyGroups,0);assert.equal(removed.reserved,0);
 const stale=engineRow();stale.xml=stale.xml.replace('Item:2:', 'Item:3:');
 assert.equal(evidence(stale,'试验').bound,false);
 const duplicate=engineRow();duplicate.list.groups.push(duplicate.list.groups[0]);
 assert.throws(()=>evidence(duplicate,'试验'),/侍从组/);
 const hidden=engineRow();delete hidden.result.before.map[Symbol.for('atlas.probeSpirit')];
 assert.throws(()=>evidence(hidden,'试验'),/无法核实/)
});
test('装备校验包含自动授予、临时关组和删除词缀三种独立输入，缺失响应不可判为成功',async()=>{
 let fixtures;
 await assert.rejects(()=>probeGrants(data=>{fixtures=data;return []},async()=>null),/缺少对照/);
 assert.equal(fixtures.length,10);
 assert.match(fixtures[1],/Grants Skill: Level 18 Enduring Legacy/);
 assert.doesNotMatch(fixtures[1],/EnduringLegacyReservation/);
 assert.match(fixtures[5],/source="Item:2:.*EnduringLegacyReservation.*WarBanner.*DefianceBanner.*DreadBanner/);
 assert.match(fixtures[8],/enabled="false".*source="Item:2:/);
 assert.doesNotMatch(fixtures[9],/Grants Skill/);
 assert.match(fixtures[9],/source="Item:2:/)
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

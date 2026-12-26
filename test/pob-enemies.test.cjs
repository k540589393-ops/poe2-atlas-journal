'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const engine=require('../pob28.cjs');
const ui=fs.readFileSync(require.resolve('../pob-ui.js'),'utf8');
const render=require('node:vm').runInNewContext(ui+'\nenemyDefenseText',{});
function sample(block={}){
 const row=enemy=>({enemy,dps:100,unsupported:false,...block,enemyDefense:{
  level:81,base:{armour:0,evasion:931,lightning:30,chaos:0,cold:null,fire:NaN,physicalReduction:undefined},
  resist:{lightning:20,chaos:-10,fire:'0',untested:4},playerHit:{lightning:0.92,cold:-4,physical:Infinity},
  untrusted:'private data'
 }});
 const phase=()=>({map:row('None'),boss:row('Boss')});
 const result={before:phase(),after:phase(),limits:''};
 delete result.before.map.enemyDefense.base.lightning;
 delete result.before.map.enemyDefense.resist.lightning;
 result.after.map.enemyDefense.playerHit.lightning=1.1;
 return engine.annotate(result,{disabled:[],verifiedGrants:null,inputGroup:1,engineGroup:1})
}
test('对手基础、通用抗性和本体命中倍率分开显示，零值保留，缺项与其他数据不回传',()=>{
 const r=sample(),a=engine.summary(r),e=a.敌人防御;
 assert.deepEqual(e.before.map.base,{armour:0,evasion:931,chaos:0});
 assert.deepEqual(e.before.boss.resist,{lightning:20,chaos:-10});
 assert.deepEqual(e.before.boss.playerHit,{lightning:0.92});
 assert.equal(e.after.map.playerHit.lightning,1.1);
 assert.equal(r.after.map.dps,100);assert.equal(r.after.boss.dps,100);
 assert.equal(r.before.map.enemyDefense,e.before.map);
 assert.doesNotMatch(JSON.stringify(r),/private data|untested/);
 const text=render(e,String).join('\n');
 assert.match(text,/标准首领.*基础护甲 0.*配置抗性 电30%.*通用抗性 电20%/);
 assert.match(text,/普通怪 · 改后.*本体非暴击命中倍率.*电1.1 倍/);
 assert.doesNotMatch(text,/冰0%|火0%|标准首领 · 改后/);
 assert.match(a.敌人防御口径,/不可重复套用或转给侍从/);
 assert.equal(render(null,String).length,0)
});
test('侍从、触发和未覆盖的主技能只展示对手自身配置，错位场景不展示',()=>{
 for(const tag of [{unsupported:true},{unit:{}},{squireGroup:true},{triggerUnverified:true},{triggered:true},{dps:null}]){
  const r=sample(tag),e=engine.summary(r).敌人防御;
  assert.equal(e.before.boss.base.lightning,30);
  assert.doesNotMatch(JSON.stringify(e),/playerHit/);
  assert.doesNotMatch(render(e,String).join('\n'),/命中倍率/)
 }
 const wrong=sample({enemy:'Boss'});assert.equal(wrong.audit28.enemies.before.map,undefined);
 assert.equal(wrong.before.map.enemyDefense,undefined);
 const absent=engine.annotate({before:{map:{enemy:'None',enemyDefense:{level:0,base:{}}}},limits:''},{disabled:[],verifiedGrants:null});
 assert.equal(engine.summary(absent).敌人防御,undefined)
});

// Optional pinned-engine comparison. All requests are generated here;
// stage() verifies the source and runs only a disposable adapter copy.
if(process.env.ATLAS_TEST_POB28)test('0.28 离线核对抗性原值、减抗、穿透、上限及合成侍从组隔离',{timeout:120000},async()=>{
 const snapshot=require('../tools/pob28-snapshot.cjs'),{driver28}=require('../pob28-driver.cjs');
 const pob=require('../pob.cjs');
 await snapshot.stage(process.env.ATLAS_TEST_POB28,async dir=>{
  const code=driver28(snapshot.ready(),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua')));
  fs.writeFileSync(path.join(dir,'src/mcp_entry.lua'),code);
  const spark=cfg=>pob.compare28({code:pob.example.replace('</PathOfBuilding2>',
   '<Config activeConfigSet="1"><ConfigSet id="1">'+cfg+'</ConfigSet></Config></PathOfBuilding2>'),life:1},dir);
  const natural=await spark('');
  assert.equal(natural.before.map.dps,125.35);assert.equal(natural.before.boss.dps,87.745);
  for(const stage of [natural.before,natural.after]){
   assert.deepEqual(stage.map.enemyDefense,{level:81,base:{armour:5081,evasion:923},playerHit:{lightning:1}});
   const boss=stage.boss.enemyDefense;
   assert.deepEqual(boss.resist,{fire:30,cold:30,lightning:30,chaos:0});
   assert.equal(boss.base.lightning,30);assert.equal(boss.playerHit.lightning,0.7);
   assert.equal(boss.base.physicalReduction,undefined)
  }
  const reduced=await spark('<CustomModifierBlock enabled="true" title="Test">Nearby Enemies have -10% to all Resistances\nDamage Penetrates 12% Lightning Resistance</CustomModifierBlock>');
  const target=reduced.before.boss.enemyDefense;
  assert.equal(target.base.lightning,30);assert.equal(target.resist.lightning,20);
  assert.equal(target.playerHit.lightning,0.92);assert.equal(reduced.before.boss.dps,115.322);
  assert.equal(reduced.before.map.enemyDefense.resist.lightning,-10);
  assert.equal(reduced.before.map.enemyDefense.base.lightning,undefined);
  const config={Level:68,Armour:0,Evasion:556,PhysicalReduction:13,FireResist:123,ColdResist:0,LightningResist:47,ChaosResist:-34};
  const custom=await spark(Object.entries(config).map(([k,n])=>'<Input name="enemy'+k+'" number="'+n+'"/>').join(''));
  for(const scene of [custom.before.map,custom.before.boss]){
   assert.equal(scene.enemyDefense.level,68);
   assert.deepEqual(scene.enemyDefense.base,{armour:0,evasion:556,physicalReduction:13,fire:123,cold:0,lightning:47,chaos:-34});
   assert.equal(scene.enemyDefense.resist.fire,90);assert.equal(scene.enemyDefense.playerHit.lightning,0.53)
  }
  const knight='<PathOfBuilding2><Build level="82" targetVersion="0_1" mainSocketGroup="1"/>'+
   '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"/></Tree>'+
   '<Items activeItemSet="1"><Item id="1">Rarity: RARE\nSynthetic\nWrapped Quarterstaff\nItem Level: 80\nImplicits: 0\nAdds 10 to 14 Physical Damage\nAdds 5 to 15 Lightning Damage</Item>'+
   '<ItemSet id="1" weaponSet="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items>'+
   '<Skills><Skill enabled="true" source="Tree:52006" mainActiveSkill="2">'+
   '<Gem nameSpec="Summon Squire" gemId="Metadata/Items/Gems/SkillGemAscendancySquireCompanion" variantId="SquireCompanion" level="18" quality="0" enabled="true"/>'+
   '<Gem nameSpec="Whirling Assault" gemId="Metadata/Items/Gems/SkillGemWhirlingAssault" variantId="WhirlingAssault" level="18" quality="0" enabled="true"/></Skill></Skills></PathOfBuilding2>';
  const linked=await pob.compare28({code:knight,group:1},dir);
  assert.equal(linked.before.map.squireGroup,true);assert.equal(linked.before.map.skillId,'WhirlingAssaultPlayer');
  assert.equal(linked.before.boss.enemyDefense.base.lightning,30);
  assert.doesNotMatch(JSON.stringify(engine.summary(linked).敌人防御),/playerHit/);
  const independent=knight.replace(/ source="Tree:52006".*?SquireCompanion" level="18" quality="0" enabled="true"\/>/,' mainActiveSkill="1">');
  const hit=(await pob.compare28({code:independent,group:1},dir)).before.boss.enemyDefense.playerHit;
  assert.ok(hit.physical>0&&hit.physical<1);assert.equal(hit.lightning,0.7)
 })
});

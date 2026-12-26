'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const p=require('../pob.cjs'),w=require('../wegame-pob.cjs');
const steps=require('../pob-steps.cjs'),tiers=require('../pob-tiers.cjs');
const gear=require('../pob-gear.cjs');

test('旧适配器或中间步骤缺少等级校验时引导离线刷新',()=>{
 const scene=()=>({levelRequirements:{character:75}});
 const side=()=>({map:scene(),boss:scene()});
 const result={before:side(),checkpoints:[side()],after:side()};
 steps.validateLevels(result,75);
 assert.throws(()=>steps.validateLevels(result,74),/刷新适配器/);
 assert.throws(()=>steps.validateLevels({before:{map:{},boss:{}}},75),/安装构筑计算组件/);
 delete result.checkpoints[0].boss.levelRequirements;
 assert.throws(()=>steps.validateLevels(result,75),/刷新适配器/);
});

test('等级缺口按较高门槛提示，共用的角色等级不叠加，未识别字段不补值',()=>{
 assert.deepEqual(steps.deficits({levelRequirements:{character:75,gem:78,item:83}}),
  ['等级还缺 8（宝石需 78 级，装备需 83 级）']);
 assert.deepEqual(steps.deficits({levelRequirements:{character:78,gem:78,item:54}}),[]);
 assert.deepEqual(steps.deficits({levelRequirements:{character:75}}),[]);
 assert.deepEqual(steps.deficits({levelRequirements:{gem:78}}),[]);
});

const installed=process.platform==='win32'&&w.ready()&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
function listing(req){
 return {slot:'Belt',base:'生皮腰带',name:'试验 样例',mods:['+35 智慧'],req,fingerprint:'a'.repeat(64),
  material:{counts:[0,0,0,0,1,0,0,0],ilvl:86,rarity:2,quality:0,corrupted:false}}
}
test('市集试穿保留明确需求，未提供需求等级时绝不套用物品等级',()=>{
 assert.equal(gear.fromOffer(listing('物品等级 86')).levelReq,undefined);
 const entry=gear.fromOffer(listing('等级 80 · 敏捷 35'));
 assert.equal(entry.levelReq,80);
 assert.throws(()=>gear.validate([{...entry,levelReq:101}]),/需求等级/);
 const xml='<Item id="1">\nRarity: RARE\nTrial\nRawhide Belt\nItem Level: 86\nImplicits: 0\n+35 to Intelligence\n</Item><Slot name="Belt" itemId="1"/>';
 assert.throws(()=>gear.extract(xml,gear.validate([entry])),/无法完整转换/);
});
async function build(itemLevelReq){
 const slots=[['Belt','生皮腰带'],['Ring','珠玉戒指'],['Ring2','珠玉戒指'],['Gloves','刺绣手套']];
 // Synthetic attribute supply isolates the level gate. The item's ilvl
 // deliberately exceeds the character level even when the base is usable.
 const gear=slots.map(([inventoryId,baseType])=>({inventoryId,baseType,typeLine:baseType,name:'试验 样例',frameType:2,ilvl:86,explicitMods:[{description:'+35 智慧'}]}));
 if(itemLevelReq)gear[0].requirements=[{name:'等级',values:[[String(itemLevelReq),0]]}];
 const gem={baseType:'火球',typeLine:'火球',properties:[{name:'等级',values:[['17',0]]}]};
 const {code}=await w.convert(w.bundle({level:75,class_name:'Sorceress'},gear,[gem],{hashes:[]},'[]'));
 return code
}
test('真实 WeGame 转换器和 PoB2 · 升火球技能仍缺等级，一并复核标准首领默认抗性',{skip:!installed,timeout:60000},async()=>{
 const code=await build();
 const result=await p.compare({code,group:1,weaponSet:1,upgrade:true,life:10});
 assert.deepEqual(result.beforeGaps,[]);
 assert.deepEqual(result.gaps,['等级还缺 3（宝石需 78 级）']);
 for(const scene of ['map','boss']){
  const before=result.before[scene],after=result.after[scene];
  assert.equal(before.skillId,'FireballPlayer');
  assert.ok(after.sheet.Int>=after.requirements.Int);
  assert.deepEqual(before.levelRequirements,{character:75,gem:72,item:54});
  assert.deepEqual(after.levelRequirements,{character:75,gem:78,item:54});
  assert.ok(after.dps>before.dps);
 }
 for(const state of [result.before,result.after]){
  assert.ok(Math.abs(state.boss.dps/state.map.dps-0.7)<1e-6);
 }
 assert.deepEqual(result.steps.map(s=>s.kind),['upgrade','mods']);
 for(const step of result.steps)assert.deepEqual(step.gaps,result.gaps);
 const row=tiers.summary(result,result,null,0);
 assert.deepEqual(row.levelRequirements,result.after.map.levelRequirements);
 assert.deepEqual(row.gaps,result.gaps);
});
test('真实转换器和 PoB2 · 只查基准也核对当前装备需求，不取物品等级',{skip:!installed,timeout:60000},async()=>{
 const code=await build(80);
 const result=await p.compare({code,group:1,weaponSet:1,checkRewards:true,rewards:{tribal:1,lightning:1,cold:1,fire:1}});
 assert.deepEqual(result.before.map.levelRequirements,{character:75,gem:72,item:80});
 assert.deepEqual(result.gaps,['等级还缺 5（装备需 80 级）']);
 assert.deepEqual(result.beforeGaps,result.gaps);
 const next=await p.compare({code,group:1,weaponSet:1},undefined,null,null,{items:[gear.fromOffer(listing('等级 74'))],paid:{chaos:1}});
 assert.deepEqual(next.beforeGaps,result.gaps);
 assert.deepEqual(next.after.map.levelRequirements,{character:75,gem:72,item:74});
 assert.deepEqual(next.gaps,[]);
});

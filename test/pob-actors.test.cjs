'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {attributeAudit,protect}=require('../pob-actors.cjs');
const {deficits}=require('../pob-steps.cjs');
const engine=require('../pob28.cjs'),pob=require('../pob.cjs');
const attr=(Str,Dex,Int)=>({Str,Dex,Int});
const base={Str:20,Dex:75,Int:75};
const squire='SquireCompanionPlayer',whirl='WhirlingAssaultPlayer',bell='TempestBellPlayer';
function fixture(){
 const skill={name:'召唤侍从',level:18,linked:['旋风击','风雷钟'].map(name=>({name,level:18,req:'敏捷 75 · 智慧 75',support:false}))};
 const profile={role:'骑士',level:82,talents:{allocated:[15395,52006]},skills:[skill],gear:[]};
 const read={groups:[{enabled:true,index:1,gems:[squire,whirl,bell].map(skillId=>({skillId,enabled:true,level:18}))}]};
 const linked=[whirl,bell].map((id,i)=>({group:1,index:i+2,id,level:18,needs:attr(0,75,75)}));
 const row={weaponSet:1,sheet:attr(100,93,46),requirements:base,
  owners:{sources:{},supports:attr(15,25,40),pair:{linked,owner:attr(20,55,40),sources:{Int:{kind:'supports'}}}}};
 const stage=()=>({map:structuredClone(row),boss:structuredClone(row)});
 return {profile,read,result:{before:stage(),after:stage(),checkpoints:[stage()]}}
}
test('侍从属性仅按核实过的两颗攻击分开，保留辅助合计要求与完整的原值',()=>{
 const {result:r,profile,read}=fixture();
 const a=attributeAudit(r,read,profile);
 assert.equal(a.split,true);
 assert.deepEqual(a.companion.known,{Int:158,Dex:158});
 assert.deepEqual(a.before.raw,base);
 assert.equal(a.before.owner.Int,40);assert.equal(a.before.supports.Int,40);
 for(const s of [r.before,...r.checkpoints,r.after])for(const row of [s.map,s.boss]){
  assert.deepEqual(deficits(row),[]);
  row.sheet.Int=35;
  assert.deepEqual(deficits(row),['智慧还缺 5'])
 }
 assert.equal(profile.skills[0].linked.length,2)
});
test('名义同名但归属、激活、等级、分组或需求不一致时不移除原始要求',()=>{
 for(const change of [
  o=>o.profile.talents.stale=true,o=>o.profile.skills[0].enabled=false,
  o=>o.profile.skills[0].linked[0].req='敏捷 85 · 智慧 75',
  o=>o.profile.skills[0].linked[0].level=19,o=>o.read.groups[0].gems[1].enabled=false,
  o=>o.read.groups.push(o.read.groups[0]),o=>o.read.groups[0].index=2,
  o=>o.profile=null,o=>o.result.checkpoints[0].boss.owners.pair.owner.Int=39,
  o=>o.result.after.map.owners.pair.linked[1].group=19,o=>o.result.after.map.owners.pair.linked.length=1
 ]){
  const o=fixture();change(o);
  assert.ok(!attributeAudit(o.result,o.read,o.profile)?.split);
  assert.deepEqual(o.result.before.map.requirements,base)
 }
});
test('旧版回读侍从组头或新版标记时拦截本体伤害，不拦截独立使用的旋风击',()=>{
 for(const item of ['skillId="SquireCompanionPlayer"','nameSpec="Summon Squire"','variantId="SquireCompanion"','gemId="Metadata/Items/Gems/SkillGemAscendancySquireCompanion"','标记']){
  const row={skillId:whirl,squireGroup:item==='标记',dps:200,manaRate:20,manaCost:10};
  protect(row,'<Skill><Gem '+item+'/></Skill>');
  assert.equal(row.unsupported,true);assert.equal(row.dps,null);assert.equal(row.manaCost,null)
 }
 const row={skillId:whirl,dps:210};
 const other='<Skill><Gem nameSpec="Summon Squire"/></Skill>';
 protect(row,'<Skill><Gem skillId="WhirlingAssaultPlayer"/></Skill>',other);
 assert.equal(row.dps,210);
 protect(row,'<Skill><Gem nameSpec="Fireball"/></Skill>',other);
 assert.equal(row.dps,null)
});
test('0.28 引擎重算两种需求并保护嵌入技能。原始导出码未与角色关联时只读原值',{
 skip:process.platform!=='win32'||!engine.available().versions[1].installed,timeout:85000
},async()=>{
 const gem=(name,path,variant)=>'<Gem nameSpec="'+name+'" gemId="Metadata/Items/'+path+'" variantId="'+variant+'" level="18" quality="0" enabled="true"/>';
 const code='<PathOfBuilding2><Build level="82" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"><Overrides></Overrides></Spec></Tree>'+
  '<Items activeItemSet="1" weaponSet="1"><Item id="2">Rarity: RARE\nSynthetic\nQuarterstaff\nItem Level: 70\nImplicits: 0\nAdds 40 to 60 Physical Damage</Item>'+
  '<ItemSet id="1"><Slot name="Weapon 1" itemId="2"/></ItemSet></Items>'+
  '<Skills><Skill enabled="true" source="Tree:52006" mainActiveSkill="2">'+
  gem('Summon Squire','Gems/SkillGemAscendancySquireCompanion','SquireCompanion')+
  gem('Whirling Assault','Gems/SkillGemWhirlingAssault','WhirlingAssault')+
  gem('Tempest Bell','Gem/SkillGemTempestBell','TempestBell')+'</Skill></Skills></PathOfBuilding2>';
 const raw=await pob.compare28({code,group:1});
 const row=raw.before.map;
 assert.ok(row.squireGroup);
 assert.equal(row.dps,null);
 assert.equal(raw.audit28.attributes.split,false);
 assert.equal(raw.audit28.attributes.before.gems.Int,75);
 const {profile}=fixture();
 const ready=await pob.compare28({code,group:1,life:100},undefined,profile);
 const a=ready.audit28.attributes;
 assert.equal(ready.before.map.skillId,whirl);
 assert.equal(ready.before.map.dps,null);assert.equal(ready.after.boss.dps,null);
 assert.equal(ready.delta.map.dpsPct,null);
 assert.equal(a.split,true);
 assert.deepEqual(a.before.raw,row.requirements);
 assert.ok(a.before.owner.Int<a.before.raw.Int);
 assert.equal(a.before.supports.Int,0);
 assert.equal(a.before.gems.Int,0);
 assert.deepEqual(engine.summary(ready).本体属性,a)
});

test('0.28 旧胸甲的智慧要求盖住彗星时仍能读取本体宝石下限', {
 skip:process.platform!=='win32'||!engine.available().versions[1].installed,timeout:85000
},async()=>{
 const gem=(name,id,level)=>'<Gem nameSpec="'+name+'" gemId="Metadata/Items/Gems/SkillGem'+id+'" variantId="'+id+'" level="'+level+'" quality="0" enabled="true"/>';
 const code=pob.example.replace(/<Gem[^>]+>/,gem('Cast on Critical','CastOnCriticalStrike',14)+gem('Comet','Comet',16)).replace('<Skills>',
  '<Items activeItemSet="1"><Item id="2">Rarity: RARE\nSynthetic\nEnlightened Robe\nItem Level: 78\nImplicits: 0\n+25 to maximum Life</Item>'+
  '<ItemSet id="1"><Slot name="Body Armour" itemId="2"/></ItemSet></Items><Skills>');
 const result=await pob.compare28({code,group:1});
 const a=result.audit28.attributes.before;
 assert.equal(a.owner.Int,121);
 assert.equal(a.sources.Int.slot,'Body Armour');
 assert.equal(a.supports.Int,0);
 assert.equal(a.gems.Int,116);
 assert.equal(result.before.map.dps,null)
});

test('页面同时呈现原始要求、本体来源、宝石合计和分算限制',()=>{
 const {result:r,profile,read}=fixture();
 for(const stage of [r.before,...r.checkpoints,r.after])for(const row of [stage.map,stage.boss]){
  row.owners.pair.gems=attr(15,55,40)
 }
 const a=attributeAudit(r,read,profile);
 const code=require('node:fs').readFileSync(require.resolve('../pob-ui.js'),'utf8');
 const render=require('node:vm').runInNewContext(code+'\nattributeText',{});
 const text=render(a,r.before.map,r.after.map).join('\n');
 assert.match(text,/原始合并门槛 20 \/ 75 \/ 75/);
 assert.match(text,/本体宝石需求 15 \/ 55 \/ 40/);
 assert.match(text,/智慧 46 \/ 40 · 辅助宝石合计（余 6）/);
 assert.ok(text.includes(a.scope))
});

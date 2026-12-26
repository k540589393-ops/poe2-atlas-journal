'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const engine=require('../pob28.cjs');
const script=fs.readFileSync(require.resolve('../pob-ui.js'),'utf8');
const render=require('node:vm').runInNewContext(script+'\nplayerHitText',{});
const main={accuracy:570,accuracyHitChance:84,hitChance:67.2,enemyBlockChance:20,preEffectiveCritChance:10,critChance:8.4,critMultiplier:2};
const off={accuracy:970,accuracyHitChance:97,hitChance:77.6,enemyBlockChance:20,preEffectiveCritChance:8,critChance:7.76,critMultiplier:2};
const spell={hitChance:80,enemyBlockChance:20,preEffectiveCritChance:9,critChance:9,critMultiplier:2};
const audit=()=>({disabled:[],inputGroup:1,engineGroup:1,verifiedGrants:null});
function example(stats,extra={},after=stats){
 const row=(enemy,data)=>({skillId:'TestPlayer',enemy,showAverage:false,dps:100,unsupported:false,playerHitStats:data,...extra});
 const phase=data=>({map:row('None',data),boss:row('Boss',data)});
 return engine.annotate({before:phase(stats),after:phase(after),limits:''},audit())
}
test('本体按实际攻击手分列，暴击确认与格挡分开，幸运后的暴击率不按命中率重算',()=>{
 const lucky={...main,critChance:16.0944},r=example({kind:'attack',main,off},{},{kind:'attack',main:lucky,off});
 const proof=engine.summary(r),data=proof.本体命中与暴击;
 assert.deepEqual(data.before.map,{kind:'attack',main,off});
 assert.equal(data.after.boss.main.critChance,16.0944);
 assert.equal(data.after.boss,r.after.boss.playerHitStats);
 assert.match(proof.本体命中口径,/已计入伤害/);
 const text=render(data,String).join('\n');
 assert.match(text,/改前 · 主手.*命中值 570.*格挡前命中 84%.*格挡后命中 67.2%.*初判暴击 10%.*有效暴击 8.4%/);
 assert.match(text,/改后 · 主手.*有效暴击 16.0944%/);
 assert.match(text,/副手.*命中值 970.*有效暴击 7.76%/);
 assert.match(text,/普通怪与标准首领/);
 assert.equal(r.after.map.dps,100)
});
test('法术不显示攻击准确值，暴击有效率与初判相同时只显示一次。零暴击无倍率',()=>{
 const r=example({kind:'spell',spell:{...spell,accuracy:777,accuracyHitChance:100,source:'not exported'}});
 assert.deepEqual(r.before.boss.playerHitStats,{kind:'spell',spell});
 assert.doesNotMatch(JSON.stringify(r),/not exported|777|accuracyHitChance/);
 const ui=render(r.audit28.hits,String).join('\n');
 assert.match(ui,/法术.*格挡后命中 80%.*有效暴击 9%/);
 assert.doesNotMatch(ui,/初判暴击|命中值|格挡前命中/);
 const never=example({kind:'spell',spell:{...spell,critChance:0,critMultiplier:0,preEffectiveCritChance:0}});
 assert.equal(never.before.map.playerHitStats.spell.critChance,0);
 assert.equal(never.after.boss.playerHitStats.spell.critMultiplier,undefined)
});
test('无归属、侍从、触发、混用攻击法术、无支撑数值或格挡不一致时不输出命中证据',()=>{
 for(const flags of [{skillId:null},{unsupported:true},{showAverage:null},{unit:{}},{triggered:true},{triggerUnverified:true},{squireGroup:true},
  {skillId:'SquireCompanionPlayer'},{skillId:'MetaCastOnCriticalStrikePlayer'},{dps:null},{enemy:'Unknown'}]){
  const r=example({kind:'attack',main},flags);
  assert.equal(r.audit28.hits,undefined);assert.equal(r.after.boss.playerHitStats,undefined);
  assert.equal(engine.summary(r).本体命中与暴击,undefined)
 }
 for(const stats of [{kind:'spell',main,spell},{kind:'attack',main,spell},{kind:'unknown',off},
  {kind:'attack',main,off:{...off,accuracyHitChance:'97'}},{kind:'spell',spell:{...spell,hitChance:90}},
  {kind:'attack',main:{...main,enemyBlockChance:undefined}},{kind:'attack',main:{...main,hitChance:Infinity}}]){
  assert.equal(example(stats).audit28.hits,undefined)
 }
 assert.equal(render(undefined,String).length,0)
});

// Optional direct MCP run on the pinned isolated snapshot. No converter
// or account needed. Only the first attack equips a synthetic test ring.
if(process.env.ATLAS_TEST_POB28)test('0.28 离线对照命中戒、双持、法术格挡、幸运、触发和侍从',{timeout:90000},()=>{
 const {spawnSync}=require('node:child_process'),pob=require('../pob.cjs');
 const snapshot=require('../tools/pob28-snapshot.cjs'),{driver28}=require('../pob28-driver.cjs');
 snapshot.stage(process.env.ATLAS_TEST_POB28,dir=>{
  const code=driver28(snapshot.ready(),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua')));
  fs.writeFileSync(path.join(dir,'src/mcp_entry.lua'),code);
  const item=(id,base)=>'<Item id="'+id+'">Rarity: RARE\nTest\n'+base+'\nItem Level: 80\nImplicits: 0\nAdds 10 to 14 Physical Damage'+
   (id===2?'\n+400 to Accuracy Rating\n+3% to Critical Hit Chance':'')+'</Item>';
  const gem=(name,id=name.replaceAll(' ',''),level=18)=>'<Gem nameSpec="'+name+'" gemId="Metadata/Items/Gems/SkillGem'+id+'" variantId="'+id+'" level="'+level+'" quality="0" enabled="true"/>';
  const make=(name,base,opts={})=>{
   const gear=base?'<Items activeItemSet="1">'+item(1,base)+(opts.dual?item(2,'Smithing Hammer'):'')+
    '<ItemSet id="1" weaponSet="1"><Slot name="Weapon 1" itemId="1"/>'+(opts.dual?'<Slot name="Weapon 2" itemId="2"/>':'')+'</ItemSet></Items>':'';
   const skill=opts.dual?gem(name).replace('/>','><StatSetIndex grantedEffect="RollingSlamPlayer" index="2"/></Gem>'):gem(name);
   const setup='<Config activeConfigSet="1"><ConfigSet id="1"><Input name="enemyBlockChance" number="20"/>'+
    (opts.lucky?'<CustomModifierBlock enabled="true" title="Test">Your Critical Hit Chance is Lucky</CustomModifierBlock>':'')+'</ConfigSet></Config>';
   return pob.example.replace(/<Skills>.*<\/Skills>/,gear+'<Skills><Skill enabled="true" mainActiveSkill="1">'+skill+'</Skill></Skills>'+setup)
  };
  const whirl=make('Whirling Assault','Wrapped Quarterstaff');
  const linked=whirl.replace('<Items','<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"/></Tree><Items')
   .replace('mainActiveSkill="1">','mainActiveSkill="2" source="Tree:52006"><Gem nameSpec="Summon Squire" gemId="Metadata/Items/Gems/SkillGemAscendancySquireCompanion" variantId="SquireCompanion" level="18" quality="0" enabled="true"/>');
  const cast=pob.example.replace(/<Gem[^>]+>/,gem('Cast on Critical','CastOnCriticalStrike',14)+gem('Comet','Comet',16)).replace('mainActiveSkill="1"','mainActiveSkill="2"');
  const requests=[whirl,make('Rolling Slam','Wooden Club',{dual:true}),make('Spark'),make('Whirling Assault','Wrapped Quarterstaff',{lucky:true}),linked,cast]
   .map((xml,i)=>({...pob.prepare({code:xml},false,true).request,id:i+1}));
  requests[0].equipment=[{slot:'Ring 1',quality:0,count:1,raw:'Rarity: RARE\nTest\nGold Ring\nItem Level: 80\nImplicits: 0\n+400 to Accuracy Rating'}];
  const input=requests.map(x=>JSON.stringify(x)).join('\n')+'\n';
  const res=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,windowsHide:true,timeout:80000,
   input,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
  assert.equal(res.status,0,res.error?.message);
  const rows=res.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.deepEqual(rows.map(r=>r.id),requests.map(r=>r.id));
  for(const r of rows)assert.ok(r.ok,r.error);
  const [trial,dual,spark,lucky,squire,comet]=rows.map(r=>r.result);
  assert.equal(trial.equipped,1);
  for(const scene of ['map','boss']){
   assert.deepEqual(trial.before[scene].playerHitStats,{kind:'attack',main});
   assert.deepEqual(trial.after[scene].playerHitStats.main,{...main,accuracy:970,accuracyHitChance:97,hitChance:77.6,critChance:9.7});
   assert.deepEqual(dual.before[scene].playerHitStats,{kind:'attack',main:{...main,preEffectiveCritChance:5,critChance:4.2},off});
   assert.deepEqual(spark.before[scene].playerHitStats,{kind:'spell',spell});
   assert.equal(lucky.before[scene].playerHitStats.main.critChance,16.0944);
   assert.equal(squire.before[scene].skillId,'WhirlingAssaultPlayer');
   assert.equal(comet.before[scene].skillId,'CometPlayer');
   for(const r of [squire,comet]){
    const row=r.before[scene];
    assert.equal(row.unsupported,true);assert.equal(row.playerHitStats,undefined);
    assert.equal(row.dps,undefined);assert.equal(row.averageDamage,undefined);
    assert.equal(row.enemyDefense.playerHit,undefined)
   }
  }
  const context=audit();
  const result=engine.annotate(pob.report(rows[0],requests[0],{equipment:[{base:'Gold Ring'}]},null,null,context),context);
  const proof=require('../wegame-pob.cjs').evidence(result,{life:1002,es:0,mana:500});
  assert.equal(proof.模拟环境.本体命中与暴击.before.map.main.critChance,8.4);
  assert.equal(proof.模拟环境.本体命中与暴击.after.boss.main.critChance,9.7);
  assert.match(render(result.audit28.hits,String).join('\n'),/改后 · 主手.*命中值 970.*有效暴击 9.7%/);
  assert.doesNotMatch(JSON.stringify(proof),/PathOfBuilding2|SkillGemWhirlingAssault|Rarity: RARE/)
 })
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const engine=require('../pob28.cjs'),pob=require('../pob.cjs');
const render=require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../pob-ui.js'),'utf8')+'\nplayerDamageText',{});
const format=n=>String(Math.round(n*1000)/1000);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
const audit=()=>({disabled:[],inputGroup:1,engineGroup:1,verifiedGrants:null});
const amounts=(physical,lightning)=>({physical,lightning,cold:0,chaos:0,fire:0});
function specimen(modify=()=>{}){
 const row=enemy=>{
  const hit={accuracy:800,accuracyHitChance:100,enemyBlockChance:20,hitChance:80,critChance:25,critMultiplier:2};
  const main={averageHit:100,averageDamage:80,normal:amounts(30,40),critical:amounts(110,80),
   conversion:{physical:{...amounts(0,0.8),base:250,remaining:0.2}}};
  const r={enemy,skillId:'TestPlayer',unsupported:false,showAverage:true,averageDamage:80,
   playerHitStats:{kind:'attack',main:hit},playerHitDamage:{kind:'attack',averageDamage:80,main}};
  modify(r,main,hit);return r
 };
 const stage=()=>({map:row('None'),boss:row('Boss')});
 return engine.annotate({before:stage(),after:stage(),limits:''},audit())
}
test('按结算后的普通与暴击分量分别加权，转出比例与最终占比分开',()=>{
 const r=specimen(),d=engine.summary(r).本体命中伤害;
 assert.deepEqual(d.before.map.main.byType,{physical:50,lightning:50});
 assert.deepEqual(d.before.map.main.conversions,[{from:'physical',to:'lightning',pct:80}]);
 assert.equal(d.before.map.main.averageHit,100);assert.equal(d.before.map.averageDamage,80);
 assert.equal(r.after.map.playerHitDamage,d.after.map);
 const text=render(d,format).join('\n');
 assert.match(text,/命中均伤 100.*物理 50（50%）.*闪电 50（50%）/);
 assert.match(text,/物理→闪电 80%/);
 assert.doesNotMatch(JSON.stringify(d),/"critical"|"base"|"normal"/)
});
test('任何一手的组成、命中、引擎总和或输出口径无法复核时隐藏，触发与侍从不得透出',()=>{
 for(const change of [
  (r,h)=>h.averageHit=120,(r,h)=>h.averageDamage=90,r=>r.playerHitDamage.averageDamage=70,r=>r.averageDamage=81,
  (r,h)=>h.normal.cold=undefined,(r,h)=>h.critical.chaos=NaN,(r,h)=>h.normal.lightning=-1,
  (r,h,x)=>x.critChance=undefined,(r,h,x)=>x.critChance=20,r=>r.playerHitDamage.kind='spell',
  r=>r.playerHitDamage.off=r.playerHitDamage.main,r=>r.playerHitDamage.dualMode='sum',
  r=>r.squireGroup=true,r=>r.unit={},r=>r.triggerUnverified=true,r=>r.triggered=true,
  r=>r.unsupported=true,r=>r.playerHitStats=null,r=>r.enemy='bad'
 ]){
  const r=specimen(change);
  assert.equal(r.audit28.damage,undefined);assert.equal(r.before.boss.playerHitDamage,undefined);
  assert.equal(engine.summary(r).本体命中伤害,undefined)
 }
 assert.equal(render(undefined,format).length,0)
});
test('转化表不守恒、原始底伤缺失、目标未造成伤害或非整百分比，只显示已核实的命中构成',()=>{
 for(const changes of [{base:0},{remaining:0.25},{remaining:0.199,lightning:0.801},{lightning:undefined},{lightning:0.5,chaos:0.3},{lightning:0.4,physical:0.4}]){
  const r=specimen((r,h)=>Object.assign(h.conversion.physical,changes));
  assert.deepEqual(r.before.map.playerHitDamage.main.byType,{physical:50,lightning:50});
  assert.equal(r.before.boss.playerHitDamage.main.conversions,undefined)
 }
});
test('双持按引擎口径合并已计命中率的单次均伤，不跨手分配暴击或拆 DPS',()=>{
 for(const [mode,expected] of [['sum',160],['mean',80],['unknown',80],['sum',80]]){
  const r=specimen((r,h,x)=>{
   r.playerHitDamage.off={...h,critical:amounts(30,90)};
   r.playerHitStats.off={...x,critChance:60};
   r.playerHitDamage.dualMode=mode;
   r.playerHitDamage.averageDamage=r.averageDamage=expected
  });
  if(mode==='unknown'||mode==='sum'&&expected===80)assert.equal(r.audit28.damage,undefined);
  else{
   assert.deepEqual(r.before.map.playerHitDamage.off.byType,{physical:30,lightning:70});
   assert.equal(r.before.boss.playerHitDamage.averageDamage,expected)
  }
 }
});

// Standalone artificial characters only. Real post-mitigation fields from
// the pinned engine, with the ordinary and boss runs of each skill.
if(process.env.ATLAS_TEST_POB28)test('0.28 真实引擎核对转伤、额外火伤、双持、法术、持续伤害、被动与归属',{timeout:110000},()=>{
 const {spawnSync}=require('node:child_process'),snapshot=require('../tools/pob28-snapshot.cjs');
 const {driver28}=require('../pob28-driver.cjs');
 snapshot.stage(process.env.ATLAS_TEST_POB28,dir=>{
  fs.writeFileSync(path.join(dir,'src/mcp_entry.lua'),driver28(snapshot.ready(),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua'))));
  const item=(id,base)=>'<Item id="'+id+'">Rarity: RARE\nTest\n'+base+'\nItem Level: 80\nImplicits: 0\nAdds 10 to 14 Physical Damage\n'+
   (id===2?'+400 to Accuracy Rating\n+3% to Critical Hit Chance':'')+'</Item>';
  const gem=(name,id=name.replaceAll(' ',''),level=18)=>'<Gem nameSpec="'+name+'" gemId="Metadata/Items/Gems/SkillGem'+id+'" variantId="'+id+'" level="'+level+'" quality="0" enabled="true"/>';
  const cfg=mod=>'<CustomModifierBlock enabled="true" title="Test">'+mod+'</CustomModifierBlock>';
  const block='<Input name="enemyBlockChance" number="20"/>';
  const build=(name,base,setup='',dual=false)=>{
   const gear=base?'<Items activeItemSet="1">'+item(1,base)+(dual?item(2,'Smithing Hammer'):'')+
    '<ItemSet id="1" weaponSet="1"><Slot name="Weapon 1" itemId="1"/>'+(dual?'<Slot name="Weapon 2" itemId="2"/>':'')+'</ItemSet></Items>':'';
   const skill=dual?gem(name).replace('/>','><StatSetIndex grantedEffect="RollingSlamPlayer" index="2"/></Gem>'):gem(name);
   return pob.example.replace(/<Skills>.*<\/Skills>/,gear+'<Skills><Skill enabled="true" mainActiveSkill="1">'+skill+
    '</Skill></Skills><Config activeConfigSet="1"><ConfigSet id="1">'+setup+'</ConfigSet></Config>')
  };
  const staff='Wrapped Quarterstaff';
  const linked=build('Whirling Assault',staff).replace('<Items','<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"/></Tree><Items')
   .replace('mainActiveSkill="1">','mainActiveSkill="2" source="Tree:52006"><Gem nameSpec="Summon Squire" gemId="Metadata/Items/Gems/SkillGemAscendancySquireCompanion" variantId="SquireCompanion" level="18" quality="0" enabled="true"/>');
  const cast=pob.example.replace(/<Gem[^>]+>/,gem('Cast on Critical','CastOnCriticalStrike',14)+gem('Comet','Comet',16)).replace('mainActiveSkill="1"','mainActiveSkill="2"');
  const requests=[build('Storm Wave',staff,block),build('Storm Wave',staff,cfg('50% of Lightning Damage converted to Cold Damage')),
   build('Whirling Assault',staff,cfg('Gain 25% of Physical Damage as Extra Fire Damage')),build('Spark',null,block),
   build('Rolling Slam','Wooden Club',block,true),build('Contagion'),build('Essence Drain'),build('Herald Of Ash'),linked,cast]
   .map((xml,i)=>({...pob.prepare({code:xml},false,true).request,id:i+1}));
  const input=requests.map(x=>JSON.stringify(x)).join('\n')+'\n';
  const res=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,windowsHide:true,timeout:100000,
   input,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
  assert.equal(res.status,0,res.error?.message);
  const replies=res.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.deepEqual(replies.map(r=>r.id),requests.map(r=>r.id));
  const [wave,chain,gain,spark,dual,dot,mixed,passive,squire,trigger]=replies.map((r,i)=>{
   assert.ok(r.ok,r.error);
   const context=audit();
   return engine.annotate(pob.report({...r,id:1},requests[i],{},null,null,context),context)
  });
  const normal=wave.before.map.playerHitDamage.main,boss=wave.before.boss.playerHitDamage.main;
  assert.deepEqual(normal.conversions,[{from:'physical',to:'lightning',pct:80}]);
  close(normal.byType.physical,3.6585);close(normal.byType.lightning,57.994);
  close(normal.averageHit,61.6525);close(normal.averageDamage,41.43048);
  close(boss.byType.physical,3.6585);close(boss.byType.lightning,40.5958);
  close(boss.averageHit,44.2543);close(boss.averageDamage,29.7388896);
  assert.deepEqual(chain.before.boss.playerHitDamage.main.conversions,[
   {from:'physical',to:'cold',pct:40},{from:'physical',to:'lightning',pct:40}
  ]);
  assert.ok(gain.after.map.playerHitDamage.main.byType.fire>0);
  assert.equal(gain.before.map.playerHitDamage.main.conversions,undefined);
  const spell=spark.before.boss.playerHitDamage.spell;
  close(spell.byType.lightning,69.0515);close(spell.averageDamage,55.2412);
  assert.notEqual(spell.averageDamage,spark.before.boss.dps);
  const hands=dual.before.map.playerHitDamage;
  assert.equal(hands.dualMode,'mean');close(hands.averageDamage,11.033046);
  close(hands.main.byType.physical,8.72675);close(hands.off.byType.fire,12.3924);
  assert.equal(hands.main.byType.fire,undefined);
  assert.ok(dot.before.map.dps>0);
  close(mixed.before.map.playerHitDamage.spell.byType.chaos,163.175);
  for(const r of [dot,passive,squire,trigger]){
   assert.equal(r.audit28.damage,undefined);assert.equal(r.after.boss.playerHitDamage,undefined)
  }
  const proof=require('../wegame-pob.cjs').evidence(wave,{life:1002,es:0,mana:500});
  assert.deepEqual(proof.模拟环境.本体命中伤害.before.boss.main,boss);
  assert.doesNotMatch(JSON.stringify(proof),/PathOfBuilding2|Rarity: RARE|SkillGemStormWave/)
 })
});

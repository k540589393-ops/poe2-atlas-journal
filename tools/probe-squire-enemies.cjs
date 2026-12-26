'use strict';
// Regression oracle only, for the pinned PoB2 model. No game or character
// access. Reuse the independent action probe, then use unchanged stock
// import_build/calc_stats commands on isolated armour and resistance controls.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {stage,snapshot}=require('./pob28-snapshot.cjs');
const bases=require('./probe-squire-bases.cjs');
const {whirlingData,bellData}=require('../bell-data.cjs');
const targets=require('../squire-targets.cjs');
const elements=['fire','cold','lightning','chaos'];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const mean=(values,m)=>values?(Math.round(values[0]*m)+Math.round(values[1]*m))/2:0;
function close(actual,want,label){
 assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<1e-6,label+' 实际 '+actual+'，期望 '+want)
}

// CalcOffence: calcDamage rounds the endpoints in each type. Default hits
// have no conversion, luck, penetration, block or increased damage taken.
// Armour uses the branch's physical mean AFTER applying the crit multiplier.
function expectation(panel,pct,enemy,critPct,critMultiplier){
 const m=pct/100,raw=mean(panel.physical,m);
 const other=elements.reduce((n,key)=>n+mean(panel[key],m)*(1-enemy[key]/100),0);
 const branch=mult=>{
  const d=raw*mult,a=enemy.armour;
  const reduction=d===0?0:Math.min(.75,a/(a+10*d));
  return d*(1-reduction)+mult*other
 };
 const normal=branch(1),critical=branch(critMultiplier);
 return {normal,critical,averageHit:normal+(critical-normal)*critPct/100}
}
function enemyTable(dir){
 // Read the two lookup tables only from the verified stage. Export just
 // the sample levels. The source hash also pins ConfigOptions and Data.
 const text=fs.readFileSync(path.join(dir,'src/Data/Misc.lua'),'utf8');
 function table(name){
  const match=text.match(new RegExp('^data[.]monster'+name+'Table\\s*=\\s*[{]([^}]+)[}]','m'));
  assert.ok(match,'未找到怪物等级表 '+name);
  const values=match[1].split(',').map(x=>x.trim()).filter(Boolean).map(Number);
  assert.ok(values.length===100&&values.every(x=>Number.isSafeInteger(x)&&x>0));
  return values
 }
 const armour=table('Armour'),evasion=table('Evasion');
 return (character,boss,config={})=>{
  const level=Math.min(config.enemyLevel??character,85),res=boss?30:0;
  const cap=config.enemyMaxResist?75:90;
  return {level,armour:config.enemyArmour??armour[level-1],evasion:config.enemyEvasion??evasion[level-1],
   fire:res,cold:res,lightning:clamp(config.enemyLightningResist??res,-200,cap),chaos:0}
 }
}
// Check the production code against the independently parsed upstream table
// and branch calculation. No production output feeds the expected values.
function presets(enemy){
 for(const level of [...Array.from({length:85},(_,i)=>i+1),92]){
  const expected=['map','boss'].map(id=>({id,...enemy(level,id==='boss')}));
  assert.deepEqual(targets.prepare({},level),expected,'角色等级 '+level+' 的两组预设');
  if(level<=85)assert.deepEqual(targets.prepare({targetLevel:level},92),expected,'指定对照等级 '+level)
 }
}
function verifyHit(panel,pct,target,model,options,label){
 const ranges={physical:panel.physical,untyped:[]};
 for(const key of elements)ranges[key]=panel[key]||[0,0];
 const actual=targets.expected(ranges,pct,target,options);
 assert.ok(actual,label);
 close(actual.normal,model.normal,label+' 非暴击均伤');
 close(actual.critical,model.critical,label+' 暴击均伤');
 close(actual.critEffective,options.crit*options.chance/100,label+' 有效暴击率');
 close(actual.onHit,model.averageHit,label+' 命中均伤');
 close(actual.perAttempt,model.averageHit*options.chance/100,label+' 出手均伤');
 return actual
}
// Same 160 Dexterity as the bases probe's calibrated level 80 control.
const physical=[144,191],mixed={physical,fire:[4,51],cold:[23,64],lightning:[10,262],chaos:[11,32]};
function build(level,boss,config,all,part=1,sure=false){
 const weapon=['Rarity: RARE','Synthetic','Lunar Quarterstaff','Quality: +0%','Item Level: 82','Implicits: 0',
  '+145 to Dexterity','+150 to Intelligence','Adds 100 to 100 Physical Damage',...(sure?["Hits can't be Evaded"]:[]),
  ...(all?elements.map(k=>'Adds '+mixed[k].join(' to ')+' '+k[0].toUpperCase()+k.slice(1)+' Damage'):[])].join('\n');
 const options=Object.entries(config).map(([key,x])=>'<Input name="'+key+'" '+typeof x+'="'+x+'"/>').join('');
 const gem=part===1?'<Gem nameSpec="Whirling Assault" gemId="Metadata/Items/Gems/SkillGemWhirlingAssault" variantId="WhirlingAssault" level="18" quality="0" enabled="true"/>':
  '<Gem nameSpec="Tempest Bell" gemId="Metadata/Items/Gem/SkillGemTempestBell" variantId="TempestBell" level="18" quality="0" enabled="true">'+
  '<StatSetIndex grantedEffect="TempestBellPlayer" index="'+part+'"/><StatSetCalcsIndex grantedEffect="TempestBellPlayer" index="'+part+'"/></Gem>';
 return '<PathOfBuilding2><Build level="'+level+'" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" nodes=""><Overrides></Overrides></Spec></Tree>'+
  '<Items activeItemSet="1" weaponSet="1"><Item id="1">'+weapon+'</Item>'+
  '<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items><Skills><Skill enabled="true" mainActiveSkill="1">'+
  gem+
  '</Skill></Skills><Config activeConfigSet="1"><ConfigSet id="1"><Input name="enemyIsBoss" string="'+(boss?'Boss':'None')+'"/>'+
  options+'</ConfigSet></Config></PathOfBuilding2>'
}
const samples=[
 [80,false,{},true],[80,true,{},true],[79,false,{},true],[85,false,{},true],[92,false,{},true],[92,true,{},true],
 [80,false,{enemyArmour:0},false],[80,true,{enemyArmour:10000},false],[80,false,{enemyArmour:99999},false],
 [80,false,{enemyLightningResist:90},true],[80,false,{enemyLightningResist:90,enemyMaxResist:true},true]
];
const distances=[1,2,3].flatMap(part=>[
 [80,false,{enemyDistance:20},true,part,false],[80,false,{enemyDistance:55},true,part,false],
 [80,false,{enemyDistance:90},true,part,false],[80,false,{enemyDistance:90},true,part,true],
 [80,false,{enemyDistance:90,enemyEvasion:100000},true,part,false]
]);
function controls(dir,accuracy){
 const enemy=enemyTable(dir),cmds=[...samples,...distances].flatMap(args=>[{cmd:'import_build',xml:build(...args)},{cmd:'calc_stats'}]);
 presets(enemy);
 const input=cmds.map((cmd,i)=>JSON.stringify({...cmd,id:i+1})).join('\n')+'\n';
 const child=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,input,windowsHide:true,
  timeout:90000,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
 if(child.error||child.status!==0)throw Error('独立敌方对照未完成。');
 const replies=child.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
 assert.equal(replies.length,cmds.length);
 assert.ok(replies.every((r,i)=>r.ok===true&&r.id===i+1),'部分对照未能导入或回读。');
 const rows=samples.map(([level,boss,config,all],i)=>{
  const o=replies[2*i+1].result.offense,foe=enemy(level,boss,config);
  const damage=all?mixed:{physical},pct=whirlingData(18).attackPct;
  const model=expectation(damage,pct,foe,10,2);
  assert.equal(o.CritChance,10);assert.equal(o.CritMultiplier,2);
  // In this fixture Whirling Assault reports average per use in CombinedDPS.
  // With guaranteed accuracy this equals the normal/crit mixed average hit.
  close(o.CombinedDPS,model.averageHit,'敌方控制 '+i);
  close(o.TotalDPS,o.Speed*model.averageHit,'动作速度控制 '+i);
  const {level:targetLevel,evasion,...custom}=foe;
  const selected=targets.prepare({enemy:custom},level).find(x=>x.id==='custom');
  const value=verifyHit(damage,pct,selected,model,{chance:100,crit:10,multiplier:2},'敌方控制 '+i);
  return {character:level,boss,config,mixed:all,enemy:foe,observed:o.CombinedDPS,targetNormal:value.normal,...model}
 });
 const factors=[whirlingData(18).attackPct,bellData(18).impactPct,bellData(18).shockwavePct];
 const checks=distances.map(([level,boss,config,,part,sure],i)=>{
  const o=replies[2*(samples.length+i)+1].result.offense,foe=enemy(level,boss,config);
  // CalcOffence.lua uses tenths of a metre. Check the same effective
  // accuracy in all three attacks. This does not establish Bell's origin.
  const distance=config.enemyDistance/10;
  const adjusted=Math.floor(accuracy*(1-.9*clamp((distance-2)/7,0,1)));
  const chance=sure?100:clamp(Math.round(125*adjusted/(adjusted+.3*foe.evasion)),5,100);
  const label='距离对照 '+i;
  if(!sure)assert.equal(targets.accuracyChance(adjusted,foe.evasion),chance,label);
  const pct=factors[part-1],model=expectation(mixed,pct,foe,10*chance/100,2);
  const value=verifyHit(mixed,pct,foe,model,{chance,crit:10,multiplier:2},label);
  close(o.CritChance,value.critEffective,label+' 暴击确认');
  assert.equal(o.CritMultiplier,2);
  // CombinedDPS can include ignite. Compare only the engine's hit output.
  close(o.TotalDPS,value.perAttempt*o.Speed,label+' 引擎单段试算');
  return {action:['whirl','impact','wave'][part-1],distance,adjusted,evasion:foe.evasion,sure,chance,
   observedCrit:o.CritChance,observedTotal:o.TotalDPS,speed:o.Speed,...value}
 });
 return {defaults:{map:enemy(80,false),boss:enemy(80,true)},rows,checks}
}
function probe(source=require('../pob28.cjs').root){
 const base=bases.probe(source),{defaults,rows:controlsRead,checks}=stage(source,dir=>controls(dir,base.calibration.after.accuracy));
 assert.equal(base.engine,snapshot.version);assert.equal(base.commit,snapshot.commit);
 const rows=[],presets80=targets.prepare({},80);
 for(const row of base.rows)for(const [scene,enemy] of Object.entries(defaults)){
  const observed=row[scene],label=[row.tag,row.action,scene].join('/');
  for(const [stage,h] of Object.entries(base.calibration)){
   const hit=clamp(Math.round(125*h.accuracy/(h.accuracy+.3*enemy.evasion)),5,100);
   assert.equal(targets.accuracyChance(h.accuracy,enemy.evasion),hit);
   const adjusted=stage==='after';
   close(adjusted?observed.adjustedChance:observed.unadjustedChance,hit,label+' 命中率');
   const model=expectation(base.panel,row.basePct,enemy,h.crit*hit/100,h.critMultiplier);
   const value=verifyHit(base.panel,row.basePct,presets80.find(x=>x.id===scene),model,
    {chance:hit,crit:h.crit,multiplier:h.critMultiplier},label);
   close(value.critEffective,h.effectiveCrit,label+' 暴击确认');
   const actual=adjusted?observed.averageHit:observed.unadjustedAverageHit;
   close(actual,value.onHit,label+' 命中均伤');
   if(adjusted){
    close(observed.averageDamage,value.perAttempt,label+' 出手均伤');
    rows.push({tag:row.tag,action:row.action,scene,basePct:row.basePct,observed:actual,targetNormal:value.normal,...model})
   }
  }
 }
 assert.equal(rows.length,20);
 return {engine:snapshot.version,commit:snapshot.commit,status:'synthetic-only',defaults,rows,controls:controlsRead,accuracyChecks:checks,
  checked:{targetLevels:85,presets:170,normalHits:rows.length,customNormalHits:controlsRead.length,distanceChecks:checks.length},
  limits:['两种预设均来自 PoB2 0.28.0。未校准国服地图词缀、真实首领或侍从属性。',
   '对照仅含非负护甲、无穿透和无格挡的普通击中及暴击。没有实战击中频率或总秒伤。',
   '距离为引擎假设。未验证钟的实际判距原点、每次命中的随机判定是否独立或真实侍从命中率。']}
}
if(require.main===module){
 try{
  const args=process.argv.slice(2);
  if(args.length&&(args.length!==2||args[0]!=='--pob28'))throw Error('用法 node tools/probe-squire-enemies.cjs [--pob28 源码绝对路径]');
  console.log(JSON.stringify(probe(args[1]),null,2))
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={probe};

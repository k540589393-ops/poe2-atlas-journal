'use strict';
// Read-only regression controls for the pinned stock 0.28.0 player model.
// The target status, not a status of the bell, is deliberately configured.
// Synthetic generic gain/conversion lines are positive controls only.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {stage,snapshot}=require('./pob28-snapshot.cjs');
const {driver28}=require('../pob28-driver.cjs');
const {bellData}=require('../bell-data.cjs');

const statuses=['Ignited','Chilled','Frozen','Shocked','Electrocuted'];
const cases=[
 {name:'impact',part:2},{name:'impact20',part:2,quality:20},
 {name:'wave'},{name:'wave20',quality:20},{name:'wave21',quality:20,level:21},
 ...statuses.map(status=>({name:'enemy'+status,quality:20,status})),
 {name:'gain',mods:'Gain 30% of Physical Damage as Extra Fire Damage'},
 {name:'convert',mods:'30% of Physical Damage Converted to Fire Damage'},
 {name:'gainPhysInc',mods:'Gain 30% of Physical Damage as Extra Fire Damage\n100% increased Physical Damage'},
 {name:'gainFireInc',mods:'Gain 30% of Physical Damage as Extra Fire Damage\n100% increased Fire Damage'},
 {name:'recovery',mods:'100% increased Cooldown Recovery Rate\n100% increased Attack Speed'}
];
const weapon=['Rarity: RARE','Synthetic','Lunar Quarterstaff','Quality: +0%','Item Level: 82','Implicits: 0',
 '+145 to Dexterity','+150 to Intelligence','Adds 100 to 100 Physical Damage','25% increased Attack Speed'].join('\n');
function request({status,part=3,quality=0,level=18,mods=''},i){
 const condition=status?'<Input name="conditionEnemy'+status+'" boolean="true"/>':'';
 const xml='<PathOfBuilding2><Build level="80" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" nodes=""><Overrides></Overrides></Spec></Tree>'+
  '<Items activeItemSet="1" weaponSet="1"><Item id="1">'+weapon+'</Item>'+
  '<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items><Skills><Skill enabled="true" mainActiveSkill="1">'+
  '<Gem nameSpec="Tempest Bell" gemId="Metadata/Items/Gem/SkillGemTempestBell" variantId="TempestBell" level="'+level+
  '" quality="'+quality+'" enabled="true"><StatSetIndex grantedEffect="TempestBellPlayer" index="'+part+'"/>'+
  '<StatSetCalcsIndex grantedEffect="TempestBellPlayer" index="'+part+'"/></Gem></Skill></Skills>'+
  '<Config activeConfigSet="1"><ConfigSet id="1">'+condition+'</ConfigSet></Config></PathOfBuilding2>';
 return {id:i+1,cmd:'atlas_compare',xml,level:80,baseline:[],probe:[],group:1,upgrade:false,mods}
}
// Observe only after the stock calculation. SummedMinBase is the unrounded
// endpoint AFTER conversion/gain but BEFORE global damage modifiers.
const observe=`
local env=build.calcsTab.mainEnv
local h,a=output.MainHand,skill.activeEffect
local set,e=a.statSet.statSet,a.grantedEffect
local conditions,constants,mapped,bases,damage={},{},{},{},{}
for _,key in ipairs({"Ignited","Chilled","Frozen","Shocked","Electrocuted"}) do
 conditions[key]=env.enemy.modDB:Flag(nil,"Condition:"..key) and true or false
end
for _,stat in ipairs(set.constantStats or {}) do constants[stat[1]]=stat[2] end
for _,key in ipairs({"tempest_bell_damage_+%_final_per_time_hit","tempest_bell_physical_damage_%_as_elemental_per_ailment","bell_shockwave_cooldown_ms"}) do
 mapped[key]=e.statMap[key]~=nil
end
for _,kind in ipairs({"Physical","Fire","Cold","Lightning","Chaos"}) do
 bases[kind]={h[kind.."SummedMinBase"],h[kind.."SummedMaxBase"]}
 damage[kind]=h[kind.."HitAverage"]
end
local threshold
for j,key in ipairs(set.stats) do
 if key=="spawned_object_ailment_threshold" then threshold=set.levels[a.level][j] end
end
result.control={player=skill.actor==env.player and output.Minion==nil,part=a.statSet.index,
 perQuality=e.qualityStats[1][2],qualityKey=e.qualityStats[1][1],qualityScope=e.qualityStats[1][3],
 extraQuality=e.altQualityStats[1][2],extraQualityKey=e.altQualityStats[1][1],extraQualityScope=e.altQualityStats[1][3],
 level=a.level,quality=a.quality,conditions=conditions,base=bases,damage=damage,
 mapped=mapped,threshold=threshold,limit=constants.bell_hit_limit,
 extra=constants["tempest_bell_physical_damage_%_as_elemental_per_ailment"],
 interval=constants.bell_shockwave_cooldown_ms,hitChance=h.HitChance,
 average=h.AverageHit,rate=h.CastRate,speed=h.Speed,cooldown=h.Cooldown,
 nominal=skill.skillData.cooldown,maxHitRate=skill.skillData.maxHitRatePerEnemy,hitOverride=skill.skillData.hitTimeOverride}
`;
function run(dir){
 const file=path.join(dir,'src/mcp_entry.lua');
 const source=driver28(fs.readFileSync(file,'utf8'),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua')));
 const mark='local data28=skill.skillData';
 assert.equal(source.split(mark).length,2);
 // stage() verifies hashes and deletes this temporary directory on return.
 fs.writeFileSync(file,source.replace(mark,()=>mark+'\n'+observe));
 const input=cases.map((c,i)=>JSON.stringify(request(c,i))).join('\n')+'\n';
 const child=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,input,windowsHide:true,
  timeout:90000,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
 if(child.error||child.status!==0)throw Error('钟的独立对照未完成。');
 const replies=child.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
 assert.equal(replies.length,cases.length);
 return replies.map((r,i)=>{
  assert.ok(r.ok&&r.id===i+1,'无法回读第 '+(i+1)+' 个合成角色。');
  return r.result
 })
}
function close(value,expected,label){
 assert.ok(Number.isFinite(value)&&Math.abs(value-expected)<1e-6,label+' 回读 '+value+'，期望 '+expected)
}
function verify(row,c,scene,after){
 const h=row.control,level=c.level??18,part=c.part??3,quality=c.quality??0,wave=part===3;
 const bell=bellData(level,quality),tag=scene+' '+c.name+' '+(after?'after':'before');
 const modifier=after&&c.mods?c.name:'',fast=modifier==='recovery';
 const fraction=bell.physicalAsExtraPerAilmentPct/100;
 const gain=modifier.startsWith('gain')||modifier==='convert';
 assert.equal(row.skillId,'TempestBellPlayer');
 assert.deepEqual([h.player,h.level,h.quality,h.part,h.hitChance],[true,level,quality,part,100],tag);
 assert.deepEqual(statuses.filter(s=>h.conditions[s]),c.status?[c.status]:[],tag+' 敌人上的异常');
 assert.deepEqual([h.qualityKey,h.perQuality,h.qualityScope],['tempest_bell_damage_+%_final_per_time_hit',0.15,[2]]);
 assert.deepEqual([h.extraQualityKey,h.extraQuality,h.extraQualityScope],['bell_hit_limit',0.25,[0]]);
 assert.equal(Math.trunc(h.perQuality*quality),bell.morePerHitPct);
 assert.equal(h.limit,bell.hitLimit);
 assert.equal(h.limit+Math.trunc(h.extraQuality*quality),bellData(level,quality,true).hitLimit);
 assert.equal(h.extra,wave?bell.physicalAsExtraPerAilmentPct:undefined);
 assert.equal(h.interval,wave?bell.shockwaveCooldownMs:undefined);
 assert.equal(h.threshold,wave?(level===18?4016:6627):undefined);
 // Revisit the scope if a future upstream build starts mapping these.
 assert.deepEqual(h.mapped,{'tempest_bell_damage_+%_final_per_time_hit':false,
  'tempest_bell_physical_damage_%_as_elemental_per_ailment':false,bell_shockwave_cooldown_ms:false});
 assert.equal(h.maxHitRate,undefined);
 assert.equal(h.hitOverride,undefined);
 close(h.nominal*1000,bell.cooldownMs,tag+' 基础冷却');
 const rate=1.75*bell.attackSpeedMultiplier*(fast?2:1);
 const cd=Math.ceil(bell.cooldownMs/(fast?2:1)/33)*.033;
 close(h.rate,rate,tag+' 面板动作速度');
 close(h.cooldown,cd,tag+' 取整冷却');
 close(h.speed,Math.min(rate,1/cd),tag+' 冷却后速度');
 if(fast)assert.ok(h.speed>1000/h.interval,tag+' 额外触发间隔没有限制动作速度');
 const scaled=[144,191].map(x=>x*(wave?bell.shockwavePct:bell.impactPct)/100);
 for(const kind of ['Physical','Fire','Cold','Lightning','Chaos']){
  const mult=kind==='Physical'?(modifier==='convert'?1-fraction:1):kind==='Fire'&&gain?fraction:0;
  for(const i of [0,1])close(h.base[kind][i],scaled[i]*mult,tag+' '+kind+' 基础'+i);
  if(!mult)close(h.damage[kind],0,tag+' '+kind+' 击中');
 }
 // HitAverage on a type is the normal branch after resistances, distinct
 // from AverageHit (includes crit weighting). Round after global modifiers.
 if(gain){
  const fire=scaled.map(x=>Math.round(x*fraction*(modifier==='gainFireInc'?2:1)));
  close(h.damage.Fire,(fire[0]+fire[1])/2*(scene==='boss'?0.7:1),tag+' 额外火焰均伤')
 }
 assert.ok(Number.isFinite(h.average)&&h.average>0,tag+' 均伤');
 return h
}
function probe(source=require('../pob28.cjs').root){
 const results=stage(source,run),rows=[];
 for(const scene of ['map','boss']){
  const samples=Object.create(null);
  for(const [i,c] of cases.entries()){
   const before=verify(results[i].before[scene],c,scene,false);
   const h=verify(results[i].after[scene],c,scene,true);
   samples[c.name]=h;
   if(!c.mods)close(h.average,before.average,c.name+' 空对照');
   else close(before.average,samples.wave.average,c.name+' 词缀应用前');
   if(c.status)close(h.average,samples.wave20.average*(c.status==='Shocked'?1.2:1),c.name+' 敌方异常');
   rows.push({scene,name:c.name,level:h.level,quality:h.quality,part:h.part,threshold:h.threshold,
    physical:h.base.Physical,fire:h.base.Fire,averageHit:h.average,cooldown:h.cooldown,speed:h.speed})
  }
  const {impact,impact20,wave,wave20,gain,convert,gainPhysInc,gainFireInc,recovery}=samples;
  close(impact20.average,impact.average,'落地品质对照');
  close(wave20.average,wave.average,'震波品质对照');
  close(recovery.average,wave.average,'攻速与冷却不改变单次均伤');
  close(gain.damage.Physical,wave.damage.Physical,'额外火保留物理');
  close(gainFireInc.damage.Physical,wave.damage.Physical,'火焰提高不影响物理');
  assert.ok(convert.damage.Physical<wave.damage.Physical&&gainPhysInc.damage.Physical>wave.damage.Physical);
  assert.ok(gainFireInc.damage.Fire>gain.damage.Fire);
  close(gainPhysInc.damage.Fire,gain.damage.Fire,'全局物理提高不放大额外火焰')
 }
 return {engine:snapshot.version,commit:snapshot.commit,status:'synthetic-only',rows,
  limits:['纯物理武器和空树玩家，敌人异常条件不能代表钟上的异常。通用获得和转化词缀仅用作对照。',
   '本版 PoB2 的技能表列有震波额外元素、每次受击品质与触发间隔，但未映射到这些单次计算。',
   '未验证侍从继承、异常实际覆盖、首敲计数、冷却中损耗、最后一击或多口钟的时序。']}
}
if(require.main===module){
 try{
  const args=process.argv.slice(2);
  if(args.length&&(args.length!==2||args[0]!=='--pob28'))throw Error('用法 node tools/probe-bell-effects.cjs [--pob28 源码绝对路径]');
  console.log(JSON.stringify(probe(args[1]),null,2))
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={probe};

'use strict';
// One synthetic player per action. No account, gear paste, game files or
// imported character. The player's coefficients are controls for a future
// companion calculation, never proof that the companion inherits an affix.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {snapshot,stage}=require('./pob28-snapshot.cjs');
const {driver28}=require('../pob28-driver.cjs');
const {bellData,whirlingData}=require('../bell-data.cjs');

const staff=['Rarity: RARE','Synthetic','Lunar Quarterstaff','Quality: +20%','Item Level: 82','Implicits: 0',
 '180% increased Physical Damage','Adds 40 to 52 Physical Damage','Adds 10 to 262 Lightning Damage',
 '25% increased Attack Speed'].join('\n');
const gloves=['Rarity: UNIQUE',"Maligaro's Virtuosity",'Fine Bracers','Item Level: 78','Implicits: 0',
 '25% increased Critical Hit Chance','5% increased Attack Speed','+15 to Dexterity',
 'Your Critical Hit Chance cannot be Rerolled','Your Critical Damage Bonus is 250%'].join('\n');
const panel={physical:[282,480],lightning:[10,262],aps:1.75,crit:10};
const variants=[['base18',18,0],['staff3',18,3],['base21',21,0]];
const parts={whirl:1,impact:2,wave:3};
const cases=variants.flatMap(([tag,level,bonus])=>Object.keys(parts).map(action=>({tag,level,bonus,action,quality:0})));
cases.push({tag:'quality20',level:18,bonus:3,action:'wave',quality:20});
function makeRequest({level,bonus,action,quality},i){
 const bell=action!=='whirl',id=bell?'TempestBell':'WhirlingAssault',part=parts[action];
 // SkillsTab.lua clears the legacy statSetIndex attribute before reading
 // the per-effect children. For Bell, 1 is only the non-damaging controller.
 const gem='<Gem nameSpec="'+(bell?'Tempest Bell':'Whirling Assault')+'" gemId="Metadata/Items/'+
  (bell?'Gem/':'Gems/')+'SkillGem'+id+'" variantId="'+id+'" level="'+level+'" quality="'+quality+'" enabled="true">'+
  '<StatSetIndex grantedEffect="'+id+'Player" index="'+part+'"/>'+
  '<StatSetCalcsIndex grantedEffect="'+id+'Player" index="'+part+'"/></Gem>';
 const xml='<PathOfBuilding2><Build level="80" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" nodes=""><Overrides></Overrides></Spec></Tree>'+
  '<Items activeItemSet="1" weaponSet="1"><Item id="1">'+staff+(bonus?'\n+3 to Level of all Attack Skills':'')+
  '</Item><Item id="2">'+gloves+'</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/>'+
  '<Slot name="Gloves" itemId="2"/></ItemSet></Items><Skills><Skill enabled="true" mainActiveSkill="1">'+gem+
  '</Skill></Skills><Config activeConfigSet="1"><ConfigSet id="1"></ConfigSet></Config></PathOfBuilding2>';
 // Same panel in each run. Only the three attributes change within a run.
 return {id:i+1,cmd:'atlas_compare',xml,level:80,baseline:[],probe:[],group:1,upgrade:false,
  mods:'+70 to Strength\n+130 to Dexterity\n+125 to Intelligence'}
}

// Observe existing fields after the engine finishes the scene. Keep nominal
// attack rate separate from the cooldown-limited rate and from actual hits.
const observe=[
 'local actor=build.calcsTab.mainEnv.player',
 'local w,h,a=actor.weaponData1,output.MainHand,skill.activeEffect',
 'result.control={player=skill.actor==actor and output.Minion==nil,level=a.level,quality=a.quality,part=a.statSet.index,',
 ' multiplier=a.grantedEffectLevel.baseMultiplier or skill.skillData.baseMultiplier,',
 ' panel={physical={w.PhysicalMin,w.PhysicalMax},lightning={w.LightningMin,w.LightningMax},aps=w.AttackRate,crit=w.CritChance},',
 ' attributes={output.Str,output.Dex,output.Int},accuracy=h.Accuracy,hitChance=h.HitChance,',
 ' crit=h.PreEffectiveCritChance,effectiveCrit=h.CritChance,critMultiplier=h.CritMultiplier,',
 ' castRate=h.CastRate,speed=h.Speed,cooldown=h.Cooldown,additionalTime=skill.skillData.additionalAttackTime,',
 ' averageHit=h.AverageHit,averageDamage=h.AverageDamage,combined=output.CombinedDPS,total=h.TotalDPS}'
].join('\n');
function run(dir){
 const file=path.join(dir,'src/mcp_entry.lua');
 const source=driver28(fs.readFileSync(file,'utf8'),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua')));
 const mark='local data28=skill.skillData';
 assert.equal(source.split(mark).length,2);
 // stage() supplies a verified disposable copy and cleans it even on error.
 fs.writeFileSync(file,source.replace(mark,()=>mark+'\n'+observe));
 const input=cases.map((c,i)=>JSON.stringify(makeRequest(c,i))).join('\n')+'\n';
 const child=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,input,windowsHide:true,
  timeout:90000,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
 if(child.error||child.status!==0)throw Error('独立角色的本机对照未完成。');
 const replies=child.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
 assert.equal(replies.length,cases.length);
 return replies.map((r,i)=>{
  assert.ok(r.ok&&r.id===i+1,'无法回读第 '+(i+1)+' 个合成角色。');
  return r.result
 })
}
function close(a,b,key){
 assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6,key+' 回读 '+a+'，期望 '+b)
}
function verify(c,row,adjusted){
 const {level,bonus,action,quality}=c,h=row.control,lvl=level+bonus;
 const bell=bellData(lvl),whirl=whirlingData(lvl),spin=action==='whirl';
 assert.equal(row.skillId,spin?'WhirlingAssaultPlayer':'TempestBellPlayer');
 assert.deepEqual([h.player,h.level,h.quality,h.part],[true,lvl,quality,parts[action]]);
 assert.deepEqual(h.panel,panel);
 assert.deepEqual(h.attributes,adjusted?[77,160,132]:[7,30,7]);
 close(h.multiplier*100,spin?whirl.attackPct:action==='impact'?bell.impactPct:bell.shockwavePct,'基础倍率');
 const rate=spin?1.05/(1/panel.aps+whirl.additionalAttackTimeMs/1000):panel.aps*1.05*bell.attackSpeedMultiplier;
 close(h.castRate,rate,'未计冷却的动作频率');
 if(spin)close(h.additionalTime,whirl.additionalAttackTimeMs/1000,'额外攻击时间');
 else close(h.cooldown,Math.ceil(bell.cooldownMs/33)*0.033,'引擎按 33 毫秒取整后的冷却');
 close(h.speed,spin?rate:Math.min(rate,1/h.cooldown),'引擎动作频率');
 close(h.crit,12.5,'未计二次命中的暴击率');
 close(h.critMultiplier,3.5,'暴击总倍率');
 close(h.effectiveCrit,h.crit*h.hitChance/100,'引擎有效暴击率');
 assert.ok(h.averageHit>0&&h.hitChance>0&&(adjusted?h.hitChance===100:h.hitChance<100));
 close(h.averageDamage,h.averageHit*h.hitChance/100,'一次攻击期望');
 close(h.total,h.averageDamage*h.speed,'引擎单动作 TotalDPS');
 close(h.combined,spin?h.averageDamage:h.total,'引擎 CombinedDPS');
 return h
}
function probe(source=require('../pob28.cjs').root){
 const results=stage(source,run),rows=[];
 for(const [i,c] of cases.entries()){
  const r=results[i],scenes={};
  for(const key of ['map','boss']){
   const before=verify(c,r.before[key],false),after=verify(c,r.after[key],true);
   if(c.bonus){
    const control=c.quality?'staff3':'base21';
    const reference=results[cases.findIndex(x=>x.tag===control&&x.action===c.action)];
    for(const field of ['averageHit','averageDamage','multiplier','speed','hitChance','effectiveCrit']){
     close(after[field],reference.after[key].control[field],c.tag+' · '+field)
    }
   }
   scenes[key]={averageHit:after.averageHit,averageDamage:after.averageDamage,unadjustedChance:before.hitChance,
    unadjustedAverageHit:before.averageHit,adjustedChance:after.hitChance,combined:after.combined,total:after.total}
  }
  const h=r.after.map.control;
  rows.push({...c,effectiveLevel:h.level,part:h.part,basePct:Math.round(h.multiplier*100),castRate:h.castRate,speed:h.speed,...scenes})
 }
 return {engine:snapshot.version,commit:snapshot.commit,status:'synthetic-only',panel,rows,
  calibration:{before:results[0].before.map.control,after:results[0].after.map.control},
  limits:['空天赋玩家仍有基础属性、等级命中和默认敌方防御。调整前未满足装备及宝石的属性需求，仅用于观察引擎。调整后的属性也只是合成对照。未验证侍从继承等级或真实伤害。',
   '旋风击的 CombinedDPS 在此等于一次攻击期望。钟的引擎频率受放置冷却限制，不能代替实际敲钟频率。',
   '未模拟连击、召唤物加成、战旗、支援、异常、覆盖或重复击中。震波品质对照未改变首次均伤，后续叠层未知。']}
}
if(require.main===module){
 try{
  const args=process.argv.slice(2);
  if(args.length&&(args.length!==2||args[0]!=='--pob28'))throw Error('用法 node tools/probe-squire-bases.cjs [--pob28 源码绝对路径]');
  console.log(JSON.stringify(probe(args[1]),null,2))
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={probe};

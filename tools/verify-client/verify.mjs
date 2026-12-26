// Read static client tables only. Compare them with the deployed calculation
// functions on synthetic inputs. Never open player profiles or start a server.
import {isDeepStrictEqual} from 'node:util';
import {isAbsolute,join,relative} from 'node:path';
import {realpath,readFile} from 'node:fs/promises';
import campaign from '../../campaign.js';
import squire from '../../squire.cjs';
import attrs from '../../squire-attributes.cjs';
import simulation from '../../simulation.cjs';
const rewardKeys={
 'ailment_threshold_+%':'ailment',base_spirit:'spirit','maximum_mana_+%':'manaPct',
 base_maximum_life:'life','mana_regeneration_rate_+%':'manaRegen','base_lightning_damage_resistance_%':'light',
 additional_dexterity:'dex','armour_%_applies_to_fire_cold_lightning_damage':'eleArmour',
 'base_deflection_rating_%_of_evasion_rating':'deflection','energy_shield_delay_-%':'esDelayReduction',
 additional_strength:'str',additional_intelligence:'int','base_cold_damage_resistance_%':'ice',
 'flask_life_to_recover_+%':'flaskLife','base_fire_damage_resistance_%':'fire','maximum_life_+%':'lifePct',
 'stun_threshold_+%':'stun','charm_duration_+%':'charmDuration',num_charm_slots:'charmSlots',
 'global_armour_evasion_energy_shield_+%':'defences','flask_mana_to_recover_+%':'flaskMana',
 'charm_charges_gained_+%':'charmCharges'
};
function check(ok,label){if(!ok)throw Object.assign(Error(),{label})}
function same(a,b,label){check(a!=null&&isDeepStrictEqual(a,b),label)}
// The stat ID alone doesn't say that a single-attribute gem counts twice.
// Check the matching localised stat entries as well as the numeric tables.
async function companionText(dir){
 const {FileLoader}=await import('pathofexile-dat/bundles.js');
 const root=await realpath(dir);
 const loader=await FileLoader.create({async fetchFile(name){
  check(/^(_\.index\.bin|[a-z0-9._/ -]+\.bundle\.bin)$/i.test(name)&&!isAbsolute(name)&&!name.split('/').includes('..'),'侍从说明资源名');
  const file=await realpath(join(root,name)),rel=relative(root,file);
  check(rel&&!rel.startsWith('..')&&!isAbsolute(rel),'侍从说明目录');
  return readFile(file)
 }});
 const bytes=await loader.getFileContents('Data/StatDescriptions/specific_skill_stat_descriptions/squire_companion.csd');
 const entries=new TextDecoder('utf-16le',{fatal:true}).decode(bytes).split(/(?:^|\n)description\r?\n/);
 return key=>{
  const blocks=entries.filter(s=>s.split(/\r?\n/)[0].trim()==='1 '+key);
  const text=blocks[0]?.split('lang "Simplified Chinese"')[1]?.split('lang "')[0];
  check(blocks.length===1&&text,'侍从说明 '+key);
  return text.replace(/\[[^\]|]+\|([^\]]+)\]/g,'$1').replace(/\s+/g,'')
 }
}
async function verifyCompanion(dir,columns,sets,stats,skills,nodes){
 const text=await companionText(dir);
 const effects=await columns('GrantedEffects','Id StatSet ActiveSkill');
 const quality=await columns('GrantedEffectQualityStats','GrantedEffect Stats StatsValuesPermille');
 const id='SquireCompanionPlayer',e=effects.Id.indexOf(id),s=effects.StatSet[e];
 same(sets.Id[s],id,'侍从数值表');
 same(skills.DisplayedName[effects.ActiveSkill[e]],'召唤侍从','侍从技能名称');
 const level='mercenary_companion_level_equals_player_level_minus_1';
 check(sets.ImplicitStats[s].some(k=>stats.Id[k]===level)&&text(level).includes('比你低一级'),'侍从等级差');
 const bonus='mercenary_companion_attributes_per_socketed_gem_of_attribute';
 const desc=text(bonus);
 check(desc.includes('技能石每有一项属性需求')&&desc.includes('单一属性的技能石翻倍'),'镶嵌属性与翻倍');
 const value=key=>sets.ConstantStatsValues[s][sets.ConstantStats[s].findIndex(k=>stats.Id[k]===key)];
 const per=value(bonus);
 same(per,25,'侍从每种属性加成');
 const recent='dynamic_minion_skills_used_in_8_seconds_damage_+%_final';
 check(text(recent).includes('过去8秒内每使用一种不同的技能')&&value(recent)===20,'侍从近期技能条件');
 const q=quality.GrantedEffect.indexOf(e);
 check(q>=0&&quality.GrantedEffect.lastIndexOf(e)===q,'侍从普通品质行');
 same(quality.Stats[q].map(k=>stats.Id[k]),['additional_all_attributes'],'侍从品质属性');
 same(quality.StatsValuesPermille[q],[1000],'侍从每品质全属性');
 const ally=nodes.PassiveSkillGraphId.indexOf(8791);
 check(ally>=0&&nodes.Stats[ally].some((k,j)=>stats.Id[k]==='companions_gain_your_strength'&&nodes['Stat'+(j+1)+'Value'][ally]===1),'力量继承');
 // These synthetic requirements exercise the calculation, not a claim
 // about the actual attribute requirements of any particular active skill.
 const linked=[{name:'测试单属性',support:false,req:'敏捷 30'},
  {name:'测试双属性',support:false,req:'力量 20 · 智慧 20'},{name:'测试辅助',support:true,req:'力量 20'}];
 const p={level:80,str:150,skills:[{name:'召唤侍从',level:'18',quality:20,linked}]};
 const sample=attrs.squireAttributes(p,{sturdyAlly:true});
 same(sample.level,79,'侍从等级计算');
 same(sample.qualityBonus,20*quality.StatsValuesPermille[q][0]/1000,'品质计算');
 same(sample.fromGems,{str:per,dex:per*2,int:per},'单属性、双属性与辅助排除');
 same(sample.inheritedStr,p.str,'力量继承计算')
}
function verifyRewards(nodes,stats){
 const seen=new Set();
 const passives={};
 for(const [i,id] of nodes.PassiveSkillGraphId.entries()){
  const quest=nodes.Id[i].startsWith('QuestFlagRewardPassive');
  if(!quest&&![4661,9863].includes(id))continue;
  check(!seen.has(id),'重复节点编号');
  seen.add(id);
  const mods={};
  for(const [j,key] of nodes.Stats[i].entries()){
   const field=stats.Id[key],value=nodes['Stat'+(j+1)+'Value'][i];
   check(field&&Number.isFinite(value),'天赋词缀');
   if(!quest)mods[field]=value;
   else if(field==='base_resist_all_elements_%')Object.assign(mods,{fire:value,ice:value,light:value});
   else{
    check(Object.hasOwn(rewardKeys,field),'未识别的剧情奖励');
    mods[rewardKeys[field]]=value
   }
  }
  if(!quest){passives[id]=mods;continue}
  const label='剧情奖励 '+id;
  const {rows,sum,unresolved}=campaign.facts([id]);
  check(campaign.known(id)&&rows.length===1,label);
  same(rows[0].name.split(' · ')[0],nodes.Name[i],label+' 名称');
  same(sum,mods,label+' 数值');
  same(unresolved,Object.keys(mods).length?0:1,label+' 分组')
 }
 const ids=Array.from({length:65536},(_,i)=>i).filter(campaign.known);
 check(ids.length===34&&ids.every(k=>seen.has(k))&&seen.size===36,'剧情奖励数量');
 return passives
}
const bonuses={
 WarBannerPlayer:{attackDamageMore:'attack_damage_+%_final',accuracy:'banner_accuracy_+%',attackSpeed:'banner_attack_speed_+%'},
 DefianceBannerPlayer:{armourEvasionMore:'armour_evasion_+%_final',movementSpeed:'movement_speed_+%'},
 DreadBannerPlayer:{ailmentThresholdMore:'ailment_threshold_+%_final',flaskChargesPerMinute:'flask_charge_per_min',maxEleRes:'additional_maximum_all_elemental_resistances_%'}
};
const elements=['Fire','Ice','Lightning'],names=['火焰净化','冰霜净化','闪电净化'];
function simulate(level){
 const skill=(name,supports=[],grantedBy)=>({name,level:String(level),supports,grantedBy});
 return squire.setup({
  role:'Knight',talents:{allocated:[4661,9863]},res:[0,0,0,0],spirit:240,
  gear:[{slot:'BodyArmour',name:'溃灭之阵',mods:[]},{slot:'Weapon',kind:'权杖',grants:names,mods:[]}],
  skills:[skill('不灭传承',['战旗','抗争战旗','恐怖战旗'],'BodyArmour'),skill('召唤侍从',['旋风击']),...names.map(n=>skill(n,[],'Weapon'))]
 },{strategy:{weaponSet:'1'}})
}
async function run(){
 const [dir,file]=process.argv.slice(2);
 if(process.argv.length!==4||![dir,file].every(p=>isAbsolute(p)&&!/^[/\\]{2}/.test(p))){
  console.error('用法：node verify.mjs <本机 Bundles2 绝对路径> <本机 schema.min.json 绝对路径>');
  process.exitCode=2;return
 }
 const {reader}=await import('./tables.mjs');
 const columns=await reader(dir,file);
 const stats=await columns('Stats','Id');
 const nodes=await columns('PassiveSkills','Id Name PassiveSkillGraphId Stats Stat1Value Stat2Value Stat3Value Stat4Value Stat5Value Stat6Value Stat7Value',true);
 const passives=verifyRewards(nodes,stats);
 const sets=await columns('GrantedEffectStatSets','Id ImplicitStats ConstantStats ConstantStatsValues');
 const levels=await columns('GrantedEffectStatSetsPerLevel','StatSet GemLevel AdditionalStats AdditionalStatsValues BaseMultiplier');
 const whirling=sets.Id.indexOf('WhirlingAssaultPlayer');
 check(whirling>=0,'旋风击标识');
 const skills=await columns('ActiveSkills','Id DisplayedName Description',true);
 await verifyCompanion(dir,columns,sets,stats,skills,nodes);
 const i=skills.Id.indexOf('enduring_legacy_reservation');
 check(skills.DisplayedName[i]==='不灭传承'&&skills.Description[i].includes('无需放置旗帜'),'不灭传承说明');
 const table=new Map();
 for(const [r,id] of levels.StatSet.entries()){
  const key=sets.Id[id];
  if(![...Object.keys(bonuses),'SupportEnduringLegacyReservationPlayer','SquireCompanionPlayer',...elements.map(n=>'PurityOf'+n+'Player')].includes(key))continue;
  const label=key+' '+levels.GemLevel[r];
  check(!table.has(label)&&levels.AdditionalStats[r].length===levels.AdditionalStatsValues[r].length,label);
  table.set(label,Object.fromEntries(levels.AdditionalStats[r].map((v,j)=>[stats.Id[v],levels.AdditionalStatsValues[r][j]])))
 }
 const legacy=sets.Id.indexOf('EnduringLegacyReservationPlayer');
 const spirit=sets.ConstantStatsValues[legacy][sets.ConstantStats[legacy].indexOf(stats.Id.indexOf('enduring_legacy_base_spirit_reservation_per_socketed_banner'))];
 for(let n=1;n<=40;n++){
  const {basis,tree}=simulate(n),b=tree.banner;
  const label='等级 '+n+' · ';
  const index=levels.StatSet.findIndex((id,j)=>id===whirling&&levels.GemLevel[j]===n);
  same(10000+levels.BaseMultiplier[index],simulation.attackPct[n-1]*100,label+'旋风击基本攻击倍率');
  const read=(id,key)=>table.get(id+' '+n)?.[key];
  const more=read('SupportEnduringLegacyReservationPlayer','enduring_legacy_aura_effect_+%_final');
  same(more,b.more,label+'光环强度');
  same(read('SupportEnduringLegacyReservationPlayer','enduring_legacy_banner_area_of_effect_+%_final'),b.areaMore,label+'旗帜范围');
  same(passives[9863]['banner_aura_effect_+%'],b.treeIncreased,'伊泽洛骑士');
  same(spirit*3,basis.spirit.flagBase,label+'三旗基础保留');
  const scaled=v=>Math.round(v*(100+more)*(100+b.treeIncreased)*10)/100000;
  same(scaled(passives[4661]['base_banner_resist_all_elements_%_to_apply']),b.perBanner,label+'领袖英姿');
  for(const [id,keys] of Object.entries(bonuses))for(const [k,suffix] of Object.entries(keys)){
   same(scaled(read(id,'base_skill_buff_'+suffix+'_to_apply')),b.effects[k],label+k)
  }
  same(read('SquireCompanionPlayer','additional_all_attributes'),basis.ledger.squireBase,label+'侍从全属性');
  const sample=attrs.squireAttributes({skills:[{name:'召唤侍从',level:n}]});
  same(read('SquireCompanionPlayer','additional_all_attributes'),sample.base,label+'侍从技能属性计算');
  for(const [j,element] of elements.entries()){
   const key='base_skill_buff_'+['fire','cold','lightning'][j]+'_damage_resistance_%_to_apply';
   same(read('PurityOf'+element+'Player',key),basis.ledger.purity.find(q=>q.element===j)?.base,label+names[j])
  }
 }
 console.log('离线核对通过 · 剧情奖励及选项 34 个，1–40 级不灭传承、三面战旗、三种净化、旋风击倍率和侍从基础属性。另核对侍从等级、品质、镶嵌属性、力量继承和 8 秒条件。仅验证静态参数。')
}
run().catch(e=>{
 const hint=e.code==='ERR_MODULE_NOT_FOUND'?'缺少工具依赖':e.message?.startsWith('schema release')?'schema 摘要不符':e.label||'请核对路径、schema 版本与客户端表结构';
 console.error('离线核对未通过 · '+hint);process.exitCode=1
});

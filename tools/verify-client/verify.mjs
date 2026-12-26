// Read static client tables only. Compare them with the deployed calculation
// functions on synthetic inputs. Never open player profiles or start a server.
import {isDeepStrictEqual} from 'node:util';
import {isAbsolute,join,relative} from 'node:path';
import {realpath,readFile} from 'node:fs/promises';
import campaign from '../../campaign.js';
import squire from '../../squire.cjs';
import attrs from '../../squire-attributes.cjs';
import simulation from '../../simulation.cjs';
import combat from '../../bell-data.cjs';
import weapons from '../../squire-weapon-rules.cjs';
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
async function resources(dir){
 const {FileLoader}=await import('pathofexile-dat/bundles.js');
 const root=await realpath(dir);
 const loader=await FileLoader.create({async fetchFile(name){
  check(/^(_\.index\.bin|[a-z0-9._/ -]+\.bundle\.bin)$/i.test(name)&&!isAbsolute(name)&&!name.split('/').includes('..'),'侍从说明资源名');
  const file=await realpath(join(root,name)),rel=relative(root,file);
  check(rel&&!rel.startsWith('..')&&!isAbsolute(rel),'侍从说明目录');
  return readFile(file)
 }});
 async function description(name){
  const scope=['stat_descriptions','gem_stat_descriptions','active_skill_gem_stat_descriptions','skill_stat_descriptions'].includes(name)
   ?name:'specific_skill_stat_descriptions/'+name;
  const bytes=await loader.getFileContents('Data/StatDescriptions/'+scope+'.csd');
  const entries=new TextDecoder('utf-16le',{fatal:true}).decode(bytes).split(/(?:^|\n)description\r?\n/);
  return (key,keepTags=false)=>{
   const blocks=entries.filter(s=>s.split(/\r?\n/)[0].trim()==='1 '+key);
   const text=blocks[0]?.split('lang "Simplified Chinese"')[1]?.split('lang "')[0];
   check(blocks.length===1&&text,'技能说明 '+key);
   return (keepTags?text:text.replace(/\[[^\]|]+\|([^\]]+)\]/g,'$1')).replace(/\s+/g,'')
  }
 }
 return {description,loader}
}
// The pinned SkillGems and BaseItemTypes schemas contain unnamed arrays.
// Their fixed headers can be skipped with getHeaderLength without guessing
// the element type. Only read named columns in the grant/name chain.
async function gemItems(loader,file){
 const {readDatFile,readColumn,getHeaderLength}=await import('pathofexile-dat/dat.js');
 const {ValidFor}=await import('pathofexile-dat-schema');
 const schema=JSON.parse(await readFile(file,'utf8')); // already pinned by reader()
 async function read(name,keys,cn=false){
  const schemaTable=schema.tables.find(t=>t.name===name&&(t.validFor&ValidFor.PoE2));
  const bytes=await loader.getFileContents('Data/Balance/'+(cn?'Simplified Chinese/':'')+name+'.datc64');
  const dat=readDatFile('.datc64',bytes),headers=[];
  let offset=0;
  for(const c of schemaTable.columns){
   const type={array:c.array,interval:c.interval};
   if(c.type==='row'||c.type==='foreignrow')type.key={foreign:c.type==='foreignrow'};
   else if(c.type==='string')type.string={};
   else if(c.type==='bool')type.boolean={};
   else if(['i32','u32','enumrow'].includes(c.type))type.integer={size:4,unsigned:c.type==='u32'};
   else check(c.array&&!c.name,name+' 未识别类型');
   const header={name:c.name,offset,type};
   if(keys.includes(c.name))headers.push(header);
   offset+=getHeaderLength(header,dat)
  }
  check(offset===dat.rowLength&&headers.length===keys.length,name+' 行宽或字段');
  return Object.fromEntries(headers.map(h=>[h.name,readColumn(h,dat)]))
 }
 const gems=await read('SkillGems',['BaseItemType','GemEffects','MinLevelReq']);
 const items=await read('BaseItemTypes',['Name'],true);
 return {...gems,names:gems.BaseItemType.map(k=>items.Name[k]?.replace(/\[[^\]]+\]$/,''))}
}
async function verifyWeapon({description,columns,effects,sets,stats,skills}){
 const gem=await columns('GemEffects','GrantedEffect GemTags');
 const tags=await columns('GemTags','Id');
 const weapon=await columns('ActiveSkillWeaponRequirement','Id WieldableClasses Stat');
 const classes=await columns('WieldableClasses','TwoWeaponSlots');
 const companion=effects.Id.indexOf('SquireCompanionPlayer');
 const implicit=sets.ImplicitStats[effects.StatSet[companion]].map(i=>stats.Id[i]);
 check(implicit.includes('mercenary_companion_equipment_and_skill_restriction')&&
  implicit.includes('squish_dynamic_minion_effects_levels_if_level_insufficient'),'侍从武器和等级限制标记');
 const petText=await description('squire_companion');
 const restriction=petText('mercenary_companion_equipment_and_skill_restriction');
 check(restriction.includes('近战战斗武器')&&restriction.includes('无法使用装备赋予的技能'),'侍从技能限制说明');
 for(const id of ['WhirlingAssaultPlayer','TempestBellPlayer','SquireCompanionPlayer']){
  const e=effects.Id.indexOf(id),row=gem.GrantedEffect.indexOf(e);
  check(row>=0,'技能石关联 '+id);
  const group=gem.GemTags[row].map(i=>tags.Id[i]);
  if(e===companion){
   check(group.includes('companion')&&group.includes('meta')&&!group.includes('melee')&&!group.includes('attack'),'召唤侍从自身标签');
   continue
  }
  check(['attack','melee','dexterity','intelligence'].every(k=>group.includes(k)),id+' 技能标签');
  const w=skills.WeaponRequirements[effects.ActiveSkill[e]],allowed=weapon.WieldableClasses[w];
  check(weapon.Id[w]==='Quarterstaff'&&stats.Id[weapon.Stat[w]]==='skill_is_quarterstaff_skill'&&
   allowed.length===1&&classes.TwoWeaponSlots[allowed[0]]===true,id+' 双手节杖要求')
 }
 const mods=await columns('Mods','Id Stat1 Stat1Value Families');
 const text=await description('stat_descriptions');
 const examples=[
  ['EssenceAttackSkillLevel2H1','attack_skill_gem_level_+','攻击',3],
  ['GlobalMeleeSkillGemLevelTwoHandWeapon5','melee_skill_gem_level_+','近战',5]
 ];
 const families=[];
 for(const [id,key,name,n] of examples){
  const m=mods.Id.indexOf(id),stat=mods.Stat1[m];
  same(stats.Id[stat],key,'技能等级词缀 '+id);
  same(mods.Stat1Value[m],[n,n],'技能等级数值 '+id);
  check(!stats.IsLocal[stat]&&!stats.IsWeaponLocal[stat]&&!stats.CannotGrantToMinion[stat],'技能等级标记 '+id);
  const label='所有'+name+'技能等级';
  check(text(key).includes(label+'{0:+d}'),'国服词缀名称 '+id);
  const sample=weapons.weaponRules({mods:[label+' +'+n],skills:[{name:'旋风击',level:18},{name:'风雷钟',level:18}]});
  same(sample.bonus,n,'技能词缀提取 '+id);
  check(sample.verified===false&&sample.skills.every(s=>s.projected===18+n),'等级变化仅作假设 '+id);
  families.push(mods.Families[m])
 }
 check(families[0].length>0&&families[0].some(k=>families[1].includes(k)),'精华攻击和双手近战等级词缀组')
}
async function verifyCompanion({description,effects,quality,sets,stats,skills,nodes}){
 const text=await description('squire_companion');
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
 same(value('active_skill_minion_damage_taken_+%_final'),-80,'侍从基础承伤修正');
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
async function verifyCombat({description,effects,quality,sets,stats,skills,nodes,levels,timing,columns}){
 const find=id=>{
  const e=effects.Id.indexOf(id);
  check(e>=0&&sets.Id[effects.StatSet[e]]===id,'技能效果 '+id);
  return e
 };
 const bell=find('TempestBellPlayer'),whirl=find('WhirlingAssaultPlayer');
 const [body,slam,wave]=[effects.StatSet[bell],...effects.AdditionalStatSets[bell]];
 same(effects.AdditionalStatSets[bell].map(i=>sets.Id[i]),['TempestBellSlamPlayer','TempestBellShockwavePlayer'],'风雷钟冲击和震波序号');
 const active=e=>effects.ActiveSkill[e];
 same(skills.DisplayedName[active(bell)],'风雷钟','风雷钟技能');
 same(skills.DisplayedName[active(whirl)],'旋风击','旋风击技能');
 check(skills.Description[active(bell)].includes('其他技能')&&skills.Description[active(bell)].includes('连击'),'连击条件');
 const flags=sets.ImplicitStats[body].map(k=>stats.Id[k]);
 check(['base_deal_no_damage','cannot_damage_bell_or_anvil','combo_only_stacks_from_hits_with_weapon_restriction'].every(k=>flags.includes(k)),'风雷钟基础组与连击限制');
 const mainText=await description('tempest_bell/statset_0'),shockText=await description('tempest_bell/statset_2');
 check(mainText('bell_hit_limit').includes('次击中后损毁')&&mainText('base_skill_effect_duration').includes('钟的持续时间'),'风雷钟耐久和时长');
 check(shockText('bell_shockwave_cooldown_ms').includes('秒可以触发一次'),'震波触发间隔');
 // The gem description specifies the recipient. Confirm the actual Gain
 // keyword too, since translated "extra" alone would not prove its meaning.
 const gain='tempest_bell_physical_damage_%_as_elemental_per_ailment';
 const perHit='tempest_bell_damage_+%_final_per_time_hit';
 const gemText=await description('active_skill_gem_stat_descriptions'),skillText=await description('skill_stat_descriptions');
 check(skills.Description[active(bell)].includes('对风雷钟施加[ElementalAilments|元素异常状态]会使风雷钟的震波额外造成对应类型的伤害'),'元素异常施加对象');
 check(gemText(gain,true).includes('风雷钟每受到一种[ElementalAilments|元素异常状态]影响，获得相当于[Physical|物理]伤害{0}%的对应类型的[Gain|额外]伤害'),'钟上异常额外伤害');
 check(skillText(perHit).includes('风雷钟每受到一次击中，冲击波造成的伤害总增{0}%'),'普通品质每次受击总增');
 // Fail closed if a future version adds a conversion or a generic damage
 // modifier in a different stat set. Do not infer a timeline from the keys.
 const constantKeys=i=>sets.ConstantStats[i].map(k=>stats.Id[k]).sort();
 same(constantKeys(body),['active_skill_required_number_of_combo_stacks','base_skill_effect_duration','bell_hit_limit',
  'dps_display_statset_index','melee_conditional_step_distance','skill_specific_stat_description_mode'],'风雷钟基础常量');
 same(constantKeys(slam),['active_skill_base_area_of_effect_radius'],'落地不含震波的额外伤害');
 same(constantKeys(wave),['active_skill_base_area_of_effect_radius','bell_distance_limit_for_recall','bell_shockwave_cooldown_ms',
  'tempest_bell_area_of_effect_+%_final_per_1_unit_of_knockback',gain],'震波仅列对应元素额外伤害');
 for(const set of [slam,wave])same(sets.ImplicitStats[set].map(k=>stats.Id[k]),['display_statset_hide_usage_stats'],'风雷钟子组隐含效果');
 const value=(i,key)=>sets.ConstantStatsValues[i][sets.ConstantStats[i].findIndex(k=>stats.Id[k]===key)];
 const base=combat.bellData(1);
 same(value(body,'active_skill_required_number_of_combo_stacks'),base.combo,'连击要求');
 const constants=await columns('GameConstants','Id Value Divisor');
 const delay=constants.Id.indexOf('BaseComboStacksDecayDelayMs');
 same(constants.Value[delay]/constants.Divisor[delay],base.comboExpiryMs,'连击失效时长');
 const popup=await columns('KeywordPopups','Id Definition',true);
 const keyword=id=>popup.Definition[popup.Id.indexOf(id)]?.replace(/\s+/g,'')||'';
 same([...keyword('ElementalAilments').matchAll(/\[([^|\]]+)\|/g)].map(m=>m[1]).filter(k=>k!=='Ailments').sort(),
  ['Chill','Electrocute','Freeze','Ignite','Shock'],'国服元素异常类别');
 check(keyword('Electrocute').includes('只有特定技能或效果'),'触电积蓄限制');
 check(keyword('Gain').includes('仅能受到新伤害类型词缀的调整')&&keyword('Gain').includes('持续伤害不受获得伤害的影响')&&
  keyword('Gain').includes('获得伤害的过程分为两步')&&keyword('Conversion').includes('技能本身的转化效果最先结算'),'额外伤害类型和结算顺序');
 check(keyword('Combo').includes('连续'+base.comboExpiryMs/1000+'秒未获得连击')&&keyword('Combo').includes('切换武器'),'连击失效条件');
 check(keyword('Isolated').includes(combat.supportData.vorana.isolationRadiusM+'米内没有友军'),'孤立条件');
 same(value(body,'base_skill_effect_duration'),base.durationMs,'钟持续时间');
 same(value(body,'bell_hit_limit'),base.hitLimit,'钟承受击中上限');
 same(value(wave,'bell_shockwave_cooldown_ms'),base.shockwaveCooldownMs,'震波间隔');
 same(value(wave,gain),base.physicalAsExtraPerAilmentPct,'震波物理额外元素比例');
 const advanced=nodes.PassiveSkillGraphId.indexOf(14429);
 check(nodes.Name[advanced]==='奇术深造'&&nodes.Stats[advanced].some((k,i)=>
  stats.Id[k]==='ascendancy_gemling_enable_thaumaturgy_quality_stats'&&nodes['Stat'+(i+1)+'Value'][advanced]===1),'额外品质来源');
 function qualityOf(e,normal,extra,indices,altIndices){
  const i=quality.GrantedEffect.indexOf(e);
  check(i>=0&&quality.GrantedEffect.lastIndexOf(e)===i,'唯一品质行');
  same(quality.Stats[i].map(k=>stats.Id[k]),[normal],'普通品质效果');
  same(quality.AltStats[i].map(k=>stats.Id[k]),[extra],'奇术深造效果');
  same(quality.ApplyToStatSets[i],indices,'普通品质适用组');
  same(quality.AltApplyToStatSets[i],altIndices,'奇术深造适用组');
  return [quality.StatsValuesPermille[i][0],quality.AltStatValuesPermille[i][0]]
 }
 const bq=qualityOf(bell,perHit,'bell_hit_limit',[2],[0]);
 const wq=qualityOf(whirl,'active_skill_hit_damage_stun_multiplier_+%_final','active_skill_physical_damage_+%_final',[],[]);
 same(bq,[150,250],'风雷钟品质千分值');
 same(wq,[1500,1000],'旋风击品质千分值');
 for(let q=0;q<=100;q++)for(const alt of [false,true]){
  const b=combat.bellData(18,q,alt),w=combat.whirlingData(18,q,alt);
  const granted=k=>Math.trunc(k*q/1000);
  same([b.morePerHitPct,b.hitLimit,w.stunMorePct,w.physicalMorePct],
   [granted(bq[0]),base.hitLimit+(alt?granted(bq[1]):0),granted(wq[0]),alt?granted(wq[1]):0],'品质计算 '+q)
 }
 const row=(effect,n)=>timing.GrantedEffect.findIndex((id,i)=>id===effect&&timing.Level[i]===n);
 for(let n=1;n<=40;n++){
  const b=combat.bellData(n),w=combat.whirlingData(n),label='等级 '+n+' · ';
  const part=key=>levels.StatSet.findIndex((v,i)=>v===key&&levels.GemLevel[i]===n);
  const mult=key=>(10000+levels.BaseMultiplier[part(key)])/100;
  same(mult(slam),b.impactPct,label+'风雷钟落地');
  same(mult(wave),b.shockwavePct,label+'风雷钟震波');
  same(mult(effects.StatSet[whirl]),w.attackPct,label+'旋风击倍率');
  const k=part(body),pos=levels.AdditionalStats[k].findIndex(v=>stats.Id[v]==='base_number_of_tempest_bells_allowed');
  same(levels.AdditionalStatsValues[k][pos],b.maxBells,label+'最大钟数');
  const keys=i=>[...levels.AdditionalStats[i],...levels.FloatStats[i]].map(v=>stats.Id[v]);
  same(keys(k),['base_number_of_tempest_bells_allowed'],label+'放置逐级效果');
  same(keys(part(slam)),[],label+'落地逐级效果');
  const sw=part(wave);
  same(keys(sw),['spawned_object_ailment_threshold','spawned_object_poise_threshold'],label+'震波逐级效果');
  const threshold=levels.AdditionalStatsValues[sw][0];
  check(Number.isInteger(threshold)&&threshold>0,label+'钟的异常阈值');
  if(n===18||n===21)same(threshold,n===18?4016:6627,label+'钟的异常阈值样本');
  const i=row(bell,n),j=row(whirl,n);
  same([timing.Cooldown[i],timing.StoredUses[i],timing.AttackSpeedMultiplier[i],timing.AttackTime[i],timing.field23[i]],
   [b.cooldownMs,1,Math.round(100*b.attackSpeedMultiplier)-100,0,0],label+'放钟冷却和攻速');
  // field23 is unnamed in the pinned schema. Only the PoB2 comparison
  // supplies its interpretation, and neither source supplies hit times.
  same([timing.Cooldown[j],timing.AttackSpeedMultiplier[j],timing.AttackTime[j],timing.field23[j]],
   [0,0,0,w.additionalAttackTimeMs],label+'旋风击动作参数')
 }
 const {vorana,elementalArmament,feedingFrenzy}=combat.supportData;
 for(const [name,expected,cost,allowed,excluded] of [
  ['SupportVoranasSiege',{'base_skill_area_of_effect_+%':vorana.areaIncPct,
   'support_voranas_siege_hit_damage_+%_final_vs_isolated_enemies':vorana.isolatedHitMorePct},100,[7,14,69,6,0,69,70],[]],
  ['SupportElementalArmamentPlayerTwo',{'support_attack_skills_elemental_damage_+%_final':elementalArmament.elementalAttackMorePct},120,[0,6,70],[]],
  ['SupportFeedingFrenzyPlayerTwo',{'feeding_frenzy_minion_damage_taken_+%_final':feedingFrenzy.minionTakenMorePct,
   'feeding_frenzy_minion_damage_+%_final':feedingFrenzy.minionDamageMorePct},100,[73],[203]]
 ]){
  const e=find(name);
  same([effects.IsSupport[e],timing.CostMultiplier[row(e,1)],effects.AllowedActiveSkillTypes[e],effects.ExcludedActiveSkillTypes[e]],
   [true,cost,allowed,excluded],name+' 辅助类型及费用');
  for(const [key,n] of Object.entries(expected))same(value(effects.StatSet[e],key),n,name+' '+key)
 }
 const types=e=>skills.ActiveSkillTypes[active(e)];
 check([bell,whirl].every(e=>[0,6,7].every(t=>types(e).includes(t)))&&types(whirl).includes(17),'攻击、击中、区域与打击标签');
 const pet=types(find('SquireCompanionPlayer'));
 check(pet.includes(73)&&!pet.includes(203),'召唤可受伤生物标签');
 const link=find('HolyflameLinkPlayer'),ls=effects.StatSet[link],text=await description('holyflame_link');
 const lifeKey='flame_link_added_fire_attack_damage_from_life_%',defence='flame_link_minions_take_damage_+%_final';
 same(skills.DisplayedName[active(link)],'圣焰羁绊','羁绊技能');
 check(text(lifeKey).includes('你生命上限')&&text(lifeKey).includes('攻击附加火焰伤害')&&keyword('Link').includes('一定距离内'),'羁绊火伤与范围条件');
 const h=combat.holyflameData(1);
 same(sets.ImplicitStats[ls].some(k=>stats.Id[k]==='link_skills_can_target_minions'),h.canLinkMinions,'羁绊目标');
 same(value(ls,lifeKey),h.lifePct,'羁绊生命比例');
 same(value(ls,'link_grace_period_ms_override'),h.graceMs,'羁绊宽限参数');
 const qi=quality.GrantedEffect.indexOf(link);
 check(qi>=0&&quality.GrantedEffect.lastIndexOf(link)===qi,'羁绊品质行');
 same(quality.Stats[qi].map(k=>stats.Id[k]),[defence],'羁绊品质只影响承伤');
 same(quality.StatsValuesPermille[qi],[250],'羁绊品质正向原值');
 for(let n=1;n<=40;n++){
  const i=levels.StatSet.findIndex((v,j)=>v===ls&&levels.GemLevel[j]===n),f=combat.holyflameData(n,20);
  same(levels.FloatStats[i].map(k=>stats.Id[k]),['flame_link_minimum_fire_attack_damage','flame_link_maximum_fire_attack_damage'],'羁绊点伤顺序');
  same(levels.BaseResolvedValues[i],[f.minFire,f.maxFire],'羁绊基础点火 '+n);
  same(levels.AdditionalStatsValues[i][levels.AdditionalStats[i].findIndex(k=>stats.Id[k]===defence)],-f.baseMinionTakenLessPct,'羁绊基础承伤 '+n);
  same(f.qualityTakenModPct,Math.trunc(quality.StatsValuesPermille[qi][0]*f.quality/1000),'羁绊品质承伤修正')
 }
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
async function verifyBanners({columns,description,effects,quality,skills,sets,timing,stats},items){
 const gems=await columns('GemEffects','Id GrantedEffect AdditionalGrantedEffects SupportText',true);
 const gem=(id,name)=>{
  const i=gems.Id.indexOf(id),rows=items.GemEffects.flatMap((a,j)=>a.includes(i)?[j]:[]);
  check(i>=0&&rows.length===1&&items.names[rows[0]]===name,id+' 技能名称');
  const e=gems.GrantedEffect[i],s=effects.StatSet[e];
  const value=key=>sets.ConstantStatsValues[s][sets.ConstantStats[s].findIndex(j=>stats.Id[j]===key)];
  return {row:rows[0],e,value,text:gems.SupportText[i],additional:gems.AdditionalGrantedEffects[i]}
 };
 const costs=(e,spirit,cost=100,count=1)=>{
  const rows=timing.GrantedEffect.flatMap((a,j)=>a===e?[j]:[]);
  same(rows.map(j=>timing.Level[j]),Array.from({length:count},(_,i)=>i+1),effects.Id[e]+' 等级范围');
  for(const j of rows)same([timing.Reservation[j],timing.ReservationMultiplier[j],timing.CostMultiplier[j]],
   [spirit,100,cost],effects.Id[e]+' 保留与费用倍率 '+timing.Level[j])
 };
 const normal=(e,banner)=>{
  const q=quality.GrantedEffect.indexOf(e);
  check(q>=0&&quality.GrantedEffect.lastIndexOf(e)===q,effects.Id[e]+' 品质行');
  same(quality.Stats[q].map(k=>stats.Id[k]),['base_reservation_efficiency_+%'],'普通品质保留效能');
  same(quality.StatsValuesPermille[q],[500],'每品质保留效能');
  same(quality.AltStats[q].map(k=>stats.Id[k]),banner?['active_skill_area_of_effect_+%_final']:[],'独立的额外品质');
  same(quality.AltStatValuesPermille[q],banner?[1500]:[],'额外品质范围');
  same([quality.ApplyToStatSets[q],quality.AltApplyToStatSets[q]],[[],[]],'品质适用组')
 };
 const words=await columns('Words','Text Text2',true);
 const layout=await columns('UniqueStashLayout','WordsKey');
 check(layout.WordsKey.some(i=>words.Text[i]==='The Fallen Formation'&&words.Text2[i]==='溃灭之阵'),'胸甲简中名称');
 const legacy=gem('EnduringLegacyReservation','不灭传承');
 const mods=await columns('Mods','Id Level Stat1 Stat1Value Stat2 Stat2Value GrantedEffectsPerLevel');
 const grant=await columns('ModGrantedSkills','Mod Skill');
 const m=mods.Id.indexOf('UniqueEnduringLegacySkill1');
 check(m>=0,'不灭传承授予词缀');
 same(grant.Skill.filter((_,i)=>grant.Mod[i]===m),[legacy.row],'装备授予技能关联');
 // Neither the mod level nor the minimum gem requirement fixes an
 // individual item's granted skill level. There is no per-level key here.
 same([mods.Level[m],items.MinLevelReq[legacy.row],stats.Id[mods.Stat1[m]],mods.GrantedEffectsPerLevel[m]],
  [1,1,'dummy_stat_display_nothing',[]],'不灭传承授予记录未直接列出技能等级');
 const sockets=await columns('GrantedSkillSocketNumbers','Level Sockets');
 same([sockets.Level,sockets.Sockets],[[1,10,15,20],[2,3,4,5]],'授予技能插槽表');
 const itemText=await description('stat_descriptions');
 for(const [id,field,stat,range] of [
  ['MainHandWeaponDamageAura',1,'aura_grant_%_base_main_hand_attack_damage_to_nearby_allies',[10,15]],
  ['ArmourAndEvasionAura',1,'allies_in_your_presence_gain_armour_and_evasion_rating_equal_to_%_of_respective_stats_from_your_armour_items',[15,25]],
  ['LifeAndManaRegenAura',1,'allies_in_your_presence_gain_x_mana_regen_per_second_equal_to_%_of_your_maximum_mana',[2,4]],
  ['LifeAndManaRegenAura',2,'allies_in_your_presence_gain_x_life_regen_per_second_equal_to_%_of_your_maximum_life',[2,4]]
 ]){
  const index=mods.Id.indexOf('UniqueFallenFormation'+id+'1'),key='Stat'+field;
  same([stats.Id[mods[key][index]],mods[key+'Value'][index]],[stat,range],'溃灭之阵在场词缀 '+id);
  check(itemText(stat).includes('在场的友军'),'在场与旗帜分别核对 '+id)
 }
 const a=effects.ActiveSkill[legacy.e];
 same(skills.Icon_DDSFile[a],'Art/2DArt/SkillIcons/FallenFormation.dds','溃灭之阵技能图标关联');
 const internal=effects.Id.indexOf('SupportEnduringLegacyReservationPlayer');
 same(legacy.additional,[internal],'不灭传承内部辅助');
 const types=await columns('ActiveSkillType','Id');
 const allowed=e=>effects.AllowedActiveSkillTypes[e].map(i=>types.Id[i]);
 const excluded=e=>effects.ExcludedActiveSkillTypes[e].map(i=>types.Id[i]);
 same(allowed(internal),['Banner'],'内部辅助只适用于旗帜');
 same(excluded(internal),['UsedByProxy','Triggered'],'内部辅助排除代理与触发');
 const desc=await description('active_skill_gem_stat_descriptions');
 const key='enduring_legacy_base_spirit_reservation_per_socketed_banner';
 check(desc(key).includes('每个镶嵌的旗帜技能保留{0}点精魂')&&legacy.value(key)===60,'每面镶嵌旗帜基础保留');
 check(desc('base_reservation_efficiency_+%').includes('保留效能提高'),'品质词缀含义');
 const info=await columns('KeywordPopups','Id Definition',true);
 check(info.Definition[info.Id.indexOf('Efficiency')].includes('除以效能词缀'),'效能为除数');
 costs(legacy.e,0,100,40);costs(internal,0,100,40);normal(legacy.e,false);
 for(const [id,name] of [['WarBanner','战旗'],['DefianceBanner','抗争战旗'],['DreadBanner','恐怖战旗']]){
  const {e,additional}=gem(id,name);
  same(effects.Id[e],id+'ReservationPlayer',name+' 保留组');
  same(additional.map(i=>effects.Id[i]),[id+'Player'],name+' 放置组');
  check(skills.ActiveSkillTypes[effects.ActiveSkill[e]].includes(types.Id.indexOf('Banner')),name+' 旗帜类型');
  const skillId=id.replace('Banner','_banner').toLowerCase();
  same(skills.Id[effects.ActiveSkill[additional[0]]],skillId,name+' 技能编号');
  const bannerText=await description(skillId);
  check(bannerText('active_skill_base_area_of_effect_radius').includes('divide_by_ten_1dp_if_required'),name+' 半径单位');
  costs(e,30,100,40);costs(additional[0],0,100,40);normal(e,true)
 }
 const gemText=await description('gem_stat_descriptions');
 check(gemText('support_vitality_life_regeneration_rate_per_minute_%').includes('per_minute_to_per_second'),'活力的每秒回复单位');
 const supports=await columns('SupportGems','SkillGem Family');
 const families=await columns('SupportGemFamily','Id');
 const strings=await columns('ClientStrings','Id Text',true);
 check(strings.Text[strings.Id.indexOf('ItemDescriptionSupportSkillGem')].includes('无法在一个技能中镶嵌多个相同类别的辅助宝石'),'同类辅助限制');
 const exposure='support_tempered_valour_banner_applies_%_elemental_exposure_per_1000_armour';
 check(gemText(exposure).includes('玩家每有1000点护甲')&&gemText(exposure).includes('上限为50%'),'强控护甲条件与上限');
 for(const [id,name,armour,deflect] of [['RefractionSupport','折射 I',20,15],
  ['RefractionSupportTwo','折射 II',30,20],['RefractionSupportThree','强控']]){
  const {e,text,value,row}=gem(id,name);
  const family=supports.Family[supports.SkillGem.indexOf(row)];
  same(family.map(k=>families.Id[k]),['Refraction'],name+' 辅助类别');
  same(allowed(e),['Banner','Persistent','Buff','AND','AND'],name+' 旗帜辅助条件');
  check(text.includes('你放置的'),name+' 放置条件');
  costs(e,10);
  if(name==='强控')same(value(exposure),2,'强控元素曝露');
  else same([value('support_tempered_valour_%_armour_to_apply_to_elemental_damage'),
   value('support_tempered_valour_deflection_rating_%_of_evasion_rating')],[armour,deflect],name+' 折射镀层')
 }
 const daresso=gem('DaressosPassionSupport','德瑞索的热情');
 same(allowed(daresso.e),['Banner'],'德瑞索旗帜条件');
 same(daresso.value('support_glory_required_+%_final'),-50,'所需荣耀总降');
 costs(daresso.e,0);
 for(const [suffix,n,k] of [['',' I',0],['Two',' II',1]]){
  const area=gem('MagnifiedAreaSupport'+suffix,'范围扩大'+n);
  costs(area.e,0,130);
  same(area.value('base_skill_area_of_effect_+%'),[35,45][k],'范围扩大效果');
  for(const [id,name,spirit,stat,values] of [
   ['Precision','精准',10,'support_precision_accuracy_rating_+%',[30,50]],
   ['Clarity','清晰',10,'support_clarity_mana_regeneration_rate_+%',[30,50]],
   ['Vitality','活力',20,'support_vitality_life_regeneration_rate_per_minute_%',[60,120]]
  ]){
   const g=gem(id+'Support'+suffix,name+n);
   costs(g.e,spirit*(k+1));
   same(allowed(g.e),['Persistent','Buff','AND'],name+' 持续性增益条件');
   same(g.value(stat),values[k],name+' 辅助效果');
   check(g.text.includes('激活该技能时'),name+' 激活条件')
  }
 }
 const atziri=gem('AtzirisCommunionSupport','阿兹里的圣礼');
 same(allowed(atziri.e),['Persistent'],'阿兹里的圣礼持续性技能要求');
 same(excluded(atziri.e),['CreatesMinion'],'阿兹里的圣礼排除召唤物');
 check(atziri.text.includes('生命而非')&&atziri.value('skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit')===66,'精魂改为保留生命');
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
  gear:[{slot:'BodyArmour',name:'溃灭之阵',grants:['不灭传承'],mods:[]},{slot:'Weapon',kind:'权杖',grants:names,mods:[]}],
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
 const stats=await columns('Stats','Id IsLocal IsWeaponLocal CannotGrantToMinion');
 const nodes=await columns('PassiveSkills','Id Name PassiveSkillGraphId Stats Stat1Value Stat2Value Stat3Value Stat4Value Stat5Value Stat6Value Stat7Value',true);
 const passives=verifyRewards(nodes,stats);
 const sets=await columns('GrantedEffectStatSets','Id ImplicitStats ConstantStats ConstantStatsValues');
 const levels=await columns('GrantedEffectStatSetsPerLevel','StatSet GemLevel AdditionalStats AdditionalStatsValues BaseMultiplier FloatStats BaseResolvedValues');
 const whirling=sets.Id.indexOf('WhirlingAssaultPlayer');
 check(whirling>=0,'旋风击标识');
 const skills=await columns('ActiveSkills','Id DisplayedName Description ActiveSkillTypes WeaponRequirements Icon_DDSFile',true);
 const {description,loader}=await resources(dir);
 const effects=await columns('GrantedEffects','Id StatSet AdditionalStatSets ActiveSkill IsSupport AllowedActiveSkillTypes ExcludedActiveSkillTypes');
 const quality=await columns('GrantedEffectQualityStats','GrantedEffect Stats StatsValuesPermille ApplyToStatSets AltStats AltStatValuesPermille AltApplyToStatSets');
 const timing=await columns('GrantedEffectsPerLevel','GrantedEffect Level Cooldown StoredUses AttackSpeedMultiplier AttackTime field23 CostMultiplier Reservation ReservationMultiplier');
 const tables={description,effects,quality,sets,stats,skills,nodes,levels,timing,columns};
 await verifyCompanion(tables);
 await verifyCombat(tables);
 await verifyWeapon(tables);
 await verifyBanners(tables,await gemItems(loader,file));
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
  for(const id of Object.keys(bonuses))same(read(id,'active_skill_base_area_of_effect_radius'),Math.max(45,41+n),label+id+' 旗帜半径');
  same(read('SquireCompanionPlayer','additional_all_attributes'),basis.ledger.squireBase,label+'侍从全属性');
  const sample=attrs.squireAttributes({skills:[{name:'召唤侍从',level:n}]});
  same(read('SquireCompanionPlayer','additional_all_attributes'),sample.base,label+'侍从技能属性计算');
  for(const [j,element] of elements.entries()){
   const key='base_skill_buff_'+['fire','cold','lightning'][j]+'_damage_resistance_%_to_apply';
   same(read('PurityOf'+element+'Player',key),basis.ledger.purity.find(q=>q.element===j)?.base,label+names[j])
  }
 }
 console.log('离线核对通过 · 剧情奖励及选项 34 个，1–40 级不灭传承、三面战旗、三种净化、旋风击倍率和侍从基础属性。另核对侍从等级、品质、镶嵌属性、力量继承和 8 秒条件。仅验证静态参数。')
 console.log('旋风击与风雷钟 · 已核对各级落地和震波倍率、连击失效、钟数与耐久、冷却、品质、三颗辅助及圣焰羁绊。未验证实际命中次数。')
 console.log('风雷钟 · 钟上每种元素异常给震波额外附加物理的 30%，18/21 级基础异常阈值为 4016/6627。未验证施加成功、首敲计数、冷却内损耗或同元素叠加。')
 console.log('侍从节杖 · 已核对武器限制、攻击与近战标签和同组等级词缀。未验证侍从获得技能等级加成或等级压缩规则。')
 console.log('溃灭之阵 · 已核对不灭传承的授予关联、每旗 60 精魂、普通旗每面 30、普通品质和辅助条件。未推断实物技能等级、实际保留或放置效果。')
}
run().catch(e=>{
 const hint=e.code==='ERR_MODULE_NOT_FOUND'?'缺少工具依赖':e.message?.startsWith('schema release')?'schema 摘要不符':e.label||'请核对路径、schema 版本与客户端表结构';
 console.error('离线核对未通过 · '+hint);process.exitCode=1
});

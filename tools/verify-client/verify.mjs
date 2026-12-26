// Read static client tables only. Compare them with the deployed calculation
// functions on synthetic inputs. Never open player profiles or start a server.
import {isDeepStrictEqual} from 'node:util';
import {isAbsolute} from 'node:path';
import campaign from '../../campaign.js';
import squire from '../../squire.cjs';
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
 const sets=await columns('GrantedEffectStatSets','Id ConstantStats ConstantStatsValues');
 const levels=await columns('GrantedEffectStatSetsPerLevel','StatSet GemLevel AdditionalStats AdditionalStatsValues BaseMultiplier');
 const whirling=sets.Id.indexOf('WhirlingAssaultPlayer');
 check(whirling>=0,'旋风击标识');
 const skills=await columns('ActiveSkills','Id DisplayedName Description',true);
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
  for(const [j,element] of elements.entries()){
   const key='base_skill_buff_'+['fire','cold','lightning'][j]+'_damage_resistance_%_to_apply';
   same(read('PurityOf'+element+'Player',key),basis.ledger.purity.find(q=>q.element===j)?.base,label+names[j])
  }
 }
 console.log('离线核对通过 · 剧情奖励及选项 34 个，1–40 级不灭传承、三面战旗、三种净化、旋风击倍率和侍从基础属性。仅验证静态参数。')
}
run().catch(e=>{
 const hint=e.code==='ERR_MODULE_NOT_FOUND'?'缺少工具依赖':e.message?.startsWith('schema release')?'schema 摘要不符':e.label||'请核对路径、schema 版本与客户端表结构';
 console.error('离线核对未通过 · '+hint);process.exitCode=1
});

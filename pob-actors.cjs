'use strict';
// Read the engine's actual winning requirement sources. The alternative
// owner calculation changes ONLY the two socketed Squire attacks. Require
// agreement with the current WeGame gem data in every scene and stage.
const {isDeepStrictEqual:same}=require('node:util');
const {squireAttributes}=require('./squire-attributes.cjs');
const {passiveFacts}=require('./squire-passives.cjs');
const ids={WhirlingAssaultPlayer:'旋风击',TempestBellPlayer:'风雷钟'};
const fields=['Str','Dex','Int'];
const valid=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000;
const triple=o=>fields.every(k=>valid(o?.[k]));
const rows=x=>Array.isArray(x)?x:[];
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const translated=new Map();
for(const [zh,{slug}] of Object.entries(require('./poe2db.js').active)){
 if(!slug)continue;
 const key=normalize(slug);
 translated.set(key,translated.has(key)?null:zh)
}
function sources(o){
 const result={};
 for(const k of fields){
  const v=o?.[k];
  if(v?.kind==='supports')result[k]={kind:v.kind};
  else if(v?.kind==='item'&&typeof v.slot==='string'&&/^[a-zA-Z0-9 ]{1,40}$/.test(v.slot))result[k]={kind:v.kind,slot:v.slot};
  else if(v?.kind==='gem'&&typeof v.name==='string'&&valid(v.group)&&valid(v.index)){
   const name=ids[v.id]||translated.get(normalize(v.name))||'宝石';
   result[k]={kind:v.kind,name,group:v.group,index:v.index}
  }
 }
 return result
}
function covered(p,read,scene){
 const pair=scene?.owners?.pair,list=rows(pair?.linked);
 if(list.length!==2||!triple(pair.owner)||!triple(scene.requirements)||
    fields.some(k=>pair.owner[k]>scene.requirements[k]))return null;
 const matches=rows(p?.skills).filter(g=>g.name==='召唤侍从');
 if(matches.length!==1||matches[0].enabled===false)return null;
 const skill=matches[0],gems=rows(skill.linked).filter(g=>g.support===false);
 const actual=rows(read?.groups).filter(g=>g.enabled&&g.gems?.[0]?.skillId==='SquireCompanionPlayer');
 if(actual.length!==1||gems.length!==2||!actual[0].gems[0].enabled)return null;
 const group=actual[0];
 const tree=passiveFacts(p,scene.weaponSet);
 if(!tree.mentor||tree.stale)return null;
 const c=squireAttributes(p,tree);
 if(c.skillLevel!==group.gems[0].level||!c.known)return null;
 const verified=[];
 for(const [id,name] of Object.entries(ids)){
  const g=gems.find(x=>x.name===name),e=list.find(x=>x.id===id);
  const imported=group.gems[e?.index-1],match=c.checks.find(x=>x.name===name);
  if(!g||g.enabled===false||!e||e.group!==group.index||e.index<2||!Number.isInteger(e.index)||
     !imported?.enabled||imported.skillId!==id||imported.level!==e.level||Number(g.level)!==e.level||
     !match?.covered||!triple(e.needs)||!e.needs.Dex||!e.needs.Int||
     fields.some(k=>(match.needs[k.toLowerCase()]||0)!==e.needs[k]))return null;
  verified.push({name,level:e.level,needs:e.needs})
 }
 // The character's strength inheritance and the companion's equipped gear
 // are not needed to establish these two Dex/Int subtotals.
 return {linked:verified,known:{Dex:c.known.dex,Int:c.known.int}}
}
function attributeAudit(result,read,profile){
 const phases=[result.before,...rows(result.checkpoints),result.after];
 if(!phases.every(({map,boss})=>map&&boss&&map.owners&&same(map.owners,boss.owners)&&
   triple(map.requirements)&&same(map.requirements,boss.requirements)))return null;
 const first=result.before.map;
 const proof=covered(profile,read,first);
 const split=!!proof&&phases.every(({map})=>same(covered(profile,read,map),proof));
 const hasPair=phases.some(({map})=>map.owners.pair);
 function apply(row){
  const detail=row.owners;
  const raw=row.requirements;
  const selected=split?detail.pair:detail;
  const owner=split?selected.owner:raw;
  const breakdown={owner,sources:sources(selected.sources),raw};
  if(triple(detail.supports)&&fields.every(k=>detail.supports[k]<=owner[k]))breakdown.supports=detail.supports;
  if(triple(selected.gems)&&fields.every(k=>selected.gems[k]<=owner[k]&&
   selected.gems[k]>=(breakdown.supports?.[k]??0)))breakdown.gems=selected.gems;
  if(split){
   row.requirements=owner;
   breakdown.rawSources=sources(detail.sources)
  }
  delete row.owners;
  return breakdown
 }
 const summary=phases.map(({map,boss})=>{
  const row=apply(map);apply(boss);
  return row
 });
 return {before:summary[0],after:summary.at(-1),split,hasPair,companion:split?proof:null,
  scope:split?'侍从分算假设已核对天赋、连接、等级与属性小计。只把旋风击、风雷钟的属性要求移交侍从，保留辅助总门槛。装备、等级及实机启用仍需核对。':
   hasPair?'侍从的属性归属未核实，沿用引擎合并门槛。请先核对两颗侍从技能，暂不据此补属性。':'按引擎原始门槛核对。'}
}
const squireHeader=/<Gem\s[^>]*(?:skillId="SquireCompanionPlayer"|variantId="SquireCompanion"|nameSpec="Summon Squire"|gemId="Metadata\/Items\/Gems?\/SkillGemAscendancySquireCompanion")/;
function protect(row,selected,legacyXml){
 // Legacy builds can reorder groups without reporting the original index.
 // Never infer the owner when the reported attack is missing from that group.
 const attack=ids[row.skillId]&&row.skillId.replace(/Player$/,'');
 const uncertain=legacyXml&&attack&&squireHeader.test(legacyXml)&&
  !selected.replace(/\s/g,'').includes(attack);
 const isSquire=row.squireGroup||row.skillId==='SquireCompanionPlayer'||uncertain||squireHeader.test(selected);
 if(!isSquire)return;
 row.squireGroup=true;
 row.unsupported=true;
 row.dps=null;
 // The selected subskill can belong to the player in the PoB simulation.
 if(row.skillId!=='SquireCompanionPlayer'){
  row.manaCost=null;
  row.manaRate=null;
  row.payable=null
 }
}
module.exports={attributeAudit,protect,covered};

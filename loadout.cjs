'use strict';
const {projectJewels,jewelFacts}=require('./squire-jewels.cjs');
const db=require('./poe2db.js');
function attach(p,gear,skills,jewels,str,fmt,radii){
 p.jewels=projectJewels(jewels,radii);
 const gem=g=>{
  function number(pattern,spirit=false){
   const item=g.properties?.find(v=>pattern.test(str(v.name)));
   const value=str(item?.values?.[0]?.[0]);
   if(spirit&&!value.includes('精魂'))return null;
   const n=Number.parseInt(value,10);
   return n>=0&&n<=9999?n:null
  }
  return {name:str(g.baseType),level:number(/^等级$/),quality:number(/^品质/),reservation:number(/保留/,true),support:g.support===true,req:fmt(g.requirements)}
 };
 // Use the equipped item's grantedSkills and the null inventory marker together.
 // An identically named gem in a normal skill slot keeps its requirements.
 const pool=[...gear];
 for(const g of p.gear){
  const idx=pool.findIndex(v=>str(v.inventoryId)===g.slot&&str(v.name||v.typeLine)===g.name);
  if(idx===-1){g.grants=[];continue}
  const raw=pool.splice(idx,1)[0];
  g.grants=(raw.grantedSkills||[]).flatMap(v=>(v.values||[]).map(a=>str(a[0]).replace(/^等级\s*\d+\s*/,''))).filter(Boolean);
  g.runes=(raw.socketedItems||[]).filter(i=>i.frameType!==4).map(i=>str(i.typeLine))
 }
 const remaining=[...skills];
 for(const g of p.skills){
  const idx=remaining.findIndex(v=>str(v.baseType)===g.name&&fmt(v.requirements)===g.req);
  if(idx===-1)continue;
  const raw=remaining.splice(idx,1)[0],a=gem(raw);
  g.quality=a.quality;g.reservation=a.reservation;
  g.linked=(raw.socketedItems||[]).map(gem);
  const owners=p.gear.filter(e=>e.grants.includes(g.name));
  if(raw.inventoryId==null&&owners.length===1)g.grantedBy=owners[0].slot;
  // Both weapon sets may grant the same active. Keep all potential sources
  // protected without claiming which one owns the links or waiving a gem check.
  if(raw.inventoryId==null&&owners.length>1)g.grantSources=owners.map(e=>e.slot)
 }
 return p
}
function foundation(p,set){
 const groups=p.skills.map(s=>({name:s.name,level:s.level,source:s.grantedBy||null,quality:s.quality??null,
  reservation:s.reservation??null,linked:s.linked||s.supports.map(name=>({name}))}));
 const counts={str:0,dex:0,int:0,unknown:0};
 for(const g of groups)for(const a of g.linked){
  if(a.support===false)continue;
  const k=Object.hasOwn(db.supports,a.name)&&db.supports[a.name]?.attr;
  if(['str','dex','int'].includes(k))counts[k]++;
  else counts.unknown++
 }
 const worn=p.gear.filter(g=>g.slot!=='Flask'&&(!/^(Offhand|Weapon)/.test(g.slot)||set===(g.slot.endsWith('2')?'2':'1')));
 const sources=worn.map(g=>({slot:g.slot,name:g.name,grants:g.grants||[],runes:g.runes||[]}));
 const legacy=require('./banner-source.cjs');
 const {source,skill,formed,flags,conflict}=legacy.resolve(p);
 const banner=groups[p.skills.indexOf(skill)];
 const extra=banner?.linked.filter(a=>a.enabled!==false&&a.support&&a.reservation).reduce((n,a)=>n+a.reservation,0)||0;
 const other=groups.filter(g=>g.reservation&&g!==banner).map(g=>({name:g.name,base:g.reservation}));
 const spirit={ceiling:p.spirit,flags,formed,source,conflict,details:legacy.evidence(skill,flags),legacyLevel:parseInt(banner?.level,10)||null,
  flagBase:formed?60*flags.length:0,other,extra:formed?extra:0};
 const jewels=jewelFacts(p,set);
 return {sources,groups,counts,spirit,jewels}
}
module.exports={attach,foundation};

'use strict';
// The item, granted skill and socketed gems are separate WeGame records.
// Use one resolution for reservation, aura effects and the defence scenario.
const names=['战旗','抗争战旗','恐怖战旗'],en=['War Banner','Defiance Banner','Dread Banner'];
const legacy=n=>n==='不灭传承'||n==='Enduring Legacy';
const armour=n=>n==='溃灭之阵'||n==='The Fallen Formation';
const list=v=>Array.isArray(v)?v:[];
function resolve(p){
 const groups=list(p.skills).filter(g=>legacy(g?.name)),bodies=list(p.gear).filter(g=>g?.slot==='BodyArmour');
 const skill=groups.length===1?groups[0]:null,body=bodies.length===1?bodies[0]:null;
 const supplied=list(body?.grants),matches=supplied.some(legacy);
 const wrongOwner=!!skill?.grantedBy&&skill.grantedBy!=='BodyArmour';
 const consistent=armour(body?.name)&&!!skill&&!wrongOwner&&(!supplied.length||matches);
 const source=!groups.length?'absent':!consistent?'conflict':matches&&skill.grantedBy==='BodyArmour'?'verified':'inferred';
 const active=list(skill?.linked).filter(x=>x?.support===true&&x.enabled!==false);
 const supports=skill?.linked?active.map(g=>g.name):list(skill?.supports);
 const conflict=supports.filter(n=>['折射 I','折射 II','强控'].includes(n)).length>1;
 const flags=names.filter((n,i)=>{
  const match=x=>x===n||x===en[i],linked=list(skill?.linked).filter(x=>match(x?.name));
  return linked.length?linked.some(x=>x.enabled!==false&&x.support!==true):list(skill?.supports).some(match)
 });
 return {source,skill,flags,conflict,formed:consistent&&skill.enabled!==false&&!conflict}
}
function evidence(skill,flags){
 // Raw radii are useful for choosing a test distance, not a prediction of
 // effective aura radius or actual uptime. Do not sum quality efficiencies.
 return flags.map(name=>{
  const gems=list(skill?.linked).filter(x=>x.name===name&&x.enabled!==false&&x.support!==true);
  const g=gems.length===1?gems[0]:null;
  const level=Number.isInteger(g?.level)&&g.level>=1&&g.level<=40?g.level:null;
  const quality=Number.isInteger(g?.quality)&&g.quality>=0&&g.quality<=100?g.quality:null;
  return {name,level,quality,efficiencyPct:quality==null?null:quality/2,rawRadiusM:level==null?null:Math.max(45,41+level)/10}
 })
}
// Isolated reference, never a resource budget. Support cost is applied
// per flag, then rounded separately. Missing quality is a labelled
// assumption and is never written into the actual skill data.
function reference(skill,sp){
 if(sp.source!=='verified'||!sp.formed||sp.legacyLevel!==18||sp.flags.length!==3||
  (skill.quality??0)!==0||!sp.details.every(g=>g.level!=null))return null;
 const links=list(skill.linked);
 const active=links.filter(g=>g.enabled!==false);
 if(active.length!==links.length||active.length!==5||!['开疆','强控'].every(n=>
   active.some(g=>g.support===true&&g.name===n&&(g.quality??0)===0&&(g.level??1)===1)))return null;
 const q=sp.details.map(g=>g.quality??0);
 if(q.some(v=>v>20))return null;
 const unknownQuality=[skill,...sp.details].filter(g=>g.quality==null).map(g=>g.name);
 const extra=q.map(n=>Math.round(10/(1+n/200)));
 const reserved=extra.reduce((a,n)=>a+n,sp.flagBase);
 return {model:'PoB2 0.28.0 · 合成对照',unknownQuality,extra,reserved,
  delta:sp.measured.reserved==null?null:sp.measured.reserved-reserved,
  scope:'三旗普通品质按 '+q.join(' / ')+'，传承与辅助按零品质，无其他保留修正。仅作对照。不能据此扣减现装精魂、判定启动或计入强控降抗。'}
}
// Imported XML can split item-granted skills into separate groups. In the
// absence of authoritative switches, even an inactive or spare set merits a
// warning. Do not apply it to ordinary standalone banners.
function uncertain(request,profile){
 const marker=/Enduring\s*Legacy|The Fallen Formation|不灭传承|溃灭之阵/i;
 return marker.test(request.xml)||marker.test(JSON.stringify(request.equipment||[]))||
  list(profile?.gear).some(g=>armour(g?.name)||list(g?.grants).some(legacy))||list(profile?.skills).some(s=>legacy(s?.name))
}
const warning='不灭传承的保留未校准，剩余精魂待实测。不能据此判断战旗可用或增加召唤数量。';
function mask(row){
 if(row.spiritWarning)return;
 Object.defineProperty(row,Symbol.for('atlas.probeSpirit'),{value:row.freeSpirit});
 row.spiritWarning=warning;
 row.freeSpirit=null;
 delete row.spiritCosts;
 if(row.unit)row.unit.free=null
}
// Narrow repair for the specific two adjacent groups emitted by the pinned
// offline converter. Never rewrite player-supplied PoB exports. Refuse
// ambiguous or partial matches, and copy the original gem tags verbatim.
const gemIds={'战旗':'WarBannerReservationPlayer','抗争战旗':'DefianceBannerReservationPlayer',
 '恐怖战旗':'DreadBannerReservationPlayer','开疆':'SupportExpansePlayer','强控':'SupportRefractionPlayerThree'};
const field=(tag,key)=>tag.match(new RegExp('\\s'+key+'="([^"]*)"'))?.[1];
const value=(g,k)=>parseInt(list(g?.properties).find(x=>x.name===k)?.values?.[0]?.[0],10);
function bind(xml,source){
 const same={xml,notice:null};
 if(!xml.includes('Enduring Legacy (Supports)'))return same;
 const skip={xml,notice:'不灭传承的胸甲、连接或等级无法一一核对，保留转换器原分组。请检查旗帜来源。'};
 const bodies=list(source.equipments).filter(g=>g.inventoryId==='BodyArmour');
 const groups=list(source.skills).filter(g=>g.baseType==='不灭传承');
 const body=bodies[0],head=groups[0],level=value(head,'等级'),links=list(head?.socketedItems);
 if(bodies.length!==1||body.name!=='溃灭之阵'||body.baseType!=='层叠锁甲'||groups.length!==1||
  head.inventoryId!=null||!(level>=1&&level<=40)||!links.length||links.length>5||
  !links.some(x=>names.includes(x.baseType))||new Set(links.map(x=>x.baseType)).size!==links.length)return skip;
 const grants=list(body.grantedSkills).flatMap(s=>list(s.values).map(pair=>pair[0]));
 if(grants.length!==1||String(grants[0]).replace(/\s+/g,'')!=='等级'+level+'不灭传承')return skip;
 if((xml.match(/<ItemSet\s/g)||[]).length!==1||(xml.match(/<SkillSet\s/g)||[]).length!==1||
  /mainSkillIndex=|removed="true"/.test(xml))return skip;
 const slots=[...xml.matchAll(/<Slot\s[^>]*>/g)].filter(m=>field(m[0],'name')==='Body Armour');
 const id=slots.length===1&&field(slots[0][0],'itemId');
 if(!id||!/^[1-9]\d*$/.test(id))return skip;
 const items=[...xml.matchAll(/<Item\s([^>]*)>([\s\S]*?)<\/Item>/g)].filter(m=>field(' '+m[1],'id')===id);
 if(items.length!==1||!/^Rarity: UNIQUE\s+The Fallen Formation\s+Lamellar Mail\s/.test(items[0][2].trim())||
  !items[0][2].split(/\r?\n/).some(line=>line.trim()==='Grants Skill: Level '+level+' Enduring Legacy'))return skip;
 const rows=[...xml.matchAll(/(<Skill\s[^>]*>)([\s\S]*?)<\/Skill>/g)];
 const matching=rows.filter(m=>field(m[1],'slot')==='Body Armour');
 if(matching.length!==2||rows.filter(m=>m[2].includes('EnduringLegacyReservationPlayer')).length!==1)return skip;
 const [a,b]=matching,index=rows.indexOf(b),build=xml.match(/<Build\s[^>]*>/)?.[0]||'';
 const main=Number(field(build,'mainSocketGroup'));
 if(!(main>=1&&main<=index)||index!==rows.indexOf(a)+1||
  field(a[1],'source')!=='Item:'+id+':The Fallen Formation, Lamellar Mail'||
  field(b[1],'source')!=null||field(b[1],'label')!=='Enduring Legacy (Supports)'||
  matching.some(m=>field(m[1],'enabled')!=='true'))return skip;
 const tags=m=>m[2].match(/<Gem\s[^>]*\/>/g)||[];
 if(tags(a).length!==1||tags(b).length!==links.length||matching.some(m=>m[2].replace(/<Gem\s[^>]*\/>/g,'').trim()))return skip;
 const gems=[...tags(a),...tags(b)];
 for(const [i,g] of [head,...links].entries()){
  const expected=i?gemIds[g.baseType]:'EnduringLegacyReservationPlayer';
  const tag=gems[i],lvl=value(g,'等级'),quality=value(g,'品质');
  if(!expected||field(tag,'skillId')!==expected||field(tag,'enabled')!=='true'||
   (Number.isFinite(lvl)&&Number(field(tag,'level'))!==lvl)||
   (Number.isFinite(quality)&&Number(field(tag,'quality'))!==quality))return skip
 }
 const out=xml.slice(0,a.index)+a[1]+a[2]+b[2]+'</Skill>'+xml.slice(b.index+b[0].length);
 return {xml:out,notice:'已将转换器分开的旗帜及辅助接回胸甲授予的不灭传承。保留和覆盖仍需实测。'}
}
module.exports={resolve,uncertain,mask,warning,bind,evidence,reference};

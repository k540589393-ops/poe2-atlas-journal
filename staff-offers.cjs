'use strict';
// One read-only SquireWeapon search. Never assign this weapon to the player.
const {weaponAudit}=require('./trade-export/weapon-panel.js');
const {parseStaff}=require('./staff-import.cjs');
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const check=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const invalid='市集节杖响应格式有误，请重新搜索。';
const panelError='节杖面板不完整、重复或数值不一致。';
const modError='节杖词缀或来源不完整。';
const sources=['enchant','rune','implicit','fractured','explicit','crafted','desecrated','mutated'];
const rarityNames=['普通','魔法','稀有','传奇'];
const elements={fire:'火焰',cold:'冰霜',lightning:'闪电'};
function line(x,max=220){
 check(typeof x==='string'&&x.length<=max&&!/[\u0000-\u001f\u007f\u2028\u2029]/.test(x),invalid);
 return x.replace(/\[(?:[^|\[\]]+\|)?([^\[\]]+)\]/g,'$1').trim()
}
function filters(spec){
 const q=spec?.query,f=q?.filters,eq=f?.equipment_filters?.filters,req=f?.req_filters?.filters;
 const price=f?.trade_filters?.filters?.price;
 check(spec?.slot==='SquireWeapon'&&['primary','fallback'].includes(spec.variant)&&
  q?.status?.option==='securable'&&f?.type_filters?.filters?.category?.option==='weapon.warstaff'&&
  ['exalted','chaos','divine'].includes(spec.currency)&&price?.option===spec.currency&&
  integer(spec.price,1,99999)&&price.max===spec.price&&integer(req?.lvl?.max,1,99)&&
  ['pdps','crit','aps','rune_sockets',...(spec.variant==='primary'||eq?.edps?['edps']:[])].every(k=>
   Number.isFinite(eq?.[k]?.min)&&eq[k].min>0),'请使用当前侍从节杖的国服查询。');
 return {eq,req}
}
function modifiers(item,fallback){
 const raw=item.mods,counts=item.weapon?.counts??item.material?.counts;
 check(Array.isArray(raw)&&raw.length>0&&raw.length<=32,modError);
 const tags=[];
 if(counts!=null){
  check(Array.isArray(counts)&&counts.length===sources.length,modError);
  for(const [i,n] of counts.entries()){
   check(integer(n,0,raw.length),modError);
   for(let j=0;j<n;j++)tags.push(sources[i])
  }
  check(tags.length===raw.length,modError)
 }
 let plus=false;
 const mods=raw.map((value,i)=>{
  const text=line(value),clean=text.normalize('NFKC');
  check(text&&!/^(?:[-]+|物品类别|稀有度|需求|需要|物品等级|插槽|品质|售价|标价|备注|注释|~)/.test(clean),modError);
  const tag=/\s*\((rune|implicit|crafted|fractured|desecrated|enchant|explicit|mutated)\)$/i.exec(clean);
  check(!tag||!tags[i]||tag[1].toLowerCase()===tags[i],modError);
  const source=tags[i]||tag?.[1].toLowerCase();
  // Do not combine +1 and +2, or turn a conditional bond into a global roll.
  const level=/^所有(攻击|近战)技能等级\s*\+\s*([1-9]\d?)$/.exec(tag?clean.slice(0,tag.index):clean);
  if(level&&+level[2]>=3){
   const attack=level[1]==='攻击';
   const allowed=attack?['explicit','fractured','crafted']:['explicit','fractured','desecrated','enchant'];
   if((attack||fallback)&&(!source||allowed.includes(source)))plus=true
  }
  return !tag&&source&&source!=='explicit'?text+' ('+source+')':text
 });
 check(plus,fallback?'未核实单条所有攻击或近战技能等级 +3。':'未核实单条所有攻击技能等级 +3。');
 return mods
}

// Extension 1.4 kept critical chance in the rendered properties only.
// Prefer the typed rows and reject a conflicting second copy of a panel.
function readPanel(item){
 const w=item.weapon||{},typed=w.lines||{},props={},names=[];
 check(record(w)&&record(typed),panelError);
 const labels={物理伤害:'physical',混沌伤害:'chaos',元素伤害:'elemental',火焰伤害:'fire',冰霜伤害:'cold',闪电伤害:'lightning',
  暴击率:'crit',暴击几率:'crit',攻击暴击率:'crit',攻击暴击几率:'crit',每秒攻击次数:'speed',攻击速度:'speed',品质:'quality'};
 for(const part of line(item.props??'',1400).normalize('NFKC').split('·')){
  const text=part.trim().replace(/\s*\((?:augmented|已增幅|增幅)\)$/i,'');
  const label=Object.keys(labels).find(k=>text.startsWith(k));
  if(!label)continue;
  const key=labels[label];
  check(!Object.hasOwn(props,key),panelError);
  props[key]=text.slice(label.length).replace(/^\s*:?\s*/,'').split(/\s*[,、]\s*/);
  if(Object.hasOwn(elements,key))names.push(key)
 }
 if(names.length){
  check(!props.elemental&&names.every(k=>props[k].length===1),panelError);
  props.elemental=names.map(k=>props[k][0])
 }
 const rows={};
 for(const k of ['physical','elemental','chaos','crit','speed']){
  const canonical=a=>{
   check(Array.isArray(a)&&a.length>=1&&a.length<=(k==='elemental'?3:1),panelError);
   return Array.from(a,x=>{
    const s=line(x,80).normalize('NFKC').replace(/\s*[-–—至]\s*/g,'-').replace(/\s+%$/,'%');
    if(k==='crit'||k==='speed'){
     check((k==='crit'?/^\d{1,3}(?:\.\d{1,4})?%$/:/^\d{1,2}(?:\.\d{1,4})?$/).test(s),panelError);
     return s
    }
    check(/^\d{1,7}-\d{1,7}$/.test(s),panelError);
    return s
   })
  };
  const a=typed[k]!==undefined?canonical(typed[k]):null,b=props[k]?canonical(props[k]):null;
  if(a&&b)check(a.length===b.length&&a.every((x,i)=>k==='crit'||k==='speed'?parseFloat(x)===parseFloat(b[i]):x===b[i]),panelError);
  if(a||b)rows[k]=a||b
 }
 check(rows.physical&&rows.crit&&rows.speed,panelError);
 const panel=[];
 if(props.quality){
  check(props.quality.length===1&&/^\+?\d{1,3}%$/.test(props.quality[0]),panelError);
  panel.push('品质: '+props.quality[0])
 }else if(integer(item.material?.quality,1,100))panel.push('品质: +'+item.material.quality+'%');
 panel.push('物理伤害: '+rows.physical[0]);
 if(rows.elemental){
  const types=w.elementTypes;
  if(types!=null){
   check(Array.isArray(types)&&types.length===rows.elemental.length,panelError);
   if(names.length)check(types.every((t,i)=>t==null||t===names[i]),panelError)
  }
  const ids=names.length?names:types;
  if(ids&&ids.every(t=>Object.hasOwn(elements,t))&&new Set(ids).size===ids.length){
   ids.forEach((t,i)=>panel.push(elements[t]+'伤害: '+rows.elemental[i]))
  }else panel.push('元素伤害: '+rows.elemental.join(', '))
 }
 if(rows.chaos)panel.push('混沌伤害: '+rows.chaos[0]);
 panel.push('暴击率: '+rows.crit[0],'每秒攻击次数: '+rows.speed[0]);
 return {panel,rows}
}

function offer(item,spec,queryId,{eq,req}){
 const {price,currency,id:listing,fingerprint}=item;
 check(currency===spec.currency&&Number.isFinite(price)&&price>=0.001&&price<=spec.price&&
  Math.abs(price*1000-Math.round(price*1000))<1e-6,'币种、价格或预算不符合查询。');
 check(typeof fingerprint==='string'&&/^[a-f0-9]{64}$/.test(fingerprint),'缺少物品校验码，请更新扩展。');
 const w=item.weapon||{},mat=item.material||{};
 const base=line(item.base,60),name=line(item.name??'',60);
 check(!w.unidentified&&/节杖$/.test(base),'未识别已鉴定的节杖底材。');
 const rarity=w.rarity??mat.rarity,ilvl=w.ilvl??mat.ilvl;
 check(rarity==null||integer(rarity,0,3),invalid);
 const {panel,rows}=readPanel(item);
 const mods=modifiers(item,spec.variant==='fallback');
 const requirement=line(item.req,180).normalize('NFKC');
 check(/^(?:等级|敏捷|力量|智慧|[\d,、:;·\s])+$/.test(requirement),'节杖穿戴需求有未识别字段。');
 const parts=['物品类别: 节杖','稀有度: '+(rarityNames[rarity]||'未核实'),...(name&&name!==base?[name]:[]),base,
  '--------',...panel,'--------','需求: '+requirement,'--------'];
 if(w.sockets!=null){
  check(integer(w.sockets,eq.rune_sockets.min,12),'实际总插槽数不足或未知。');
  parts.push('插槽: '+Array(w.sockets).fill('S').join(' '),'--------')
 }
 if(ilvl!=null){
  check(integer(ilvl,1,100),invalid);
  parts.push('物品等级: '+ilvl,'--------')
 }
 parts.push(...mods);
 if(w.corrupted||w.doubleCorrupted||mat.corrupted||mat.doubleCorrupted)parts.push('已腐化');
 if(w.sanctified||mat.sanctified)parts.push('已圣化');
 if(w.mirrored||mat.mirrored)parts.push('已镜像');
 const text=parts.join('\n'),staff=parseStaff(text);
 check(staff.mods.length===mods.length,modError);
 check(integer(staff.levelReq,1,req.lvl.max)&&['str','dex','int'].every(k=>integer(staff[k+'Req'],0,req[k]?.max??9999)),'装备等级或属性要求不符，或未完整读取。');
 check(staff.aps>=eq.aps.min&&staff.crit>=eq.crit.min,'当前面板攻速或暴击率不足。');
 for(const key of ['pdps','edps']){
  if(!eq[key])continue;
  if(w.listed?.[key]!==undefined)check(Number.isFinite(w.listed[key])&&w.listed[key]>=0,panelError);
  const a=weaponAudit({lines:rows,listed:w.listed},key,eq[key].min);
  check(!a.reason,(key==='pdps'?'物理秒伤':'元素秒伤')+'未通过核验。'+a.reason)
 }
 return {text,price,currency,listing,queryId,fingerprint}
}
function staffOffers(batch,spec){
 const bounds=filters(spec),ids=new Set(),offers=[],rejected=[];
 check(record(batch)&&typeof batch.queryId==='string'&&/^[\w-]{1,128}$/.test(batch.queryId)&&
  integer(batch.total,0,Number.MAX_SAFE_INTEGER)&&integer(batch.inspected,0,Math.min(16,batch.total))&&
  Array.isArray(batch.items)&&batch.items.length<=Math.min(8,batch.inspected),invalid);
 const {queryId,total,inspected}=batch;
 for(const [i,item] of batch.items.entries()){
  check(record(item)&&typeof item.id==='string'&&/^[\w-]{6,160}$/.test(item.id)&&!ids.has(item.id),invalid);
  ids.add(item.id);
  try{offers.push(offer(item,spec,queryId,bounds))}
  catch(e){
   if(!e.publicMessage)throw e;
   rejected.push('第 '+(i+1)+' 件 · '+e.publicMessage)
  }
 }
 return {offers,rejected,total,inspected}
}
module.exports={staffOffers};

'use strict';
// Keep market quotes on the server. The client selects a validated bundle
// by an opaque ticket. A ticket does not assert that stock is still available.
const crypto=require('node:crypto');
const slots={Ring:'Ring 1',Ring2:'Ring 2',Belt:'Belt',Amulet:'Amulet',Boots:'Boots',Helm:'Helmet',Gloves:'Gloves',BodyArmour:'Body Armour',Weapon:'Weapon 1',Weapon2:'Weapon 1 Swap',Offhand:'Weapon 2',Offhand2:'Weapon 2 Swap'};
const groups=['enchantMods','runeMods','implicitMods','fracturedMods','explicitMods','craftedMods','desecratedMods','mutatedMods'];
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
const allowed=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const line=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max&&!/[<>{}\x00-\x1f]|https?:\/\/|[a-z\d_-]{45,}/i.test(s);
function validate(items){
 check(Array.isArray(items)&&items.length>0&&items.length<=3,'一次可试算 1 至 3 件装备。');
 const seen=new Set();
 return items.map(x=>{
  check(allowed(x,['slot','base','name','quality','ilvl','levelReq','rarity','corrupted',...groups])&&typeof x.slot==='string'&&Object.hasOwn(slots,x.slot)&&!seen.has(x.slot),'装备部位无效或重复。');
  seen.add(x.slot);
  const {slot,base,name,quality=0,ilvl=1,rarity=2,corrupted=false}=x;
  check(line(base,80)&&(name===undefined||name===''||line(name,70))&&Number.isInteger(ilvl)&&ilvl>0&&ilvl<=100&&Number.isInteger(quality)&&quality>=0&&quality<=100&&[0,1,2,3].includes(rarity)&&typeof corrupted==='boolean','请核对装备底材、品质、稀有度和物品等级。');
  const mods={};let count=0;
  for(const k of groups){
   const rows=x[k]??[];
   check(Array.isArray(rows)&&rows.every(v=>line(v,160))&&(count+=rows.length)<=24,'词缀格式不完整，请核对 '+base+'。');
   if(rows.length)mods[k]=rows.map(description=>({description}))
  }
  check(count>0,'缺少可核对的装备词缀。');
  const item={inventoryId:slot,baseType:base,typeLine:base,name:name||'',frameType:rarity,ilvl,corrupted,...mods,
   properties:quality?[{name:'品质',type:6,values:[['+'+quality+'%',1]]}]:[]};
  if(x.levelReq!==undefined){
   check(Number.isInteger(x.levelReq)&&x.levelReq>=1&&x.levelReq<=100,'请核对装备需求等级。');
   item.requirements=[{name:'等级',values:[[String(x.levelReq),0]]}]
  }
  return {slot,base,count,item}
 })
}
function fromOffer(it){
 const m=it.material;
 check(m&&Array.isArray(m.counts)&&m.counts.length===groups.length&&m.counts.every(n=>Number.isInteger(n)&&n>=0)&&
  m.counts.reduce((s,n)=>s+n,0)===it.mods.length&&Number.isInteger(m.ilvl)&&Number.isInteger(m.rarity)&&Number.isInteger(m.quality)&&
  /^[0-9a-f]{64}$/.test(it.fingerprint),'市集缺少完整装备字段，请更新扩展后重新联查。');
 let i=0;
 const x={slot:it.slot,name:it.name,base:it.base,quality:m.quality,ilvl:m.ilvl,rarity:m.rarity,corrupted:m.corrupted};
 // Preserve the listing's explicit level gate through the isolated import.
 // Inferring it from ilvl or the base alone would misreport some rare items.
 const {level}=require('./transition-core.js').requirements(it.req);
 if(level)x.levelReq=level;
 groups.forEach((g,k)=>{if(m.counts[k])x[g]=it.mods.slice(i,i+=m.counts[k])});
 return x
}
const offers=new WeakMap();
function remember(card,result,hash){
 if(!result.items)return;
 const entries=new Map();
 offers.set(card,entries);
 for(const option of [result,...(result.alternatives||[])]){
  if(!option.items?.length)continue;
  try{
   const items=option.items.map(fromOffer);
   validate(items);
   const key=crypto.randomUUID();
   const tier=['低预算','性价比','长期'].includes(option.tier)?option.tier:'备选';
   entries.set(key,{items,hash,tier,paid:{...option.paid},time:Date.now()});
   option.gearKey=key
  }catch(e){
   if(!e.publicMessage)throw e;
   option.gearError=e.publicMessage
  }finally{for(const it of option.items)delete it.material}
 }
}
function recall(card,key){
 const x=offers.get(card)?.get(key);
 check(x&&x.hash===card?.archive?.hash&&!card.failed&&Date.now()-x.time<15*60*1000,'市集方案已过期或角色已更换，请重新联查。');
 return x
}
function extract(xml,planned){
 const items=new Map(),bindings=new Map();
 for(const m of xml.matchAll(/<Item\s+id="(\d+)"[^>]*>([\s\S]*?)<\/Item>/g))items.set(m[1],m[2].trim());
 for(const m of xml.matchAll(/<Slot name="([^"]+)" itemId="(\d+)"\/>/g))bindings.set(m[1],m[2]);
 return planned.map(({slot,base,count,item})=>{
  const raw=items.get(bindings.get(slots[slot]))?.replaceAll('&apos;',"'").replaceAll('&quot;','"').replaceAll('&amp;','&');
  const error='「'+base+'」的底材或词缀无法完整转换，已停止整套试算。';
  check(raw&&!/[<>]/.test(raw),error);
  const lines=raw.split(/\r?\n/),start=lines.findIndex(l=>/^Implicits: \d+$/.test(l));
  const mods=lines.slice(start+1).filter(l=>!['Corrupted','Mirrored'].includes(l));
  check(start>=2&&mods.length===count&&!mods.some(l=>/[\u3400-\u9fff]/.test(l)),error);
  const quality=Number(raw.match(/^Quality: (\d+)$/m)?.[1]??0);
  check(quality===(item.properties[0]?Number(item.properties[0].values[0][0].slice(1,-1)):0),error);
  if(item.requirements)check(raw.match(/^LevelReq: (\d+)$/m)?.[1]===item.requirements[0].values[0][0],error);
  return {slot:slots[slot],raw,count,quality}
 })
}
async function translate(items){
 const planned=validate(items);
 // Translate just the requested items in an isolated converter invocation.
 // Discard the carrier class, placeholder skill and all other output.
 const w=require('./wegame-pob.cjs');
 const source=w.bundle({level:81,class_name:'Ranger'},planned.map(x=>x.item),[{baseType:'Spark',typeLine:'Spark',properties:[{name:'等级',values:[['17',0]]}]}],{hashes:[]},'[]');
 const result=await w.convert(source);
 const equipment=extract(require('./pob.cjs').decode(result.code).xml,planned);
 return {equipment,summary:planned.map(({slot,base,count,item})=>({slot,base,count,name:item.name}))}
}
module.exports={validate,extract,translate,remember,recall,fromOffer,slots};

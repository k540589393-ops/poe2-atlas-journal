'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const slots={Helm:'Helmet',BodyArmour:'Body Armour',Gloves:'Gloves',Boots:'Boots',Offhand:'Weapon 2'};
const types={Desert:'沙漠',Glacial:'冰川',Storm:'风暴',Iron:'钢铁',Body:'身躯',Mind:'心灵',Robust:'健壮',Adept:'行家',Resolve:'坚毅'};
const ranks={'Lesser ':'次级','':'','Greater ':'高级','Perfect ':'完美'};
const names=new Map();
for(const [t,label] of Object.entries(types))for(const [prefix,zh] of Object.entries(ranks))names.set(prefix+t+' Rune',zh+label+'符文');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
function catalogue(level){
 // Read only the fixed upstream armour entries. Never evaluate Lua here.
 const file=path.join(require('./home.cjs'),'engines/pob26/src/Data/ModRunes.lua');
 if(!fs.existsSync(file))return [];
 const bytes=fs.readFileSync(file);
 if(crypto.createHash('sha256').update(bytes).digest('hex')!=='fe76a92022c678e75fd1f66ebab123e4d3530e7e6149979aa4fb9779be2ad20d')return [];
 const result=[];
 for(const [,id,block] of bytes.toString().matchAll(/^\t\["([^"]+ Rune)"\] = \{([\s\S]*?)\n\t\},/gm)){
  if(!names.has(id))continue;
  const a=block.split('["armour"] = {')[1]?.split('\n\t\t},')[0]||'';
  const req=Number(a.match(/levelReq = (\d+)/)?.[1]),line=a.match(/localMod = \w+,\s+"([^"]+)"/)?.[1];
  if(!line||!(req<=level))continue;
  const effect=line.replace('to Fire Resistance','火抗').replace('to Cold Resistance','冰抗').replace('to Lightning Resistance','电抗')
   .replace('increased Armour, Evasion and Energy Shield','本件护甲、闪避和能量护盾提高').replace('to maximum Life','生命上限').replace('to maximum Mana','魔力上限')
   .replace('to Strength','力量').replace('to Dexterity','敏捷').replace('to Intelligence','智慧');
  result.push({id,name:names.get(id),effect,req})
 }
 return result
}
function inspect(source,xml){
 const options=catalogue(source.role.level),sockets=[];
 if(!options.length)return {options,sockets};
 const raw=new Map(Array.from(xml.matchAll(/<Item\s+id="(\d+)"[^>]*>([\s\S]*?)<\/Item>/g),x=>[x[1],x[2]]));
 const map=new Map(Array.from(xml.matchAll(/<Slot name="([^"]+)" itemId="(\d+)"\/>/g),x=>[x[1],x[2]]));
 for(const g of source.equipments){
  const slot=g.inventoryId,holes=g.sockets,runes=g.socketedItems||[];
  if(!Object.hasOwn(slots,slot)||![0,1,2].includes(g.frameType)||g.corrupted||g.doubleCorrupted||g.sanctified||g.mirrored||
    !Array.isArray(holes)||!holes.length||holes.length>3||holes.some(x=>x?.type!=='rune')||!Array.isArray(runes))continue;
  if(slot==='Offhand'&&!/盾|法器/.test(g.properties?.[0]?.name||''))continue;
  const item=raw.get(map.get(slots[slot]))||'';
  const count=item.match(/^Sockets: ([S ]+)$/m)?.[1].trim().split(/\s+/).length;
  const listed=Array.from(item.matchAll(/^Rune: (.+)$/gm),m=>m[1].trim());
  if(count!==holes.length||listed.length>count||runes.length!==listed.filter(x=>x!=='None').length)continue;
  const local=holes.map((_,i)=>{
   const old=runes.filter(x=>x.socket===i);
   if(old.length>1)return null;
   const from=listed[i]||'None';
   if(old.length?(!names.has(from)||names.get(from)!==(old[0].typeLine||old[0].baseType)):from!=='None')return null;
   return {slot,index:i+1,from,label:names.get(from)||'空孔'}
  });
  if(local.every(Boolean)&&runes.every(x=>Number.isInteger(x.socket)&&x.socket>=0&&x.socket<count))sockets.push(...local)
 }
 return {options,sockets}
}
function plan(list,menu,blocked=[]){
 check(Array.isArray(list)&&list.length>0&&list.length<=6,'一次只试算 1 至 6 个防具符文孔。');
 const seen=new Set();
 return list.map(x=>{
  check(x&&typeof x==='object'&&Object.keys(x).every(k=>['slot','index','from','to'].includes(k))&&Object.hasOwn(slots,x.slot)&&
   typeof x.slot==='string'&&Number.isInteger(x.index)&&x.index>=1&&x.index<=3&&(x.from==='None'||names.has(x.from))&&names.has(x.to)&&x.from!==x.to,
   '符文参数不正确，请核对部位、孔位和改动前后的符文。');
  const id=x.slot+'/'+x.index;
  check(!blocked.includes(x.slot)&&!seen.has(id),'不能在已锁定、同时更换的装备或同一个孔重复试算符文。');
  seen.add(id);
  if(menu)check(menu.sockets.some(s=>s.slot===x.slot&&s.index===x.index&&s.from===x.from)&&menu.options.some(o=>o.id===x.to),'符文与本次转换的装备、等级或插槽不符。');
  return {...x,slot:slots[x.slot]}
 })
}
function validate(request,response){
 if(!request.runes)return;
 const err=/^rune(\d+)$/.exec(response?.error||'');
 if(err)check(false,'第 '+err[1]+' 项符文与引擎里的部位、等级、原符文或孔位不符，已停止试算。');
 if(!response?.ok)return;
 const a=response.result?.runes;
 check(Array.isArray(a)&&a.length===request.runes.length&&a.every((r,i)=>['slot','index','from','to'].every(k=>r[k]===request.runes[i][k])),'符文结果未通过核验，请更新计算组件。')
}
module.exports={slots,names,catalogue,inspect,plan,validate};

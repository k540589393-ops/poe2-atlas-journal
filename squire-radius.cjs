'use strict';
// Numeric membership from PoB2's nodesInRadius, not rounded map coordinates.
// Restrict the adapter to the effects understood by the companion model.
const graph=require('./passive-core.js');
const data=require('./jewel-radii.json');
const {jewelSlots}=require('./squire-jewels.cjs');
const compact=x=>typeof x==='string'?x.replace(/\s+/g,'').toLowerCase():'';
const area=j=>!!j?.radius||/失落的(?:蓝玉|红玉|绿玉)/.test(j?.base)||
 Array.isArray(j?.mods)&&j.mods.some(s=>/范围内|范围中|范围升级|半径|周围.{0,6}天赋|插槽附近|withinradius|inradius/.test(compact(s)));
const fields=[
 ['minionSpeed',/^召唤生物的攻击和施法速度提高(\d{1,2})%$/,'召唤生物攻击和施法速度'],
 ['minionCrit',/^召唤生物的暴击率提高(\d{1,2})%$/,'召唤生物暴击率'],
 ['presence',/^在场范围提高(\d{1,2})%$/,'在场范围']
];
function coverage(p,sources){
 const jewels=Array.isArray(p.jewels)?p.jewels:[];
 const affected=jewels.filter(area);
 if(affected.length!==1||!['knight','骑士','duelist2'].includes(compact(p.role))||
    graph.version!=='1.0.0 preview'||data.tree!=='1_0')return null;
 const j=affected[0],slot=j.slot,socket=jewelSlots[slot],bands=data.slots[socket];
 if(!Number.isInteger(slot)||!bands||!sources.has(socket)||sources.get(socket)!=='tree'||
    graph.lookup(socket,p.role)?.kind!=='socket'||jewels.filter(x=>x?.slot===slot).length!==1||
    j.base!=='失落的蓝玉'||!Array.isArray(j.mods)||j.mods.length<3||j.mods.length>5||
    j.radius!=null&&j.radius!==1092)return null;
 const lines=j.mods.map(compact);
 if(!lines.includes('将范围升级为大型')||!lines.includes('范围内的小型天赋效果降低25%')||new Set(lines).size!==lines.length)return null;
 const perNode={};
 for(const line of lines){
  if(line==='将范围升级为大型'||line==='范围内的小型天赋效果降低25%')continue;
  const effect=/^范围内的核心天赋同时提供(.+)$/.exec(line)?.[1];
  const entry=fields.find(([,pattern])=>pattern.test(effect));
  if(!entry||Object.hasOwn(perNode,entry[0]))return null;
  const n=Number(entry[1].exec(effect)[1]);
  if(!n)return null;
  perNode[entry[0]]=n
 }
 const notables=[],small=[],smallArea=[],notableArea=[];
 for(const id of bands.flat()){
  const node=graph.lookup(id,p.role);
  if(!node&&!sources.has(id))continue;
  if(!node||!['normal','notable'].includes(node.kind)||node.ascendancy||node.attribute)return null;
  const notable=node.kind==='notable';
  (notable?notableArea:smallArea).push(id);
  if(!sources.has(id))continue;
  if(node.locked||p.talents?.overrides?.[id])return null;
  (notable?notables:small).push({id,name:node.name})
 }
 const gains=Object.fromEntries(Object.entries(perNode).map(([k,n])=>[k,n*notables.length]));
 return {slot,socket,radius:1092,notables,small,smallArea,notableArea,perNode,gains,reduced:25}
}
function apply(r){
 const x=r.radius;
 if(!x)return;
 const totals=[];
 for(const [key,,label] of fields){
  const value=x.gains[key];
  if(!value)continue;
  if(key==='presence')r.presence+=value;
  else r.mods[key]+=value;
  const stat=label+'提高 '+value+'%';
  totals.push(stat);
  r.contributions.push({id:x.socket,name:'失落的蓝玉',source:'jewel',key,value,stat:stat+'（'+x.notables.length+' × '+x.perNode[key]+'%）'})
 }
 r.limits.push('PoB2 0.28.0 大型范围 · 孔 '+x.slot+'，覆盖 '+x.notables.length+' 个核心天赋'+
  (x.notables.length?'（'+x.notables.map(n=>n.name).join('、')+'）':'')+'、'+x.small.length+' 个小天赋。'+
  (totals.length?totals.join('，')+'。':'')+'已识别的小天赋数值降低 25%，按单条截断。在场范围不折算为伤害或覆盖率，范围内新增核心天赋需另验。')
}
const scaled=(x,id,n)=>x?.smallArea.includes(id)?Math.trunc(n*0.75):n;
module.exports={coverage,area,apply,scaled};

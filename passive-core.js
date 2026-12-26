'use strict';
// Classic browser script after passive-tree.js, or a standalone CommonJS module.
const passiveCore=(()=>{
 const tree=typeof module!=='undefined'&&module.exports?require('./passive-tree.js'):passiveTree;
 const quest=typeof module!=='undefined'&&module.exports?require('./campaign.js'):typeof campaign!=='undefined'?campaign:null;
 const rows=new Map(tree.nodes.map(r=>[r[0],r])),roles=new Map(),asc=new Map();
 const starts=tree.nodes.filter(r=>r[4]==='start');
 const norm=x=>typeof x==='string'?x.trim().toLowerCase().replace(/[\s_-]/g,''):'';
 const number=x=>typeof x==='string'&&/^\d{1,5}$/.test(x)?Number(x):Number.isSafeInteger(x)&&x>0&&x<=65535?x:0;
 tree.classes.forEach((c,i)=>{
  const start=starts.find(r=>r[9].includes(i))[0];
  for(const alias of [c.name,c.zh])roles.set(norm(alias),{c,start});
  for(const [key,en,zh] of c.asc){
   asc.set(key,zh);
   for(const alias of [key,en,zh])roles.set(norm(alias),{c,start,asc:key})
  }
 });
 const ordinary=r=>r&&!r[10]&&r[4]!=='start'&&r[4]!=='ascendancy';
 function view(row,role){
  if(!row)return null;
  const [id,,,,kind,x,y,,a,,locked,attribute]=row;
  const [name,en,stats]=tree.overrides[role?.c.overrides[id]]||row.slice(1,4);
  return {id,name,en,stats:stats.slice(),kind,ascendancy:asc.get(a)||'',x,y,locked:!!locked,attribute:!!attribute}
 }
 function lookup(id,role=''){return view(rows.get(number(id)),roles.get(norm(role)))}
 function neighbors(id,role=''){
  const r=rows.get(number(id)),who=roles.get(norm(role));
  if(!ordinary(r)&&(!who||r?.[0]!==who.start))return [];
  return r[7].map(k=>rows.get(k)).filter(ordinary).map(n=>view(n,who))
 }
 function search(query,limit=20,role=''){
  const aliases={召唤物:'召唤生物',随从:'召唤生物',电抗:'闪电抗性',火抗:'火焰抗性',冰抗:'冰霜抗性',混抗:'混沌抗性',攻速:'攻击速度',施速:'施法速度',血量:'生命',暴伤:'暴击伤害',爆伤:'暴击伤害'};
  const raw=typeof query==='number'?String(query):norm(query);
  const term=Object.hasOwn(aliases,raw)?aliases[raw]:raw.replace(/召唤物|随从/g,'召唤生物');
  if(!term||term.length>120)return [];
  const who=roles.get(norm(role)),matches=[];
  for(const row of tree.nodes){
   if(!ordinary(row))continue;
   const n=view(row,who),zh=norm(n.name),en=norm(n.en);
   const score=String(n.id)===term?0:term===zh||term===en?1:zh.includes(term)||en.includes(term)?2:
    n.stats.some(s=>norm(s).includes(term))?3:4;
   if(score<4)matches.push({n,score})
  }
  return matches.sort((a,b)=>a.score-b.score||Number(a.n.kind==='normal')-Number(b.n.kind==='normal')||a.n.id-b.n.id)
   .slice(0,Math.min(100,Math.max(0,Number.isInteger(limit)?limit:20))).map(x=>x.n)
 }
 function route(allocatedIds,targetId,role=''){
  const ids=new Set((Array.isArray(allocatedIds)?allocatedIds:[]).map(number).filter(id=>id&&!quest?.known(id)));
  const unknown=[...ids].filter(k=>!rows.has(k)),target=rows.get(number(targetId)),who=roles.get(norm(role));
  const error=reason=>({ok:false,reason,points:null,path:[],from:null,unknown});
  if(!target)return error('未在当前版本找到目标节点');
  if(!ordinary(target))return error('职业起点、升华与特殊解锁节点不能作为普通天赋目标');
  const explicit=starts.filter(r=>ids.has(r[0]));
  if(explicit.length>1||explicit.some(r=>who&&r[0]!==who.start))return error('已点起点与职业信息不一致');
  // If the class is absent, only a unique adjacent start can establish a
  // connection. Sharing a start does not imply a particular class override.
  const inferred=!role&&!explicit.length?starts.filter(r=>r[7].some(k=>ids.has(k))):[];
  const start=who?.start||explicit[0]?.[0]||(inferred.length===1?inferred[0][0]:null);
  const paid=[...ids].filter(k=>ordinary(rows.get(k)));
  if(!start)return error('请先确认基础职业或升华，才能确定天赋起点');
  // Only allocated nodes joined to this start are legal free origins. A remote
  // jewel, anointment or special node must never join two branches for free.
  const queue=[start],parent=new Map([[start,null]]);
  for(const id of queue)for(const k of rows.get(id)[7]){
   if(ids.has(k)&&ordinary(rows.get(k))&&!parent.has(k)){parent.set(k,null);queue.push(k)}
  }
  const ignored=paid.filter(k=>!parent.has(k));
  if(ids.has(target[0])&&ignored.includes(target[0]))return error('目标在已点列表中，但与职业起点的连接无法核实');
  const notes=[];
  if(!who)notes.push('按起点连接试算，职业专属词条待核对');
  if(unknown.length)notes.push(unknown.length+' 个节点未识别');
  if(ignored.length)notes.push(ignored.length+' 个已点节点未连通');
  // Breadth-first traversal from every confirmed allocation. No class start
  // may be traversed, including the other five starts and the virtual root.
  for(const id of queue){
   if(parent.has(target[0]))break;
   for(const k of rows.get(id)[7]){
    if(parent.has(k)||ids.has(k)||!ordinary(rows.get(k)))continue;
    parent.set(k,id);queue.push(k)
   }
  }
  if(!parent.has(target[0]))return error('当前普通天赋树中没有可核实的连接路径');
  const path=[];let id=target[0];
  while(parent.get(id)!==null){path.push(view(rows.get(id),who));id=parent.get(id)}
  path.reverse();
  if(!path.length)notes.unshift('已点亮目标');
  if(unknown.length||ignored.length)notes.push('仅按已核实的连接试算');
  return {ok:true,reason:notes.join('，'),points:path.length,path,from:view(rows.get(id),who),unknown}
 }
 return {version:tree.version,lookup,search,neighbors,route,quest}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=passiveCore;

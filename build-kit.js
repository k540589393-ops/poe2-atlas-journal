'use strict';
// Shared by the guide, calculator and AI. The model may only choose a route
// that can be reproduced from the character snapshot and local graph.
const buildKit=(()=>{
 const node=typeof module!=='undefined';
 const graph=node?require('./passive-core.js'):passiveCore;
 const equipment=node?require('./transition-core.js'):transitionCore;
 const modes={improve:'优化现有 BD',idea:'按想法配装',convert:'用现装转型'};
 const integer=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max?v:null;
 function strategy(p,input={}){
  const x=input&&typeof input==='object'?input:{},gear=equipment.analyze(p,x);
  return {mode:Object.hasOwn(modes,x.mode)?x.mode:'improve',target:gear.target,weaponSet:gear.weaponSet,locked:gear.locked,
   budget:gear.budget,available:integer(x.available,150),goalNode:integer(x.goalNode,65535)||null}
 }
 function allocated(t,set='auto'){
  if(!t||!Array.isArray(t.allocated))return [];
  const a=new Set(t.set1||[]),b=new Set(t.set2||[]);
  return [...new Set([...t.allocated,...a,...b])].filter(id=>a.has(id)===b.has(id)||(set==='1'&&a.has(id))||(set==='2'&&b.has(id)))
 }
 function summary(p,selection){
  const tree=p.talents,role=p.role||'',ids=allocated(tree,selection);
  const points={str:0,dex:0,int:0},notables=[],unknown=[];
  for(const id of ids){
   const n=graph.lookup(id,role);
   if(!n){if(!graph.quest?.known(id))unknown.push(id);continue}
   if(['notable','keystone','ascendancy','socket'].includes(n.kind)||tree.names?.[id]){
    const name=tree.names?.[id]||n.name;
    notables.push({id,name,kind:n.kind,stats:name===n.name?n.stats.slice(0,3):[]})
   }
   for(const k of Object.keys(points))if(tree.overrides?.[id]?.[k]===5)points[k]+=5
  }
  return {ids,unknown,points,notables,version:graph.version,stale:!!tree?.stale}
 }
 function route(p,ids,target){
  if(!ids.length||p.talents?.stale)return {ok:false,points:null,path:[],reason:p.talents?.stale?'天赋读取失败，旧记录仅供查看。请重新同步。':'没有已点记录，暂时无法计算连线。'};
  return graph.route(ids,target,p.role||'')
 }
 function candidates(p,s,sel,hint=''){
  if(!s.ids.length||s.stale)return [];
  const known=new Set(s.ids),seen=new Set(s.ids),options=[];
  const keywords=[...new Set(hint.match(/双手|单手|剑|弩|弓|法杖|长杖|投射物|陷阱|闪电|冰霜|火焰|元素|物理|混沌|感电|暴击|点燃|冻结|召唤|随从|近战|格挡|护甲|闪避|护盾|命中|生命|魔力|抗性|速度|中毒|流血|持续伤害|法术|攻击|重击|弩炮|流派|图腾|能量|精魂/g)||[])];
  const frontier=s.ids.filter(id=>!['ascendancy','start'].includes(graph.lookup(id,p.role)?.kind)).map(id=>[id,0]);
  for(let i=0;i<frontier.length&&seen.size<2600;i++){
   const [id,dist]=frontier[i];if(dist>=7)continue;
   for(const x of graph.neighbors(id,p.role||'')){
    if(seen.has(x.id)||['start','ascendancy'].includes(x.kind))continue;
    seen.add(x.id);frontier.push([x.id,dist+1]);
    if(['notable','keystone'].includes(x.kind)){
     const content=x.name+(x.stats||[]).join(' ');
     const match=keywords.filter(w=>content.includes(w)).length;
     options.push({id:x.id,d:dist+1,score:match*4-dist})
    }
   }
  }
  const ordered=[sel.goalNode,...options.slice(0,7).map(n=>n.id),...options.sort((a,b)=>b.score-a.score).map(n=>n.id)];
  const result=[];
  for(const id of new Set(ordered)){
   if(!id||known.has(id))continue;
   if(result.length>=24)break;
   const n=graph.lookup(id,p.role);if(!n)continue;
   const r=route(p,s.ids,id);
   if(!r.ok||!r.points||(r.points>18&&id!==sel.goalNode))continue;
   result.push({id,name:n.name,stats:n.stats.slice(0,4),points:r.points,selected:id===sel.goalNode})
  }
  return result
 }
 function treeFacts(p,sel,hint){
  const x=summary(p,sel.weaponSet);
  return {version:x.version,scope:sel.weaponSet,count:x.ids.length,unknown:x.unknown.length,stale:x.stale,attributeBonus:x.points,
   allocated:x.notables,candidates:candidates(p,x,sel,hint),available:sel.available,goal:sel.goalNode?graph.lookup(sel.goalNode,p.role)?.name||null:null}
 }
 function chain(p,sel,steps){
  const ids=allocated(p.talents,sel.weaponSet),result=[];
  let total=0;
  for(const row of steps){
   if(ids.includes(row.id))continue;
   const next=route(p,ids,row.id);if(!next.ok||!next.path.length)continue;
   total+=next.points;
   result.push({...next,id:row.id,reason:row.reason,total,left:sel.available==null?null:sel.available-total});
   ids.push(...next.path.map(n=>n.id))
  }
  return result
 }
 return {modes,strategy,allocated,summary,route,candidates,treeFacts,chain}
})();
if(typeof module!=='undefined')module.exports=buildKit;

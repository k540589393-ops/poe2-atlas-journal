'use strict';
// Common, additive damage paths only. Topology and Knight-specific names
// come from passive-core. Visible plans are re-read through passiveFacts.
const graph=require('./passive-core.js');
const {allocated}=require('./build-kit.js');
const {passiveFacts}=require('./squire-passives.cjs');
const {plan}=require('./pob-steps.cjs');
const radius=require('./squire-radius.cjs');
const depth=6;
const round=n=>Math.round(n*100000)/100000;
const check=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const name=x=>String(x||'').replace(/\s+/g,'').toLowerCase();
const ids=r=>r.nodes.map(n=>n.id);
const order=(a,b)=>b.min-a.min||b.max-a.max||a.points-b.points||a.travel.length-b.travel.length;
const role='Knight',start=50986;
// PoB2 0.28.0 (e149e23) TreeData/1_0 vs bundled 1.0 preview. The
// preview-only edge is not a valid bridge. Never add the converse edge
// missing from the preview either. Revisit both if the graph is updated.
function neighbors(id){
 return graph.neighbors(id,role).filter(n=>!(id===37084&&n.id===58815||id===58815&&n.id===37084))
}
const harmless=/^(?:生命偷取量|当你的伙伴在场时，伤害|有友军在场时，你的攻击伤害|攻击伤害|法术伤害|伤害|召唤生物的生命上限|伙伴的生命上限)提高\s*\d+%$|^召唤生物的?复活速度加快\s*\d+%$|^召唤生物有\s*\+\d+%\s*元素抗性$/;
function step(node,allowNotable,coverage){
 // Bringer of Order adds unconditional minion damage. Restless Dead
 // grants revival speed only and is permitted solely as a paid detour.
 if(node.locked||node.ascendancy||node.attribute||!node.stats.length||coverage?.notableArea.includes(node.id)||
    !(node.kind==='normal'||allowNotable&&node.kind==='notable'&&[48565,38972].includes(node.id)))return null;
 let minion=0,ally=0;
 for(const text of node.stats){
  const m=/^(?:伙伴|召唤生物)的伤害提高\s*(\d+)%$/.exec(text)||/^Companions deal (\d+)% increased Damage$/.exec(text);
  const a=/^在场的友军造成的伤害提高\s*(\d+)%$/.exec(text);
  if(m)minion+=radius.scaled(coverage,node.id,Number(m[1]));
  else if(a)ally+=radius.scaled(coverage,node.id,Number(a[1]));
  else if(!harmless.test(text))return null
 }
 const {id,kind,name,stats}=node;
 return {minion,ally,node:{id,kind,name,stats:coverage?.smallArea.includes(id)?
   [...stats,'蓝玉使小天赋效果降低 25%，计入伤害提高 '+(minion+ally)+'%']:stats,step:minion||ally?'damage':'travel'}}
}
function foundation(p,c){
 const t=p.talents;
 if(c.tree.stale||c.tree.unknown.length||!['knight','duelist2','骑士'].includes(name(p.role))||
    graph.version!=='1.0.0 preview'||c.tree.version!==graph.version||!Array.isArray(t?.allocated)||
    c.tree.set!==(String(c.set||'auto')))
  return {reason:'天赋版本、已选节点或职业待核。'};
 let allowNotable=true;
 for(const j of p.jewels||[]){
  const lines=(j.mods||[]).map(name);
  if(!radius.area(j)||c.tree.radius&&c.tree.radius.slot===j.slot)continue;
  if(j.radius!==840||!lines.length||!lines.every(s=>/^范围内的核心天赋同时提供(?:力量提高[23]%|\+1%(?:火焰|冰霜|闪电)抗性上限)$/.test(s)))
   return {reason:'珠宝可能改写节点，需先确认影响范围。'};
  allowNotable=false
 }
 const oils=new Set(c.tree.anoints.map(name));
 // A known notable-only radius can never change a small node. An unknown
 // allocation cannot be used to bridge the tree or granted a second time.
 for(const item of p.gear||[])if(item?.slot==='Amulet')for(const raw of item.mods||[])for(const line of String(raw).split(/[\r\n]+/)){
  const oil=/^(?:\{enchant\}\s*)?(?:配置|Allocates)\s*(.+)$/i.exec(line.trim());
  if(oil){
   const text=oil[1].replace(/\s*[(（]enchant[)）]$/i,'').trim();
   const known=oils.has(name(text))||graph.search(text,30,role).some(n=>
    n.kind==='notable'&&name(n.en)===name(text)&&oils.has(name(n.name)));
   if(!known)allowNotable=false;
   oils.add(name(text))
  }
 }
 const lists={allocated:t.allocated.map(Number),set1:(t.set1||[]).map(Number),set2:(t.set2||[]).map(Number)};
 const specialized=new Set([...lists.set1,...lists.set2]);
 const excluded=new Set([...lists.allocated,...specialized,...Object.keys(t.names||{}).map(Number),...Object.keys(t.overrides||{}).map(Number)]);
 const shared=allocated(lists,'auto').filter(id=>!specialized.has(id));
 const eligible=new Set();
 for(const id of shared){
  if(graph.quest.known(id))continue;
  const node=graph.lookup(id,role);
  if(!node||node.kind==='start'&&id!==start)return {reason:'已点节点或职业起点与骑士天赋树冲突。'};
  if(node.ascendancy||node.locked||node.kind==='start')continue;
  if(oils.has(name(node.name))||oils.has(name(node.en)))continue;
  if(Object.hasOwn(t.overrides||{},id)){
   const attrs=Object.entries(t.overrides[id]||{});
   if(!node.attribute||attrs.length!==1||!['str','dex','int'].includes(attrs[0][0])||attrs[0][1]!==5)
    return {reason:'已点节点和属性选择存在冲突，请先核对天赋。'};
  }
  eligible.add(id)
 }
 // Check actual common connectivity. In particular, a passive only present
 // in both weapon specialisations still cannot pay for a new common link.
 const anchors=new Set([start]);
 for(const id of anchors)for(const n of neighbors(id))if(eligible.has(n.id))anchors.add(n.id);
 if([...eligible].some(id=>!anchors.has(id)))return {reason:'普通天赋未从骑士起点连通，不能借用涂油、武器专精或版本有差异的连线。'};
 return {anchors,excluded,allowNotable,oils,coverage:c.tree.radius}
}
// Each reachable component is small in the pinned tree. Enumerate subsets
// rather than permutations, keeping one legal click order for each subset.
function components({anchors,excluded,allowNotable,oils,coverage}){
 const roots=new Map(),allowed=new Map();
 const accept=n=>{
  if(excluded.has(n.id)||oils.has(name(n.name))||oils.has(name(n.en)))return false;
  if(!allowed.has(n.id))allowed.set(n.id,step(n,allowNotable,coverage));
  return !!allowed.get(n.id)
 };
 for(const id of anchors)for(const n of neighbors(id))if(accept(n)&&!roots.has(n.id))roots.set(n.id,id);
 const seen=new Set(),result=[];
 for(const id of roots.keys()){
  if(seen.has(id))continue;
  const component=new Set([id]),adjacent=new Map();
  for(const k of component){
   seen.add(k);
   const edges=neighbors(k).filter(accept).map(n=>n.id);
   for(const x of edges)component.add(x);
   adjacent.set(k,edges)
  }
  if(![...component].some(x=>allowed.get(x).node.step==='damage'))continue;
  // Structural guard for a future change to the allowed graph. With
  // ten nodes there are at most 847 nonempty subsets costing <=6.
  if(component.size>10)continue;
  const paths=[],visited=new Set();
  function visit(prefix,available){
   for(const [target,from] of available){
    const x=allowed.get(target),nodes=prefix.nodes.concat({...x.node,from});
    const key=nodes.map(n=>n.id).sort((a,b)=>a-b).join(',');
    if(visited.has(key))continue;
    visited.add(key);
    const next={nodes,minion:prefix.minion+x.minion,ally:prefix.ally+x.ally};
    // Do not spend a point on a detour without a dependent step.
    if(x.node.step==='damage'&&nodes.every(n=>n.step!=='travel'||nodes.some(k=>k.from===n.id)))paths.push(next);
    if(nodes.length===depth)continue;
    const more=new Map(available);more.delete(target);
    for(const k of adjacent.get(target))if(!more.has(k)&&!nodes.some(n=>n.id===k))more.set(k,target);
    visit(next,more)
   }
  }
  visit({nodes:[],minion:0,ally:0},new Map([...component].filter(k=>roots.has(k)).map(k=>[k,roots.get(k)])));
  if(paths.length)result.push(paths)
 }
 return result
}
// Merge disjoint branches as a bounded knapsack. Each additional passive
// costs one point, including the detours. Equal deltas are interchangeable
// in later branches; still keep distinct direct routes as alternatives.
function combine(branches){
 const seed={nodes:[],minion:0,ally:0};
 let states=new Map([['0/0/0',seed]]);
 for(const branch of branches){
  const next=new Map(states);
  for(const a of states.values())for(const b of branch){
   const n=a.nodes.length+b.nodes.length;
   if(n>depth)continue;
   const minion=a.minion+b.minion,ally=a.ally+b.ally,key=n+'/'+minion+'/'+ally;
   if(!next.has(key))next.set(key,{nodes:a.nodes.concat(b.nodes),minion,ally})
  }
  states=next
 }
 return [...states.values()].slice(1).concat(branches.flat())
}
function rank(paths,c,common){
 const weights=c.environment.weights;
 const used=weights?[weights[0]+weights[1]>0,weights[2]+weights[3]>0]:[true,true];
 const {minionDamage,allyDamage}=common.mods;
 const list=[],seen=new Set();
 for(const {nodes,minion,ally} of paths){
  const key=nodes.map(n=>n.id).sort((a,b)=>a-b).join('/');
  if(seen.has(key))continue;
  seen.add(key);
  const inside=round(100*(minion+ally)/(100+minionDamage+allyDamage));
  const outside=round(100*minion/(100+minionDamage));
  const values=[inside,outside].filter((_,i)=>used[i]),points=nodes.length;
  const min=Math.min(...values),max=Math.max(...values);
  if(!Number.isFinite(min)||!Number.isFinite(max)||max<=0)continue;
  list.push({nodes,points,inside,outside,min,max,perPoint:[round(min/points),round(max/points)],
   travel:nodes.filter(n=>n.step==='travel').map(n=>n.id),notables:nodes.filter(n=>n.kind==='notable').map(n=>n.id),
   delta:{minionDamage:minion,allyDamage:ally}})
 }
 return list.sort(order)
}
function verify(p,c,origin,r){
 const paid=new Set(origin.anchors);
 for(const {id,from} of r.nodes){
  if(paid.has(id)||!paid.has(from)||!neighbors(from).some(n=>n.id===id))return false;
  paid.add(id)
 }
 const t=p.talents,after=passiveFacts({...p,talents:{...t,allocated:t.allocated.concat(ids(r))}},c.set);
 if(after.stale||after.unknown.length)return false;
 for(const k of Object.keys(after.mods))if(k!=='ignored'&&after.mods[k]-c.tree.mods[k]!== (r.delta[k]??0))return false;
 if(['allAttributes','reducedRequirements','presence','extraCold','extraChaos'].some(k=>after[k]!==c.tree[k]))return false;
 return true
}
function passives(p,c,common,settings){
 const requested=settings.path?.join('/');
 const skipped=reason=>{
  check(!requested,'指定天赋路线当前无法核对。'+reason);
  return {routes:[],alternatives:[],selected:null,selectedPath:null,reason}
 };
 if(c.combat?.active===false)return skipped('未确认唯一启用的召唤侍从，暂不分配侍从伤害天赋。');
 const root=foundation(p,c);
 if(root.reason)return skipped(root.reason);
 const ranked=rank(combine(components(root)),c,common);
 const routes=[],alternatives=[],others=[];
 for(const r of ranked){
  const primary=!routes.some(x=>x.points===r.points);
  const spare=alternatives.some(x=>x.points===r.points);
  if(!primary&&spare&&others.length>=depth)continue;
  if(!verify(p,c,root,r))continue;
  if(primary)routes.push(r);
  else if(!spare)alternatives.push(r);
  else others.push(r)
 }
 alternatives.push(...others.slice(0,depth-alternatives.length));
 if(!routes.length)return skipped('六点范围内未找到可核实且能增加侍从伤害的普通天赋路线。');
 routes.sort((a,b)=>a.points-b.points);
 let selected;
 if(requested){
  selected=[...routes,...alternatives].find(r=>ids(r).join('/')===requested);
  check(selected,'所选天赋已不在本次可用路线中，请核对当前天赋、武器组及加点顺序。');
  check(settings.available!=null&&settings.available>=selected.points,'选择这条路线需要确认至少 '+selected.points+' 个可用普通天赋点。');
  const j=alternatives.indexOf(selected);
  if(j>=0){
   const i=routes.findIndex(x=>x.points===selected.points);
   alternatives[j]=routes[i];routes[i]=selected
  }
 }else selected=routes.filter(x=>x.points<=settings.available).sort(order)[0];
 if(selected)plan({nodes:ids(selected).map(id=>({id})),available:settings.available});
 const reason=settings.available==null?'未填写剩余点数，仅预览路线。':
  !selected?'剩余普通天赋点不足，当前最短路线需要 '+routes[0].points+' 点。':null;
 return {routes,alternatives,selected:selected?.points??null,selectedPath:selected?ids(selected):null,reason}
}
module.exports={passives,depth};

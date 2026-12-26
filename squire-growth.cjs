'use strict';
// Grow a common passive path without refunding, borrowing an anoint or
// assuming weapon-specialisation points. Only unconditional damage increases
// can enter this small search. The same filters are used for every outfit.
const graph=require('./passive-core.js');
const {allocated}=require('./build-kit.js');
const {passiveFacts}=require('./squire-passives.cjs');
const {plan}=require('./pob-steps.cjs');
const {bellData,whirlingData,supportData}=require('./bell-data.cjs');
const limits='仅试算可直接连通的普通小点，按已识别的伙伴和在场友军伤害择路，最多三点。未计过路属性、洗点或改变技能保留的节点。每级试算均指有效技能等级变化，未确认获取来源、属性需求和价格，不能当成可购买的宝石等级。';
const good=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const round=v=>Math.round(v*100000)/100000;
function config(input={}){
 const x=input??{};
 good(typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>['available','whirling','bell'].includes(k)),'请检查天赋和技能对照参数。');
 good(x.available==null||Number.isInteger(x.available)&&x.available>=0&&x.available<=150,'可用普通天赋应为 0 至 150 的整数。');
 for(const k of ['whirling','bell'])good(x[k]==null||Number.isInteger(x[k])&&x[k]>=0&&x[k]<=5,'技能试算只接受 0 至 5 级的额外有效等级。');
 return {available:x.available??null,whirling:x.whirling??0,bell:x.bell??0}
}
const skipped=reason=>({routes:[],selected:null,reason});
function passives(p,c,common,settings){
 if(c.tree.stale||c.tree.unknown.length)return skipped('天赋版本、已选节点或职业待核。');
 if(p.jewels?.some(j=>(j.radius||j.mods?.some(m=>/范围内|within radius/i.test(m)))&&
   (!j.mods?.length||j.mods.some(m=>!/^范围内的核心天赋同时提供/.test(m)))))
  return skipped('珠宝可能改写小点，需先确认影响范围。');
 const base=allocated(p.talents,'auto').map(Number),role=p.role,excluded=new Set(
  [p.talents.allocated,p.talents.set1,p.talents.set2].flatMap(x=>x||[]).map(Number));
 const possible=new Map();
 const visit=(options,from,id)=>{
  if(excluded.has(id)||options.has(id))return;
  const node=graph.lookup(id,role);
  if(!node||node.kind!=='normal'||node.attribute||node.locked||node.ascendancy||!node.stats.length)return;
  const lines=node.stats.filter(s=>/^(?:伙伴的伤害|召唤生物的伤害|在场的友军造成的伤害)提高\s*\d+%$|^Companions deal \d+% increased Damage$/.test(s));
  if(!lines.length||node.stats.some(s=>!lines.includes(s)&&
   !/^(?:生命偷取量|当你的伙伴在场时，伤害|有友军在场时，你的攻击伤害|攻击伤害|伤害)提高\s*\d+%$/.test(s)))return;
  options.set(id,{id,from,name:node.name,stats:node.stats})
 };
 // Reuse the graph's rooted traversal, including class overrides, before
 // taking even a one-point detour. A disconnected node cannot anchor a path.
 for(const id of base)for(const n of graph.neighbors(id,role))visit(possible,id,n.id);
 for(const id of possible.keys()){
  const r=graph.route(base,id,role);
  if(!r.ok||r.points!==1||r.reason)possible.delete(id);
  else possible.get(id).from=r.from.id
 }
 const best=[],seen=new Set(),weights=c.environment.weights;
 const choices=weights?[weights[0]+weights[1]>0,weights[2]+weights[3]>0]:[true,true];
 const score=(left,right,inside)=>{
  const x=left.minionDamage+(inside?left.allyDamage:0),y=right.minionDamage+(inside?right.allyDamage:0);
  return round(100*(y-x)/(100+x))
 };
 function follow(path,options){
  for(const node of options.values()){
   const nodes=[...path,node],ids=nodes.map(t=>t.id);
   const key=ids.slice().sort((a,b)=>a-b).join('/');
   if(seen.has(key))continue;
   seen.add(key);
   const next=passiveFacts({...p,talents:{...p.talents,allocated:[...p.talents.allocated,...ids]}},c.set);
   const delta={};
   for(const k of ['minionDamage','allyDamage'])delta[k]=next.mods[k]-c.tree.mods[k];
   if(delta.minionDamage+delta.allyDamage<=0||next.unknown.length)continue;
   const post={...common.mods};
   for(const k of Object.keys(delta))post[k]+=delta[k];
   const both=[score(common.mods,post,true),score(common.mods,post,false)];
   const used=both.filter((_,i)=>choices[i]);
   if(!used.length||!used.every(Number.isFinite)||Math.max(...used)<=0)continue;
   const min=Math.min(...used),max=Math.max(...used),old=best[nodes.length-1];
   if(!old||min>old.min||min===old.min&&max>old.max)
    best[nodes.length-1]={nodes,points:nodes.length,delta,min,max,inside:both[0],outside:both[1]};
   if(nodes.length>=3)continue;
   const fresh=new Map(options);
   fresh.delete(node.id);
   for(const n of graph.neighbors(node.id,role)){
    if(ids.includes(n.id)||fresh.has(n.id))continue;
    visit(fresh,node.id,n.id)
   }
   follow(nodes,fresh)
  }
 }
 follow([],new Map(possible));
 const routes=best.filter(Boolean);
 if(!routes.length)return skipped('当前连接附近未找到可直接验证的伙伴伤害小点。');
 const approved=routes.filter(x=>x.points<=settings.available);
 const selected=approved.sort((a,b)=>b.min-a.min||b.max-a.max||a.points-b.points)[0];
 if(selected)plan({nodes:selected.nodes.map(({id})=>({id})),available:settings.available});
 return {routes,selected:selected?.points??null,reason:settings.available==null?'未填写剩余点数，仅预览路线。':null}
}
function skills(c){
 const {whirling:w,bell:b,supports:s}=c.combat;
 const next=[],selected=[],unavailable=[];
 for(const [key,name,gem,read,keys] of [['whirling','旋风击',w,whirlingData,['attackPct']],['bell','风雷钟',b,bellData,['impactPct','shockwavePct']]]){
  const extra=c.growth[key],observed=c.staff?.current?.observed?.[key];
  const base=gem&&(observed?read(observed):gem);
  if(!base){
   if(extra)unavailable.push(name+'尚未确认启用或缺少当前等级。');
   continue
  }
  const step=n=>{
   const goal=read(base.level+n);
   return {name,level:base.level,next:goal.level,observed:!!observed,
    segments:keys.map(k=>({key:k,from:base[k],to:goal[k],gain:round((goal[k]/base[k]-1)*100)}))}
  };
  if(base.level<40)next.push(step(1));
  if(extra&&base.level+extra>40)unavailable.push(name+'试算等级超过 40 级，超出数据范围。');
  else if(extra)selected.push(step(extra))
 }
 const {feedingFrenzy:f,vorana:v,elementalArmament:e}=supportData;
 const supports=s?[
  {name:'元素军械 II',seen:s.elemental,more:e.elementalAttackMorePct,scope:'仅攻击的元素部分'},
  {name:'沃拉娜的围城',seen:s.vorana,more:v.isolatedHitMorePct,scope:'仅孤立目标的击中'},
  {name:'狂噬 II',seen:s.feeding,more:f.minionDamageMorePct,scope:'召唤伤害，侍从承伤同时总增 '+f.minionTakenMorePct+'%'}
 ]:[];
 return {next,selected,unavailable,supports,rotation:b&&w?[0,1,2].map(count=>({count,more:20*count})):null}
}
function review(p,c,common){
 const settings=c.growth;
 const route=passives(p,c,common,settings);
 const pick=route.routes.find(x=>x.points===route.selected);
 return {settings,...route,skills:skills(c),limits,delta:pick?.delta??null}
}
module.exports={config,review};

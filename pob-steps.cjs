'use strict';
const graph=require('./passive-core.js');
const attributes={str:'Strength',dex:'Dexterity',int:'Intelligence'};
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
function plan(v){
 check(fields(v,['available','nodes'])&&Array.isArray(v.nodes)&&v.nodes.length>0&&v.nodes.length<=30,'请指定 1 至 30 个新增普通天赋节点。');
 check(Number.isInteger(v.available)&&v.available>=0&&v.available<=150,'请填写游戏中确认的可用普通天赋点。');
 check(v.available>=v.nodes.length,'这条路线还缺 '+(v.nodes.length-v.available)+' 个普通天赋点。');
 const seen=new Set();
 const nodes=v.nodes.map(x=>{
  check(fields(x,['id','attribute'])&&Number.isInteger(x.id)&&!seen.has(x.id),'天赋节点格式错误或重复。');
  seen.add(x.id);
  const node=graph.lookup(x.id);
  check(node&&!node.locked&&['normal','notable','keystone','socket'].includes(node.kind),'节点 #'+x.id+' 不属于可核对的普通天赋。');
  check(node.attribute?typeof x.attribute==='string'&&Object.hasOwn(attributes,x.attribute):x.attribute===undefined,'请核对节点 #'+x.id+' 的力敏智选择。');
  return node.attribute?{id:x.id,attribute:attributes[x.attribute]}:{id:x.id}
 });
 return {available:v.available,nodes}
}
function validate(request,response){
 const p=request.passives;
 if(!p)return;
 const issue=/^(path|attr)(\d+)$/.exec(response?.error||'');
 if(issue){
  const n=p.nodes[Number(issue[2])-1];
  check(false,'节点 #'+n?.id+(issue[1]==='path'?' 无法逐点连通，可能已点亮、需要特殊解锁或跨越武器专精。':' 的属性选择未生效。')+'请在天赋路线页核对。')
 }
 check(!['promoted','treeVersion'].includes(response?.error),'天赋树版本不符或已点节点发生变化，试算已停止。');
 if(!response?.ok)return;
 const out=response.result?.passives;
 check(Number.isInteger(out?.usedBefore)&&out.usedBefore>=0&&out.usedAfter-out.usedBefore===p.nodes.length&&
  Array.isArray(out.nodes)&&out.nodes.length===p.nodes.length&&out.nodes.every((n,i)=>n.id===p.nodes[i].id&&n.attribute===p.nodes[i].attribute),
  '引擎未按选定路线增加天赋，请重新运行安装构筑计算组件并核对版本。');
 out.available=p.available;
 out.left=p.available-p.nodes.length
}
function validateLevels(r,character){
 for(const step of [r?.before,...(Array.isArray(r?.checkpoints)?r.checkpoints:[]),r?.after]){
  for(const scene of ['map','boss'])check(step?.[scene]?.levelRequirements?.character===character,
   '本机 PoB2 未返回匹配的等级需求，已停止试算。请重新运行「安装构筑计算组件.cmd」刷新适配器，已有组件可离线更新。')
 }
}
function manaGap(state){
 // PoB's payable pool may include energy shield. Never substitute max mana
 // or evaluate a triggered spell / companion as a self-cast player skill.
 return !state.unsupported&&!state.squireGroup&&!state.triggerUnverified&&!state.triggered&&!state.unit&&
  Number.isFinite(state.payable)&&Number.isFinite(state.manaCost)&&state.manaCost>0&&state.manaCost>state.payable
}
function deficits(state){
 const gaps=[];
 const levels=state.levelRequirements;
 if(Number.isInteger(levels?.character)){
  const needs=[['gem','宝石'],['item','装备']].filter(([k])=>Number.isInteger(levels[k])&&levels[k]>levels.character);
  if(needs.length){
   const max=Math.max(...needs.map(([k])=>levels[k]));
   gaps.push('等级还缺 '+(max-levels.character)+'（'+needs.map(([k,label])=>label+'需 '+levels[k]+' 级').join('，')+'）')
  }
 }
 for(const [k,label] of [['Str','力量'],['Dex','敏捷'],['Int','智慧']]){
  const deficit=state.requirements?.[k]-state.sheet?.[k];
  if(deficit>0)gaps.push(label+'还缺 '+deficit)
 }
 if(state.spiritWarning)gaps.push(state.spiritWarning);
 else if(state.freeSpirit<0)gaps.push('精魂还缺 '+(-state.freeSpirit));
 if(manaGap(state))gaps.push('当前魔力池不足以使用一次主技能');
 return gaps
}
function stages(request,r){
 const kinds=[];
 if(request.equipment)kinds.push('equipment');
 if(request.passives)kinds.push('passives');
 if(request.runes)kinds.push('runes');
 if(request.upgrade)kinds.push('upgrade');
 if(request.supports)kinds.push('supports');
 if(request.mods)kinds.push('mods');
 if(request.nextCount&&request.nextCount!==request.minion?.count)kinds.push('quantity');
 const middle=Array.isArray(r.checkpoints)?r.checkpoints:[];
 if(!kinds.length)return [];
 const results=[...middle,r.after];
 check(results.length===kinds.length&&results.every((row,i)=>row?.kind===kinds[i]),'分步试算不完整，请重新运行安装构筑计算组件。');
 return results
}
function difference(a,b){
 const pct=(x,y)=>Number.isFinite(x)&&x>0&&Number.isFinite(y)?(y/x-1)*100:null;
 const d={dpsPct:pct(a.dps,b.dps),ehpPct:pct(a.pools.TotalEHP,b.pools.TotalEHP)};
 if(a.unit)Object.assign(d,{unitPct:pct(a.unit.hitDps,b.unit.hitDps),sustainedPct:pct(a.unit.scenario?.total,b.unit.scenario?.total)});
 return d
}
function summarize(baseline,rows){
 let last=baseline;
 return rows.map(row=>{
  const result={kind:row.kind,gaps:deficits(row.map),sheet:row.map.sheet,requirements:row.map.requirements,levelRequirements:row.map.levelRequirements,freeSpirit:row.map.freeSpirit,manaCost:row.map.manaCost,manaRate:row.map.manaRate,payable:row.map.payable};
  for(const scene of ['map','boss']){
   const x=row[scene];
   result[scene]={...difference(last[scene],x),dps:x.dps,ehp:x.pools.TotalEHP??null};
   if(x.unit)Object.assign(result[scene],{hitDps:x.unit.hitDps,total:x.unit.scenario?.total??null,reason:x.unit.reason})
  }
  last=row;
  return result
 })
}
module.exports={plan,validate,validateLevels,stages,difference,deficits,manaGap,summarize};

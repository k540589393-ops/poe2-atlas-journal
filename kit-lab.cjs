'use strict';
// One immutable profile and one stock sample per run. No external calls here.
const {shortlist}=require('./kit-frontier.cjs');
const pause=()=>new Promise(resolve=>setImmediate(resolve));
function fail(msg){throw Object.assign(new Error(msg),{publicMessage:msg})}
function summarize(result){
 const {paid,after,missing,loss,items,squire:s}=result;
 const c=s?.simulation.coverage,a=items.find(x=>x.audit)?.audit;
 return {ids:items.map(x=>x.id),paid,after,missing,loss,order:result.sequence.map(x=>x.slot),
  weapon:a?{key:a.key,current:a.current}:null,offense:s?.output.delta||null,
  coverage:c?.ok?{minPct:c.minPct,maxPct:c.maxPct,weightedPct:c.weightedPct}:null,
  stress:s?.simulation.stages[0]?.shortfall||null,
  ...(s?{caps:s.resist.caps,confirmed:s.resist.confirmed,source:s.resist.source,companionStr:s.simulation.companionStr}:{}),
 }
}
const scope='仅核对所给样本及已识别条件。ids 按部位列出编号，order 为可行换装顺序。paid 按币种独立计价。missing 是未达到的目标，loss 和 offense 都是新减旧。coverage 为同杖攻击指数变化百分比，四种站位无时长时不取平均。stress 是额外地图惩罚下火冰电缺口。未知用 null，不推断实战 DPS 或现货。';
async function evaluate(queries,pool,verify,fresh=()=>{}){
 const slots=Array.from(new Set(queries.map(q=>q.slot)));
 const groups=slots.map(slot=>pool.filter(x=>x.slot===slot));
 // A one-off recovery can retain up to three other quotes per slot.
 if(![2,3].includes(slots.length)||groups.some(g=>g.length<1||g.length>27))fail('整套试算需要两个或三个部位，每个部位 1 至 27 件候选。');
 const rows=[],rejected={};let first=null,total=0;
 fresh();
 for(const a of groups[0])for(const b of groups[1])for(const c of groups[2]||[null]){
  if(total&&total%96===0){await pause();fresh()}
  total++;
  try{
   const choices=[a,b,c].filter(Boolean).map(it=>({id:it.id}));
   rows.push(summarize(verify({decision:'试穿',choices})))
  }catch(e){
   if(!e.publicMessage)throw e;
   const label=e.category||'其他校验';
   rejected[label]=(rejected[label]||0)+1;
   first??=e.publicMessage
  }
 }
 const samples=rows.length<=18?rows:shortlist(rows);
 fresh();
 const summary={total,passed:rows.length,rejected,shown:samples.length,first};
 return {rows,report:{summary,samples,scope}}
}
const key=items=>items.map(x=>x.id).sort((a,b)=>a-b).join(',');
module.exports={evaluate,key};

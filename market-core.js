'use strict';
// This module uses only the documented field set shared with the local calculator.
const marketCore=(()=>{
 const rules=typeof module!=='undefined'?require('./rules.js'):createRules;
 const {cats,dataPoB,rkeys,tradeNames}=rules({skills:[],gear:[]},()=>({}));
 const fields={...dataPoB.stat,totalEle:'pseudo.pseudo_total_elemental_resistance'};
 const attrs=['str','dex','int'],elements=rkeys.slice(0,3);
 const clamp=(n,min,max)=>Math.min(max,Math.max(min,Math.floor(Number.isFinite(Number(n))?Number(n):min)));
 function tradeQuery({slot,values,price,lvl,kind='',requirements=null,currency='exalted'}){
  if(!['exalted','chaos','divine'].includes(currency))throw Error('不支持的通货');
  if(!Object.hasOwn(cats,slot))throw Error('不支持的部位');
  const category=slot!=='Offhand'?cats[slot]:kind.includes('箭袋')?'armour.quiver':kind.includes('轻盾')?'armour.buckler':kind.includes('盾牌')?'armour.shield':'armour.focus';
  const stats=Object.entries(values).filter(([k,n])=>Object.hasOwn(fields,k)&&Number.isFinite(n)&&n>0).map(([k,n])=>({id:fields[k],value:{min:clamp(n,1,999)}}));
  const req={lvl:{max:clamp(lvl,1,100)}};
  if(requirements)for(const k of attrs)req[k]={max:clamp(requirements[k],0,2000)};
  const filters={type_filters:{filters:{category:{option:category}}},req_filters:{filters:req},trade_filters:{filters:{price:{option:currency,max:clamp(price,1,currency==='exalted'?999:99999)}}}};
  if(values.es>0)filters.equipment_filters={filters:{es:{min:clamp(values.es,1,3000)}}};
  return {status:{option:'securable'},stats:[{type:'and',filters:stats}],filters}
 }
 function makeTradeURL(args){
  if(!['瓦尔克拉斯征服者','瓦尔克拉斯征服者（专家）','永久','永久（专家）'].includes(args.league))throw Error('请核对市集区服');
  const q=tradeQuery(args);
  const z=require('node:zlib').gzipSync(JSON.stringify(q));
  return 'https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(args.league)+'/'+z.toString('base64url')
 }
 function pointsPlan(p,needs,counts={}){
  const result={},delta={},remaining={},warnings=[];
  for(const k of attrs){
   const n=clamp(counts[k]??0,-30,30);
   delta[k]=5*n;
   result[k]=p[k]+delta[k];
   remaining[k]=Math.max(0,needs.targets[k]-result[k]);
   if(result[k]<needs.floor[k])warnings.push(tradeNames[k]+'低于当前装备或技能的 '+needs.floor[k]+' 点需求')
  }
  return {result,delta,remaining,warnings}
 }
 function withPoints(values,old,points,needs,base){
  const v={...values};
  for(const k of attrs){
   if(!points.delta[k])continue;
   if(v[k]>0||points.delta[k]<0){
    v[k]=Math.max(0,(old[k]||0)+needs.targets[k]-points.result[k]);
    if(points.delta[k]>0)v[k]=Math.min(v[k],values[k]||0)
   }
  }
  return v
 }
 function variants(values,old,gaps){
  const v=Object.fromEntries(Object.entries(values).filter(([k,n])=>n>0&&(k==='es'||Object.hasOwn(dataPoB.stat,k))));
  const keys=Object.keys(v);
  const score=k=>(elements.includes(k)&&gaps[k]>0&&v[k]>(old[k]||0)?200:0)
    +(['minion','spirit'].includes(k)?130:0)+(k==='es'?110:0)
    +(elements.includes(k)?80:0)+(gaps[k]>0?30:0)+(k==='move'?15:0)+Math.min(10,v[k]/8);
  const order=keys.sort((a,b)=>score(b)-score(a));
  const simple=Object.fromEntries(order.slice(0,2).map(k=>[k,v[k]]));
  const lead=order[0];
  if(lead&&elements.includes(lead)&&v[lead]>40&&(old[lead]||0)<v[lead]){
   simple[lead]=Math.max((old[lead]||0)+1,Math.ceil((v[lead]+(old[lead]||0))/2))
  }
  const wide={};
  if(lead){
   let n=simple[lead];
   if(!['spirit','minion'].includes(lead))n=Math.max(1,Math.floor(n*.75));
   wide[lead]=n
  }
  const out=[];
  function add(label,obj){
   const same=out.some(a=>Object.keys(a.values).length===Object.keys(obj).length&&Object.keys(obj).every(k=>a.values[k]===obj[k]));
   if(!same)out.push({label,values:obj})
  }
  add('完整目标',v);add('先搜核心',simple);if(lead)add('扩大范围',wide);
  return out
 }
 return {tradeQuery,makeTradeURL,pointsPlan,variants,withPoints}
})();
if(typeof module!=='undefined')module.exports=marketCore;

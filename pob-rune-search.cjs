'use strict';
// The caller supplies only its server-side pob-runes.inspect menu. Do not
// merge sockets or effects from the request, the equipment panel or a model.
const catalogue=require('./pob-runes.cjs');
const colors=['Desert','Glacial','Storm'];
const indexOf=(slot,index)=>slot+'/'+index;
const validIndex=n=>Number.isInteger(n)&&n>=1&&n<=3;
const triple=(v,min,max)=>Array.isArray(v)&&v.length===3&&[0,1,2].every(i=>Number.isInteger(v[i])&&v[i]>=min&&v[i]<=max);
const equal=(a,b)=>Array.isArray(b)&&b.length===3&&a.every((v,i)=>v===b[i]);
const sum=v=>v.reduce((a,b)=>a+b,0);
function snapshot({total,caps,effective}={},requireEffective=false){
 if(!triple(total,-1000,10000)||!triple(caps,0,90))return null;
 const net=total.map((x,i)=>Math.min(x,caps[i]));
 // Resist floors, overrides and derived scaling must not be guessed.
 if((requireEffective||effective!==undefined)&&!equal(net,effective))return null;
 const gaps=net.map((x,i)=>caps[i]-x);
 return {total:[...total],effective:net,caps:[...caps],gaps,missing:sum(gaps)}
}
function readOptions(menu,level){
 const known=new Map(),byColor=colors.map(()=>[]),seen=new Set();
 for(const option of menu.options){
  const id=option?.id;
  if(!catalogue.names.has(id))continue;
  // Duplicated or contradictory entries are not trusted for either side.
  if(seen.has(id)){known.delete(id);continue}
  seen.add(id);
  const {req,effect}=option,name=catalogue.names.get(id);
  if(!Number.isInteger(req)||req<0||req>level||typeof effect!=='string'||!effect||
     (option.name!==undefined&&option.name!==name))continue;
  const parts=/^(Lesser |Greater |Perfect )?(Desert|Glacial|Storm) Rune$/.exec(id);
  if(!parts){known.set(id,{id,name,req,effect});continue}
  const color=colors.indexOf(parts[2]),m=/^\+([1-9]\d?)% ([火冰电])抗$/.exec(effect);
  if(!m||m[2]!=='火冰电'[color])continue;
  const rank=['Lesser ',undefined,'Greater ','Perfect '].indexOf(parts[1]);
  // Base 7 encodes a lexicographic count of ranks over at most six edits.
  // It is a material preference, not a currency price.
  known.set(id,{id,name,req,effect,color,value:Number(m[1]),cost:7**rank})
 }
 for(const o of known.values())if(o.color!==undefined)byColor[o.color].push(o);
 return {known,byColor}
}
function sockets(menu,input,known,blocked){
 const locked=new Set(),individual=new Set(),replacing=new Set();
 for(const [list,dest] of [[input.locked,locked],[input.blocked,locked],[input.replacing,replacing]]){
  if(list===undefined)continue;
  if(!Array.isArray(list)&&!(list instanceof Set))return null;
  for(const entry of list){
   const slot=typeof entry==='string'?entry:entry?.slot;
   if(typeof slot!=='string'||!slot)return null;
   if(dest===locked&&entry.index!==undefined){
    if(!validIndex(entry.index))return null;
    individual.add(indexOf(slot,entry.index))
   }else dest.add(slot)
  }
 }
 const groups=new Map(),empty=[],old=colors.map(()=>[]);
 for(const s of menu.sockets){
  if(!s||typeof s.slot!=='string'||!Object.hasOwn(catalogue.slots,s.slot))return null;
  if(!groups.has(s.slot))groups.set(s.slot,[]);
  groups.get(s.slot).push(s)
 }
 for(const [slot,list] of groups){
  // The Lua adapter rebuilds every rune on the item. An unverified sibling
  // (including a rune above the character's level) blocks that whole item.
  const invalid=list.length>3||list.some(s=>!validIndex(s.index))||
   list.slice().sort((a,b)=>a.index-b.index).some((s,i)=>s.index!==i+1);
  const unknown=list.some(s=>s.from!=='None'&&!known.has(s.from));
  for(const {index,from} of list){
   const o=known.get(from);
   const reason=locked.has(slot)||individual.has(indexOf(slot,index))?'已锁定':
    replacing.has(slot)?'本次将更换该部位':
    slot==='Offhand'&&input.weaponSet!==1?'无法确认第一组副手生效':
    invalid?'孔位不完整或重复':unknown?'同件旧符文的效果或等级无法核实':
    o&&o.color===undefined?'保留非抗性符文':null;
   if(reason){blocked.push({slot,index,reason});continue}
   (o?old[o.color]:empty).push({slot,index,from,o})
  }
 }
 for(const rows of old)rows.sort((a,b)=>a.o.value-b.o.value);
 return {empty,old}
}
// For k edits the empty sockets dominate overwrites. For each old colour,
// removing its weakest n runes always leaves at least as much resistance.
// Only 28 distributions per side are needed even for six changes.
function splits(n){
 const rows=[];
 for(let a=0;a<=n;a++)for(let b=0;b<=n-a;b++)rows.push([a,b,n-a-b]);
 return rows
}
function bundles(options,max){
 const rows=[[{value:0,cost:0,items:[]}]];
 for(let k=1;k<=max;k++){
  const choices=new Map();
  for(const prev of rows[k-1])for(const o of options){
   const value=prev.value+o.value,cost=prev.cost+o.cost;
   if(choices.has(value)&&choices.get(value).cost<=cost)continue;
   choices.set(value,{value,cost,items:[...prev.items,o]})
  }
  rows.push([...choices.values()].sort((a,b)=>a.cost-b.cost))
 }
 return rows
}
function bestOf(rows,gap){
 if(!rows.length)return null;
 const target=Math.min(gap,Math.max(...rows.map(x=>x.value)));
 return rows.find(x=>x.value>=target)
}
function assign(holes,removed,selected){
 // Bank gains from empty sockets and in-colour upgrades before shifting
 // any excess to another colour. Do not report an unchanged socket.
 const remaining=[...holes],added=[],pairs=[];
 for(const [i,rows] of removed.entries()){
  const choices=selected[i].items;
  const same=Math.min(rows.length,choices.length);
  for(let j=0;j<same;j++)pairs.push([rows[j],choices[j]]);
  remaining.push(...rows.slice(same));added.push(...choices.slice(same))
 }
 remaining.forEach((s,i)=>pairs.push([s,added[i]]));
 const runes=[],labels=[];
 for(const [{slot,index,from,o},next] of pairs){
  runes.push({slot,index,from,to:next.id});
  labels.push({slot,index,from:o?.name||'空孔',to:next.name,fromEffect:o?.effect||'',toEffect:next.effect,req:next.req})
 }
 return {runes,labels}
}
function better(a,b){
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]<b[i];
 return false
}
function interimWarning(runes,known,before,off){
 const delta=[0,0,0];
 for(const {from,to} of runes){
  const old=known.get(from),next=known.get(to);
  if(old){
   const i=old.color;
   delta[i]-=old.value;
   if([before,off].some(row=>row&&row.total[i]+delta[i]<row.effective[i]))
    return '若先移除旧符文，生效抗性可能暂时下降。请备齐材料并在安全区域核对。'
  }
  delta[next.color]+=next.value
 }
}
function search(menu,input={}){
 const before=snapshot(input||{}),blocked=[],plans=[];
 const done=reason=>({before,plans,blocked,reason});
 if(!before)return done('请核实火、冰、电总抗、抗性上限和生效抗性。');
 const off=input.banner===true&&snapshot(input.off||{},true);
 if(input.banner===true&&!off)return done('缺少未触发战旗时的完整抗性与上限，不能核对改动。');
 if(!before.missing)return done('三项生效抗性均已达到上限。');
 const {level,maxChanges=6}=input;
 if(!Number.isInteger(level)||level<1||level>100||!Number.isInteger(maxChanges)||maxChanges<1||maxChanges>6)
  return done('请核实角色等级及允许调整的孔数。');
 if(!Array.isArray(menu?.options)||!Array.isArray(menu?.sockets)||!menu.sockets.length)
  return done('当前转换未核实可用的防具孔位。');
 const {known,byColor}=readOptions(menu,level);
 const usable=sockets(menu,input,known,blocked);
 if(!usable)return done('孔位或保护清单不完整，请重新转换。');
 const {empty,old}=usable,limit=Math.min(maxChanges,empty.length+sum(old.map(x=>x.length)));
 if(!limit)return done('没有可安全调整的防具孔位。');
 const choices=byColor.map(items=>bundles(items,limit));
 let threshold=before.missing;
 for(let changes=1;changes<=limit&&threshold;changes++){
  const replaced=Math.max(0,changes-empty.length),adds=splits(changes);
  let best;
  for(const counts of splits(replaced)){
   if(counts.some((n,i)=>n>old[i].length))continue;
   const removed=counts.map((n,i)=>old[i].slice(0,n));
   const loss=removed.map(list=>sum(list.map(s=>s.o.value)));
   const left=before.total.map((n,i)=>n-loss[i]);
   for(const add of adds){
    // A surplus supplied by a banner is not removable permanent resistance.
    // Refill enough of that colour to keep both configurations safe.
    const selected=add.map((n,i)=>bestOf(choices[i][n],Math.max(before.caps[i]-left[i],
     off?off.effective[i]-off.total[i]+loss[i]:0)));
    if(selected.some(x=>!x))continue;
    // A same-colour downgrade can always be omitted for a shorter solution.
    if(removed.some((list,i)=>list.length&&selected[i].items.some(o=>o.value<=list.at(-1).o.value)))continue;
    const total=left.map((n,i)=>n+selected[i].value);
    const after=snapshot({total,caps:before.caps});
    if(!after||after.missing>=threshold||after.effective.some((v,i)=>v<before.effective[i]))continue;
    const offAfter=off&&snapshot({total:off.total.map((v,i)=>v+total[i]-before.total[i]),caps:off.caps});
    if(off&&(!offAfter||offAfter.effective.some((v,i)=>v<off.effective[i])))continue;
    const score=[after.missing,Math.max(...after.gaps),sum(selected.map(x=>x.cost)),sum(loss)];
    if(!best||better(score,best.score))best={score,after,removed,selected,offAfter}
   }
  }
  if(!best)continue;
  const {after,removed,selected}=best;
  const edits=assign(empty.slice(0,changes),removed,selected);
  catalogue.plan(edits.runes,menu);
  const warning=interimWarning(edits.runes,known,before,off);
  plans.push({...edits,changes,replaced,after,...(off?{off:best.offAfter}:{}),...(warning?{warning}:{}),
   gain:before.missing-after.missing,complete:after.missing===0});
  threshold=after.missing
 }
 return done(plans.length?null:'在已核实的等级和孔位内，无法兼顾补抗与保留原有生效抗性。')
}
// This is an additional postcondition for a trusted engine run through
// pob.compare (which verifies the actual slot, old rune and new rune).
function verify(plan,observed){
 const actual=snapshot(observed||{},true),expected=plan?.after;
 if(!actual||!expected)return {ok:false,actual,reason:'引擎未回读完整的抗性或上限。'};
 if(!equal(actual.caps,expected.caps))return {ok:false,actual,reason:'抗性上限发生变化，请重新核实。'};
 if(!equal(actual.total,expected.total)||!equal(actual.effective,expected.effective))
  return {ok:false,actual,reason:'实际总抗或生效抗性与符文预估不符，请核对特殊效果。'};
 if(plan.off||observed.banner===true){
  const off=snapshot(observed.off||{},true);
  if(!plan.off||!off||observed.banner===false||['total','caps','effective'].some(key=>!equal(off[key],plan.off[key])))
   return {ok:false,actual,reason:'未触发战旗时的抗性或上限与预估不符。'}
 }
 return {ok:true,actual,reason:null}
}
module.exports={search,verify};

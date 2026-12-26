'use strict';
// Input: rows already approved by trade-live.verify for ONE profile and
// scenario. This is a sample for the model, never an appraisal or a purchase.
const coins=['exalted','chaos','divine'];
const attrs=['str','dex','int','fire','ice','light','chaos'];
const gains=['life','es','esRate','move','spirit','minion'];
const attacks=['minionDamage','minionSpeed','minionCrit','allyDamage','allySpeed','allyCrit','allyFlat'];
const coverage=['minPct','weightedPct','maxPct'];
const panels=['pdps','edps','dps'];
const stress=['stressFire','stressIce','stressLight'];
const finite=v=>Number.isFinite(v)?v:null;
const fields=[['coverage',coverage],['loss',gains],['after',attrs],['offense',attacks]];
const axes=[...fields.flatMap(([,keys])=>keys),...panels,...stress];
const index=Object.fromEntries([...axes,'worst'].map((key,i)=>[key,i]));

function prepare(row){
 const values=[];
 // Despite its name, verify.loss is a signed change: new minus old.
 for(const [field,keys] of fields){
  const source=row[field];
  for(const k of keys)values.push(finite(source?.[k]))
 }
 // trade-export/weapon-panel.js reports one *current* weapon metric per
 // query. Neither official listings nor unrelated DPS types are comparable.
 for(const k of panels)values.push(finite(row.weapon?.key===k?row.weapon.current:row.weapon?.[k]));
 for(let i=0;i<3;i++)values.push(Number.isFinite(row.stress?.[i])?-row.stress[i]:null);
 // The worst gap is a tie-breaker only. Compare all three in dominance.
 values.push(row.stress?.length===3&&row.stress.every(Number.isFinite)?-Math.max(...row.stress):null);
 const cost=coins.map(k=>row.paid[k]??0);
 const mask=(cost[0]>0?1:0)|(cost[1]>0?2:0)|(cost[2]>0?4:0);
 const gaps=Object.keys(row.missing).filter(k=>row.missing[k]>0);
 const ids=row.ids.slice().sort((a,b)=>a-b);
 return {row,values,cost,mask,gaps,ids,key:ids.join(',')}
}

// Unknown is incomparable to an actual estimate, including a negative one.
function dominates(a,b){
 if(a.gaps.length>b.gaps.length)return false;
 let strict=a.gaps.length<b.gaps.length;
 for(let i=0;i<3;i++){
  if(a.cost[i]>b.cost[i])return false;
  if(a.cost[i]<b.cost[i])strict=true
 }
 for(const k of a.gaps){
  if(!(a.row.missing[k]<=b.row.missing[k]))return false;
  if(a.row.missing[k]<b.row.missing[k])strict=true
 }
 for(let i=0;i<axes.length;i++){
  const x=a.values[i],y=b.values[i];
  if(x===y)continue;
  if(x===null||y===null||x<y)return false;
  strict=true
 }
 return strict
}

// Stable agenda for ties and remaining places. No exchange rates or
// combined score. Compare only like units, never sums of unlike deficits.
const ties=['worst','weightedPct','minPct','life','es','chaos','maxPct'].map(k=>index[k]);
function byTargets(a,b){
 if(a.gaps.length!==b.gaps.length)return a.gaps.length-b.gaps.length;
 for(const k of ties){
  const x=a.values[k],y=b.values[k];
  if(x!==y)return x===null?1:y===null?-1:y-x
 }
 for(let i=0;i<Math.min(a.ids.length,b.ids.length);i++)if(a.ids[i]!==b.ids[i])return a.ids[i]-b.ids[i];
 return a.ids.length-b.ids.length
}

function shortlist(rows,limit=18){
 if(!Array.isArray(rows)||!rows.length||!Number.isInteger(limit)||limit<=0)return [];
 // Keep the sampling cost bounded even if a consumer passes the input size.
 const cap=Math.min(limit,64);
 const candidates=rows.map(prepare).sort(byTargets);
 const preferred=[],scheduled=new Set();
 function add(x){if(x&&!scheduled.has(x)){scheduled.add(x);preferred.push(x)}}
 function high(k){
  const i=index[k];
  let best;
  for(const x of candidates)if(x.values[i]!==null&&(!best||x.values[i]>best.values[i]))best=x;
  add(best)
 }
 // Keep independent minima for each currency used in a particular basket.
 // The other currencies are never converted. A jointly cheaper basket will
 // displace an inferior one in the dominance pass below.
 const groups=new Map();
 for(const x of candidates){
  if(!groups.has(x.mask))groups.set(x.mask,[]);
  const slots=groups.get(x.mask);
  for(let i=0;i<3;i++){
   if(!(x.mask&(1<<i)))continue;
   if(!slots[i]||x.cost[i]<slots[i].cost[i])slots[i]=x;
   if(!x.gaps.length&&(!slots[i+3]||x.cost[i]<slots[i+3].cost[i]))slots[i+3]=x
  }
 }
 add(candidates[0]); // fewest unmet goals, then the smallest worst elemental gap
 for(let i=0;i<3;i++)add(groups.get(1<<i)?.[i]);
 for(const k of ['weightedPct','minPct','worst',...panels,'life','es','chaos','maxPct'])high(k);
 for(let i=0;i<3;i++)add(groups.get(1<<i)?.[i+3]);
 for(const mask of [3,5,6,7])add(groups.get(mask)?.find(Boolean));
 for(const k of attacks)high(k);
 for(const slots of groups.values())for(const x of slots)add(x);
 for(const k of ['move','spirit','minion','esRate',...attrs,...stress])high(k);

 const result=[];
 let live=candidates;
 function take(x){
  // Walk upward to a globally non-dominated witness. If a previous row
  // couldn't dominate x, by transitivity it cannot dominate its successor.
  for(const y of live)if(dominates(y,x))x=y;
  result.push(x.row);
  live=live.filter(y=>y.key!==x.key&&!dominates(x,y))
 }
 // O(n log n) sort plus bounded linear scans. Never build the quadratic
 // pairwise dominance matrix, or claim this sample is the entire frontier.
 for(const x of preferred){
  if(!live.length||result.length===cap)break;
  if(live.includes(x))take(x)
 }
 while(live.length&&result.length<cap)take(live[0]);
 return result
}
module.exports={shortlist};

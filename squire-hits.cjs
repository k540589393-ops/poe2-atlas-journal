'use strict';
// The only item here is the companion's finished weapon, never a player
// weapon or a copied PoB player output. All components are pre-mitigation.
const {whirlingData,bellData}=require('./bell-data.cjs');
const targets=require('./squire-targets.cjs');
const round=n=>Math.round(n*1e6)/1e6;
const valid=n=>Number.isInteger(n)&&n>=1&&n<=40;
const actions=['strike','impact','wave'];
const pct=(a,b)=>a>0?round(100*(b/a-1)):null;
function observed(values){
 if(values==null)return null;
 const keys=['whirling','bell'];
 if(typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(k=>!keys.includes(k)||!valid(values[k]))||
    !keys.some(k=>valid(values[k]))){
  const msg='请分别填写侍从戴这把杖时的技能有效等级（1 至 40），未知项留空。';
  throw Object.assign(Error(msg),{publicMessage:msg})
 }
 return {whirling:values.whirling??null,bell:values.bell??null}
}
function read(item,c,bonuses){
 const active=c.combat?.active,skills=c.skills||[];
 const one=name=>{
  const linked=skills.filter(x=>x.name===name&&x.seen&&x.enabled!==false);
  return active&&linked.length===1&&valid(linked[0].level)?linked[0].level:null
 };
 const shared={whirling:one('旋风击'),bell:one('风雷钟')};
 const levels={};
 for(const key of ['whirling','bell']){
  const n=shared[key];
  levels[key]=n==null?null:item.observed?.[key]??null
 }
 const average={},ranges={};
 for(const k of ['physical','fire','cold','lightning','chaos','untyped']){
  const range=item[k];
  if(!Array.isArray(range)||range.length!==2||!range.every(v=>Number.isFinite(v)&&v>=0)||range[0]>range[1])return null;
  average[k]=(range[0]+range[1])/2;
  ranges[k]=k==='untyped'?(range[1]?item.untypedRanges??[range]:[]):range
 }
 const total=Object.values(average).reduce((n,v)=>n+v,0);
 if(!(total>0&&Number.isFinite(item.aps)&&item.aps>0))return null;
 const basis={shared,observed:levels,bonus:bonuses,average,ranges,total};
 const strike=whirlingData(shared.whirling),bell=bellData(shared.bell);
 const windup=strike?1/item.aps+strike.additionalAttackTimeMs/1000:null;
 return {...basis,secondsPerUse:windup?round(windup):null,usesPerSecond:windup?round(1/windup):null,
  bellAnimationSeconds:bell?round(1/(item.aps*bell.attackSpeedMultiplier)):null,
  rows:variants(basis,basis,true).map(mode=>({mode,...view(basis,mode,basis.bonus)}))}
}
function variants(a,b,single=false){
 if(!a||!b)return [];
 const list=['fixed'];
 if(a.bonus!=null&&b.bonus!=null&&(a.bonus||b.bonus)){
  list.push('extra');
  if(!single&&a.bonus&&a.bonus!==b.bonus)list.push('included')
 }
 if(['whirling','bell'].some(k=>valid(a.observed[k])&&valid(b.observed[k])))list.push('observed');
 return list
}
function view(basis,mode,oldBonus){
 const level=k=>{
  if(mode==='observed')return basis.observed[k];
  const base=basis.shared[k];
  if(!valid(base))return null;
  const n=mode==='fixed'?base:base+basis.bonus-(mode==='included'?oldBonus:0);
  return valid(n)?n:null
 };
 const w=whirlingData(level('whirling')),b=bellData(level('bell'));
 const factor={strike:w?.attackPct??null,impact:b?.impactPct??null,wave:b?.shockwavePct??null};
 const mean=Object.fromEntries(actions.map(k=>[k,factor[k]==null?null:round(factor[k]*basis.total/100)]));
 return {whirling:w?.level??null,bell:b?.level??null,factor,mean,maxBells:b?.maxBells??null}
}
// A measured event sequence is held fixed. Do not turn a use into a hit,
// apply APS a second time, or apply skill coefficients to final user damage.
function replayDelta(left,right,replay){
 if(!replay||replay.actions?.unresolved)return null;
 return replay.cases.map(x=>{
  const hits=x.hit;
  const used=actions.filter(k=>hits[k]>0);
  if(!used.length||x.totals.invalid||x.unknown.wave||x.unknown.impact||
     used.some(k=>left.mean[k]==null||right.mean[k]==null)||
     (x.totals.drop&&(!left.maxBells||!right.maxBells||!x.peakBells||
        x.peakBells>Math.min(left.maxBells,right.maxBells))))return {mode:x.mode,pct:null};
  const sum=s=>used.reduce((v,k)=>v+hits[k]*s.mean[k],0);
  return {mode:x.mode,pct:pct(sum(left),sum(right))}
 })
}
function adjusted(estimate,left,right){
 if(!estimate?.ok||!left.factor.strike||!right.factor.strike)return null;
 // Multiply the existing relative index by the skill-level ratio once.
 // Coverage, bonuses, crit and use rate have already been included there.
 const scale=right.factor.strike/left.factor.strike;
 const adjust=v=>round((100+v)*scale-100);
 const weighted=estimate.cases.map(x=>x.weightedPct);
 const byTime=weighted.length>0&&weighted.every(Number.isFinite);
 const lo=byTime?Math.min(...weighted):estimate.minPct,hi=byTime?Math.max(...weighted):estimate.maxPct;
 return {byTime,low:adjust(lo),high:adjust(hi)}
}
function against(basis,skill,target){
 const mean=Object.fromEntries(actions.map(k=>[k,targets.hit(basis.ranges,skill.factor[k],target)]));
 return {mean,maxBells:skill.maxBells}
}
function diff(left,right,replay){
 const gains={};
 for(const k of actions)gains[k]=left.mean[k]!=null&&right.mean[k]!=null?pct(left.mean[k],right.mean[k]):null;
 return {gains,replay:replayDelta(left,right,replay)}
}
function compare(a,b,estimate,replay,opponents=[]){
 const rows=[];
 let unresolvedTarget=false;
 for(const mode of variants(a,b)){
  const left=view(a,mode,a.bonus),right=view(b,mode,a.bonus);
  const neutral=diff(left,right,replay);
  const vs=opponents.map(t=>{
   const d=diff(against(a,left,t),against(b,right,t),replay);
   if(actions.some(k=>neutral.gains[k]!=null&&d.gains[k]==null))unresolvedTarget=true;
   return {id:t.id,...d}
  });
  // Check each skill and each replay rule independently. A bonus-level
  // change between modes must never be attributed to the opponent.
  const reversed=values=>values.some(v=>v<0)&&values.some(v=>v>0);
  const flips=actions.filter(k=>reversed(vs.map(v=>v.gains[k])));
  for(const hit of neutral.replay||[]){
   if(reversed(vs.map(v=>v.replay?.find(r=>r.mode===hit.mode)?.pct)))flips.push(hit.mode)
  }
  rows.push({mode,whirling:[left.whirling,right.whirling],bell:[left.bell,right.bell],...neutral,
   index:adjusted(estimate,left,right),vs,flips})
 }
 const test=rows.filter(r=>r.index);
 const sign=x=>x.low>0?1:x.high<0?-1:0;
 const uncertain=test.length>1&&test.some(x=>sign(x.index)!==sign(test[0].index));
 return {rows,uncertain,sensitive:rows.some(x=>x.flips.length>0),unresolvedTarget,unknownBonus:a?.bonus==null||b?.bonus==null}
}
const limits=[
 '敌人对照沿用 PoB2 0.28 普通怪与标准首领假设，等级未指定时取角色等级与 85 的较小值。自定抗性按生效值。只对非暴击武器分段按类型取整后减伤，不含破甲、穿透或额外减伤。并非国服特定怪物实测。',
 'vs 单独对照武器基数，清图与首领的站位、暴击和技能加成都不能从此推算。不得再套用到旋风击指数、实际均伤或 PoB 输出。',
 '武器基数只取当前镶嵌下各类面板均值乘技能倍率。未计天赋、支援、羁绊、暴击、减伤、命中、异常、震波品质或其他装备。各段不能直接相加。',
 '同一段回放只比较已确认命中的武器基数，保持次数和窗口不变。不会重算出手次数，也不会把玩家录入的最终均伤再乘倍率。',
 '旋风击指数另按等级倍率比修正，沿用原指数的站位、增幅和频率。未确定等级时保留所有可算假设。实填等级只用于对应节杖，不叠加等级词缀。结果均不能当成侍从总 DPS。'
];
module.exports={read,observed,compare,limits};

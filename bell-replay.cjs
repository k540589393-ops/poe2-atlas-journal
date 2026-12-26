'use strict';
// An input is an observation or an explicit experiment. A skill use, enemy
// strike, contact with a bell, emitted wave and hit on the victim are distinct.
const damage=require('./dps.js');
const effects=require('./bell-effects.cjs');
function check(ok,msg){if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})}
const whole=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const round=n=>Math.round(n*1e4)/1e4;
const modes=['all','ready'];

function contact(b,bell,ms,mode){
 if(!b)return 'noBell';
 if(ms-b.start>=bell.durationMs)return 'expired';
 if(b.spent>=bell.hitLimit)return 'broken';
 const ready=ms-b.last>=bell.shockwaveCooldownMs;
 b.contacts++;
 if(ready||mode==='all')b.spent++;
 if(!ready)return 'cooldown';
 b.last=ms;
 return 'wave'
}
const opened=start=>({start,last:-Infinity,spent:0,contacts:0});
function interval(bell,periodMs,firstMs=periodMs){
 check(whole(periodMs,10,6000)&&whole(firstMs,0,6000),'敲钟间隔应为 10 至 6000 毫秒，首次延迟为 0 至 6000 毫秒。');
 const cases=modes.map(mode=>{
  const b=opened(0),times=[];
  let blocked=0;
  for(let ms=firstMs;ms<bell.durationMs;ms+=periodMs){
   const result=contact(b,bell,ms,mode);
   if(result==='broken')break;
   if(result==='wave')times.push(ms);
   else blocked++
  }
  return {mode,times,blocked,waves:times.length,spent:b.spent}
 });
 return {periodMs,firstMs,cases}
}
function parse(input){
 check(plain(input)&&whole(input.durationMs,500,60000),'回放窗口应为 500 至 60000 毫秒。');
 check(typeof input.log==='string'&&input.log.trim()&&input.log.length<=8000,'请填写不超过 8000 字符的战斗记录。');
 const lines=input.log.trim().split(/\r?\n/);
 check(lines.length<=360,'每段回放最多 360 行。');
 // Keep the optional cast ID separate from the bell ID. An unlabelled
 // strike is still a hit but cannot be assigned to a nearby cast by time.
 let previous=-1,weapon=0,strikes=0,unassignedHits=0;
 const marked=new Map();
 const events=lines.map((line,i)=>{
  const match=/^(\d{1,5})\s+(?:(换组|击)(?:\s+#([1-9]\d{0,2}))?|挥\s+#([1-9]\d{0,2})(?:\s+(空))?|([钟敲])\s+([1-9]\d{0,2})(?:\s+(中|空)(?:\s+([火冰电无]{1,3}))?)?)$/u.exec(line.trim());
  check(match,'第 '+(i+1)+' 行格式有误，请按示例填写毫秒、动作和钟编号。');
  const [,time,simple,hitId,useId,miss,action,id,target,marker]=match,ms=Number(time);
  check(!marker||action==='敲','第 '+(i+1)+' 行只有敲钟能标记钟上异常。');
  check(previous<=ms&&ms<input.durationMs,'第 '+(i+1)+' 行时间倒退或超出回放窗口。');
  previous=ms;
  if(useId){
   check(!marked.has(useId),'第 '+(i+1)+' 行出手编号重复，每次旋风击使用新编号。');
   const use={ms,action:'挥',actionId:Number(useId),actionHits:miss?0:null};
   marked.set(useId,{use,weapon});
   return use
  }
  if(simple==='换组'){
   check(!hitId,'第 '+(i+1)+' 行换组不带编号。');
   weapon++
  }
  if(simple==='击'){
   strikes++;
   if(!hitId)unassignedHits++;
   else{
    const start=marked.get(hitId);
    check(start&&start.weapon===weapon,'第 '+(i+1)+' 行未找到对应出手，请先标记同一武器组的「挥 #编号」。');
    check(start.use.actionHits!==0,'第 '+(i+1)+' 行与已标记的空挥冲突。');
    start.use.actionHits=(start.use.actionHits??0)+1;
    return {ms,action:simple,actionId:Number(hitId)}
   }
  }
  return {ms,action:simple||action,id:id&&Number(id),target,elements:effects.validate(marker)}
 });
 const avg=input.damage;
 if(avg!=null){
  check(plain(avg)&&['strike','impact','wave'].every(k=>Number.isFinite(avg[k])&&avg[k]>=0&&avg[k]<=1e9),
   '请完整填写旋风击、落钟、震波三项平均最终命中伤害，范围 0 至 10 亿，或全部留空。')
 }
 const uses=[...marked.values()].map(x=>x.use.actionHits);
 const pending=uses.filter(n=>n===null).length;
 const actions={
  marked:uses.length||null,unresolved:uses.length?pending:null,
  confirmedMisses:uses.length>pending?uses.filter(n=>n===0).length:null,
  recordedHits:strikes,unassignedHits,
  hitsPerUse:uses.length&&!pending&&!unassignedHits?round(strikes/uses.length):null,
  hitsPerSecond:!pending&&(uses.length||strikes)?round(strikes*1000/input.durationMs):null
 };
 return {events,avg,durationMs:input.durationMs,actions}
}
function run(bell,parsed,mode,defaults){
 const {events,durationMs,avg}=parsed;
 const clocks=new Map(),timeline=[];
 let stacks=0,lastCombo=-Infinity,lastDrop=-Infinity,peakBells=0;
 const totals={strike:0,drop:0,touch:0,wave:0,cooldown:0,broken:0,expired:0,reset:0,invalid:0};
 const hit={strike:0,impact:0,wave:0},unknown={impact:0,wave:0};
 for(const [i,{ms,action,id,target,actionId,actionHits,elements}] of events.entries()){
  let reason,source;
  if(stacks&&ms-lastCombo>=bell.comboExpiryMs){stacks=0;totals.reset++}
  if(action==='挥'){
   reason='use'
  }else if(action==='击'){
   totals.strike++;hit.strike++;
   stacks=Math.min(bell.combo,stacks+1);lastCombo=ms;reason='strike'
  }else if(action==='换组'){
   if(stacks)totals.reset++;
   stacks=0;reason='swap'
  }else if(action==='钟'){
   const active=[...clocks.values()].filter(b=>ms-b.start<bell.durationMs&&b.spent<bell.hitLimit).length;
   if(clocks.has(id))reason='duplicate';
   else if(stacks<bell.combo)reason='combo';
   else if(ms-lastDrop<bell.cooldownMs)reason='dropCooldown';
   else if(active>=bell.maxBells)reason='limit';
   else{
    clocks.set(id,opened(ms));totals.drop++;peakBells=Math.max(peakBells,active+1);
    stacks=0;lastDrop=ms;reason='impact';source='impact'
   }
   if(!source)totals.invalid++
  }else{
   totals.touch++;
   reason=contact(clocks.get(id),bell,ms,mode);
   if(reason==='noBell')totals.invalid++;
   else totals[reason]++;
   if(reason==='wave')source='wave'
  }
  if(source){
   if(target==='中')hit[source]++;
   else if(!target)unknown[source]++
  }
  timeline.push({row:i+1,ms,id:id??null,reason,combo:stacks,landed:source?(target?target==='中':null):action==='击'?true:null,
   ...(source==='wave'?{wave:effects.snapshot(clocks.get(id),elements??defaults,bell)}:{}),
   ...(actionId?{actionId}:{}),...(reason==='use'?{actionHits}:{})})
 }
 const known=!unknown.impact&&!unknown.wave&&!totals.invalid&&!parsed.actions.unresolved&&
  totals.strike+totals.drop+totals.wave>0;
 let windowDps=null,bySource=null;
 if(avg&&known){
  bySource=Object.fromEntries(Object.entries(hit).map(([k,n])=>[k,round(damage.scenario({
   hit:avg[k],rate:n*1000/durationMs,units:1,uptime:100
  },'hit').total)]));
  windowDps=round(Object.keys(hit).reduce((sum,k)=>sum+avg[k]*hit[k],0)*1000/durationMs)
 }
 const waves=timeline.filter(t=>t.wave&&t.landed);
 const rhythm={emittedPerSec:round(totals.wave*1000/durationMs),landedPerSec:unknown.wave?null:round(hit.wave*1000/durationMs),
  unknownElements:waves.filter(t=>!t.wave.elements).length,finalHits:waves.filter(t=>t.wave.last).length};
 return {mode,totals,hit,unknown,peakBells,bySource,windowDps,rhythm,timeline}
}
function replay(bell,input,defaults=null){
 const parsed=parse(input);
 const cases=modes.map(mode=>run(bell,parsed,mode,defaults));
 const notes=[];
 const {actions}=parsed;
 if(actions.unresolved)notes.push('有出手未记有效命中或空挥。仅用已记录的击中检查连击，暂停计算每秒命中和窗口伤害。');
 if(actions.marked&&actions.unassignedHits)notes.push('有击中未标出手编号。已计入击中总数，不计算每次出手的平均命中数。');
 if(actions.marked&&!actions.unresolved&&!actions.recordedHits)notes.push('只有空挥记录，未折算伤害。');
 if(cases.some(c=>c.totals.invalid))notes.push('有放钟或敲钟事件不符合基础条件，已暂停对应分支的伤害折算。请检查连击、冷却和钟编号。');
 if(cases.some(c=>c.unknown.wave||c.unknown.impact))notes.push('部分落钟或震波未注明是否打到目标，不能当作全部命中。');
 if(!parsed.avg)notes.push('未填三项最终平均伤害，窗口每秒伤害留空。');
 if(cases.some(c=>c.rhythm.unknownElements))notes.push('未标异常的命中震波仅按无异常作参考，未推断实际状态。');
 if(cases.some(c=>c.rhythm.finalHits))notes.push('事件表假定耗尽次数的最后一击仍能触发。换杖回放另验最后一击未触发的情况。');
 if(cases.some(c=>c.totals.cooldown))notes.push('出现冷却内敲钟，结果受耐久扣除规则影响。');
 return {durationMs:parsed.durationMs,rows:parsed.events.length,actions,cases,notes,source:'用户输入或实验假设，未核验实战来源',
  average:parsed.avg?{strike:parsed.avg.strike,impact:parsed.avg.impact,wave:parsed.avg.wave}:null,
  scope:'同一目标，从零连击开始。出手标记不增加连击、敲钟或伤害。每条「击」记一次有效命中并增加一层连击，6 秒未续或侍从换组清零。每次出手的平均值包含明确空挥，每秒命中以整个窗口计，含停手。以落地时刻检查放钟，忽略前摇。超并存上限暂停伤害折算。最终均伤须已含目标减伤、暴击、品质和辅助，绝不二次相乘。'}
}
module.exports={interval,replay};

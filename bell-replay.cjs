'use strict';
// An input is an observation or an explicit experiment. A skill use, enemy
// strike, contact with a bell, emitted wave and hit on the victim are distinct.
const damage=require('./dps.js');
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
 if(ready||mode==='all')b.spent++;
 if(!ready)return 'cooldown';
 b.last=ms;
 return 'wave'
}
const opened=start=>({start,last:-Infinity,spent:0});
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
 let previous=-1;
 const events=lines.map((line,i)=>{
  const match=/^(\d{1,5})\s+(?:(击|换组)|([钟敲])\s+([1-9]\d{0,2})(?:\s+(中|空))?)$/u.exec(line.trim());
  check(match,'第 '+(i+1)+' 行格式有误，请按示例填写毫秒、动作和钟编号。');
  const [,time,simple,action,id,target]=match,ms=Number(time);
  check(previous<=ms&&ms<input.durationMs,'第 '+(i+1)+' 行时间倒退或超出回放窗口。');
  previous=ms;
  return {ms,action:simple||action,id:id&&Number(id),target}
 });
 const avg=input.damage;
 if(avg!=null){
  check(plain(avg)&&['strike','impact','wave'].every(k=>Number.isFinite(avg[k])&&avg[k]>=0&&avg[k]<=1e9),
   '请完整填写旋风击、落钟、震波三项平均最终命中伤害，范围 0 至 10 亿，或全部留空。')
 }
 return {events,avg,durationMs:input.durationMs}
}
function run(bell,parsed,mode,details){
 const {events,durationMs,avg}=parsed;
 const clocks=new Map(),timeline=[];
 let stacks=0,lastCombo=-Infinity,lastDrop=-Infinity;
 const totals={strike:0,drop:0,touch:0,wave:0,cooldown:0,broken:0,expired:0,reset:0,invalid:0};
 const hit={strike:0,impact:0,wave:0},unknown={impact:0,wave:0};
 for(const [i,{ms,action,id,target}] of events.entries()){
  let reason,source;
  if(stacks&&ms-lastCombo>=bell.comboExpiryMs){stacks=0;totals.reset++}
  if(action==='击'){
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
    clocks.set(id,opened(ms));totals.drop++;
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
  if(details)timeline.push({row:i+1,ms,id:id??null,reason,combo:stacks,landed:source?(target?target==='中':null):action==='击'?true:null})
 }
 const known=!unknown.impact&&!unknown.wave&&!totals.invalid;
 let windowDps=null,bySource=null;
 if(avg&&known){
  bySource=Object.fromEntries(Object.entries(hit).map(([k,n])=>[k,round(damage.scenario({
   hit:avg[k],rate:n*1000/durationMs,units:1,uptime:100
  },'hit').total)]));
  windowDps=round(Object.keys(hit).reduce((sum,k)=>sum+avg[k]*hit[k],0)*1000/durationMs)
 }
 return {mode,totals,hit,unknown,bySource,windowDps,...(details?{timeline}:{})}
}
function replay(bell,input){
 const parsed=parse(input);
 const cases=modes.map(mode=>run(bell,parsed,mode,true));
 const notes=[];
 if(cases.some(c=>c.totals.invalid))notes.push('有放钟或敲钟事件不符合基础条件，已暂停对应分支的伤害折算。请检查连击、冷却和钟编号。');
 if(cases.some(c=>c.unknown.wave||c.unknown.impact))notes.push('部分落钟或震波未注明是否打到目标，不能当作全部命中。');
 if(!parsed.avg)notes.push('未填三项最终平均伤害，仅统计事件。');
 if(cases.some(c=>c.totals.cooldown))notes.push('出现冷却内敲钟，结果受耐久扣除规则影响。');
 return {durationMs:parsed.durationMs,rows:parsed.events.length,cases,notes,source:'用户输入或实验假设，未核验实战来源',
  average:parsed.avg?{strike:parsed.avg.strike,impact:parsed.avg.impact,wave:parsed.avg.wave}:null,
  scope:'同一目标，从零连击开始。仅统计本段旋风击、落钟及震波。每次打击假设成功且增加一层连击，6 秒未续或侍从换组清零。以落地时刻检查放钟，忽略前摇。超并存上限暂停伤害折算。时间窗含停手。最终均伤须已含目标减伤、暴击、品质和辅助，绝不二次相乘。'}
}
module.exports={interval,replay};

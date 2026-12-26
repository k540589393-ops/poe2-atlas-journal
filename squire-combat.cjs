'use strict';
const data=require('./bell-data.cjs');
const {interval,replay}=require('./bell-replay.cjs');
const effectsConfig=require('./bell-effects.cjs');
const round=v=>Math.round(v*1e6)/1e6;
function check(ok,msg){if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})}
function link(p,params){
 const choices=p.skills.filter(g=>g.name==='圣焰羁绊'&&g.enabled!==false&&
  (!g.grantedBy||p.gear.some(it=>it.slot===g.grantedBy&&it.grants?.includes(g.name))));
 const g=choices.length===1?choices[0]:null;
 const grant=g?.grantedBy;
 if(!g||!Number.isSafeInteger(p.life)||p.life<=0)return null;
 const lv=String(g.level).match(/^(\d+)(?:\s*[(（](?:最高等级|Max Level)[)）])?$/);
 const rule=lv&&data.holyflameData(+lv[1],g.quality??0);
 if(!rule)return null;
 const extra=round(p.life*rule.lifePct/100);
 const uptime=params.linkPct??null;
 return {level:rule.level,source:grant||null,life:p.life,lifePct:rule.lifePct,extra,
  base:[rule.minFire,rule.maxFire],added:[round(rule.minFire+extra),round(rule.maxFire+extra)],
  linkPct:uptime,mean:uptime==null?null:round(((rule.minFire+rule.maxFire)/2+extra)*uptime/100),
  scope:'若圣焰羁绊确实连到侍从，按现装本体生命列出取整前攻击附加火伤。覆盖比例按受益攻击次数计算。未计入同杖指数，换装后的生命与羁绊强度须另核。'}
}

function effects(skills,recent,params){
 const attached=name=>skills.some(s=>s.name===name&&s.seen);
 const {feedingFrenzy:f,vorana:v,elementalArmament:e}=data.supportData;
 const feeding=attached('狂噬 II'),vorana=attached('沃拉娜的围城'),elemental=attached('元素军械 II');
 const isolated=params.isolated??null,fraction=params.elementalPct??null;
 check(isolated===null||typeof isolated==='boolean','请确认目标孤立状态，未知可留空。');
 check(fraction===null||Number.isFinite(fraction)&&fraction>=0&&fraction<=100,'请填元素军械生效前 0 至 100 的元素攻击伤害占比。');
 const factor=(alone,share,k=recent)=>round((1+k*.2)*(1+(feeding?f.minionDamageMorePct:0)/100)*
   (1+(vorana&&alone?v.isolatedHitMorePct:0)/100)*(1+(elemental?e.elementalAttackMorePct*share:0)/10000));
 const known=(!elemental||fraction!==null)&&(!vorana||isolated!==null);
 // One variable at a time. Hold the damage mix fixed across both targets.
 const span=(alone,k)=>[factor(alone,fraction??0,k),factor(alone,fraction??100,k)];
 const scenarios=[0,1,2].map(k=>({recent:k,grouped:span(false,k),isolated:span(true,k)}));
 return {feeding,vorana,elemental,recent,isolated,fraction,scenarios,
  selected:known?factor(isolated,fraction):null,
  low:factor(isolated??false,fraction??0),high:factor(isolated??true,fraction??100),
  minionTaken:round(.2*(1+(feeding?f.minionTakenMorePct:0)/100)),
  scope:'仅假设已连接的三种辅助都能生效。相对无这三辅助、近期未使用技能的同次击中。元素占比在元素军械前取值。场地、转伤、异常、命中及敌方抗性未纳入。承伤只计侍从自带效果与狂噬。不能把这些系数再乘到同杖指数或最终均伤。'}
}
function combat(p,skills,environment,params={}){
 check(params&&typeof params==='object'&&!Array.isArray(params),'请检查战斗参数。');
 check(params.linkPct==null||Number.isInteger(params.linkPct)&&params.linkPct>=0&&params.linkPct<=100,'圣焰羁绊覆盖比例应为 0 至 100 的整数。');
 const available=p.skills.filter(x=>x.name==='召唤侍从');
 const active=available.length===1&&available[0].enabled!==false;
 const notes=[];
 if(!active)notes.push('未确认唯一启用的召唤侍从，不能认定技能可以施放。');
 function gem(name,reader){
  const g=skills.find(x=>x.name===name&&x.seen);
  if(!active||!g)return null;
  const value=reader(g.level,g.quality??0);
  if(!value){notes.push(name+'有效等级或品质不在已校验范围。');return null}
  // Unavailable quality is not evidence for zero quality.
  if(g.quality==null){
   value.quality=null;
   if(name==='风雷钟')value.morePerHitPct=null;
   else value.stunMorePct=null;
   notes.push(name+'品质未同步，未计对应品质效果。')
  }
  return value
 }
 const whirling=gem('旋风击',data.whirlingData);
 const bell=gem('风雷钟',data.bellData);
 const wave=effectsConfig.settings(params,bell);
 const periods=[],tests=[150,250,300,400,600];
 if(params.periodMs!=null){
  check(Number.isInteger(params.periodMs)&&params.periodMs>=10&&params.periodMs<=6000,'敲钟间隔应为 10 至 6000 毫秒。');
  if(!tests.includes(params.periodMs))tests.push(params.periodMs)
 }
 if(bell){
  for(const ms of tests.sort((a,b)=>a-b)){
   const {cases}=interval(bell,ms);
   periods.push({ms,all:cases[0].waves,ready:cases[1].waves})
  }
  notes.push('普通品质与奇术深造分开计算。骑士不计奇术深造额外品质。每种元素异常的额外伤害只作用于钟的物理部分。')
 }else notes.push('未确认风雷钟及其等级，跳过敲钟模拟。');
 const requested=params.replay;
 if(requested!=null)check(requested&&whirling&&bell,'回放需要启用的召唤侍从、已连接的旋风击和风雷钟，以及两种技能的有效等级。');
 const holyflame=active?link(p,params):null;
 if(!holyflame&&params.linkPct!=null)notes.push('未确认圣焰羁绊及其来源与等级，忽略覆盖输入。');
 return {model:'CN-1.0-bell/1',whirling,bell,active,notes,wave,
  supports:active?effects(skills,environment.recent,params):null,holyflame,
  periods,custom:bell&&params.periodMs!=null?interval(bell,params.periodMs):null,
  replay:requested?replay(bell,requested,wave.elements):null,
  limit:'单钟等间隔试验从落地后一个间隔开始，存续区间左闭右开。all 表示冷却内敲钟也扣次数，ready 仅成功触发扣次数。两种假设独立展示，均非实测。旋风击动作数无法推出敲钟数，震波次数无法推出目标命中数。'}
}
// Do not embed a user-provided event log or trace in a model prompt.
function summary(result){
 const {custom,replay:run,...facts}=result;
 return {...facts,replay:run?{...run,cases:run.cases.map(({timeline,...row})=>row)}:null}
}
module.exports={combat,summary,effects,link};

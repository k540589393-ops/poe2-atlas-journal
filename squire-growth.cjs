'use strict';
const {passives,depth}=require('./squire-growth-paths.cjs');
const {bellData,whirlingData,supportData}=require('./bell-data.cjs');
const limits='最多六个普通点，含过路成本，按已识别的伙伴、召唤生物和在场友军伤害试算。自动选择优先增幅下界、上界、再省点。预览按现装，联合试穿另计。未计洗点、武器专精、属性选择、范围或技能保留变更。每级试算均指有效技能等级变化，未确认获取来源、属性需求和价格，不能当成可购买的宝石等级。';
const good=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const round=v=>Math.round(v*100000)/100000;
function config(input={}){
 const x=input??{};
 good(typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>['available','whirling','bell','path'].includes(k)),'请检查天赋和技能对照参数。');
 good(x.available==null||Number.isInteger(x.available)&&x.available>=0&&x.available<=150,'可用普通天赋应为 0 至 150 的整数。');
 for(const k of ['whirling','bell'])good(x[k]==null||Number.isInteger(x[k])&&x[k]>=0&&x[k]<=5,'技能试算只接受 0 至 5 级的额外有效等级。');
 if(x.path!=null)good(Array.isArray(x.path)&&x.path.length>0&&x.path.length<=depth&&new Set(x.path).size===x.path.length&&
  [...x.path].every(id=>Number.isInteger(id)&&id>0&&id<=65535),'指定天赋路线须按顺序填写 1 至 6 个不同节点编号。');
 return {available:x.available??null,whirling:x.whirling??0,bell:x.bell??0,...(x.path?{path:x.path.slice()}:{})}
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

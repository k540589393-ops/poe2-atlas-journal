'use strict';
const {coverage}=require('./squire-output.cjs');
// Read-only stat scenarios. Combat values here stop at the resistance layer.
// Do not feed their result back into equipment search or a subsequent scene.
const attackPct=[40,44,49,53,58,63,68,73,77,82,87,93,100,106,114,122,131,141,152,163,176,190,204,220,237,255,275,296,319,344,370,399,430,463,499,537,579,624,672,724];
function options(input={}){
 const read=(k,max,base=0)=>{
  const n=input?.[k]??base;
  if(!Number.isInteger(n)||n<0||n>max)throw Object.assign(Error(k),{publicMessage:'环境参数越界。请核对减抗、抗性上限惩罚、单次伤害和技能等级。'});
  return n
 };
 const weights=coverage(null,input?.weights).weights;
 return {penalty:read('penalty',100),maxPenalty:read('maxPenalty',30),hit:read('hit',10000000,1000),recent:read('recent',2),whirling:read('whirling',40),...(weights?{weights}:{})}
}
function simulate(c,r,output,attrs,trial=[]){
 const {penalty,maxPenalty,hit,recent,whirling}=c.environment;
 const flag=c.tree.banner;
 const stages=[];
 function frame(id,label,totals,caps){
  if(!totals||!caps)return;
  const max=caps.map(x=>x-maxPenalty),uncapped=totals.map(v=>v-penalty);
  const effective=uncapped.map((v,i)=>Math.min(v,max[i]));
  const taken=effective.map(v=>Math.round(hit*(100-v))/100);
  stages.push({id,label,uncapped,max,effective,taken,shortfall:max.map((v,i)=>v-effective[i])})
 }
 const uncertain=!!r.purityAtRisk||r.source.includes('需重新校准');
 const hasBase=!!r.neutralAfter;
 frame('current',r.source,r.total,r.caps);
 if(hasBase&&r.permanent){
  const noFlagCaps=c.baseMax.map(n=>Math.min(90,75+n));
  frame('off','关闭常驻旗帜',r.neutralAfter,noFlagCaps);
  if(flag.perBanner!=null&&flag.multiplier!=null){
   for(const name of flag.linked){
    const bonus=Math.floor(flag.perBanner)*(flag.linked.length-1);
    const m=name==='恐怖战旗'?0:Math.floor(flag.effects.maxEleRes||0);
    frame('without:'+name,'少一面「'+name+'」',r.neutralAfter.map(n=>n+bonus),c.baseMax.map(n=>Math.min(90,75+n+m)))
   }
  }
 }
 if(uncertain&&r.purityAtRisk?.length){
  const stripped=r.total.slice();
  for(const g of r.purityAtRisk)stripped[g.element]-=g.base;
  frame('withoutPurity','若失去原净化 · 只扣基础值',stripped,r.caps)
 }
 const skill=c.skills.find(g=>g.name==='旋风击'&&g.seen);
 const level=skill?.level,base=attackPct[level-1]??null,goal=whirling||level,projected=attackPct[goal-1]??null;
 const factor=base&&projected?projected/base:null;
 const attack=[];
 if(output.estimate.ok)for(const [id,label] of [['inside','在场并吃到战旗'],['presenceOnly','仅在场'],['bannerOnly','仅战旗范围内'],['outside','两者都没有']]){
  const row=output.estimate[id];if(!row)continue;
  const before=row.before.index,after=row.after.index;
  attack.push({id,label,before,after,changePct:row.gainPct,withLevelPct:factor!=null?Math.round(((1+row.gainPct/100)*factor-1)*10000)/100:null})
 }
 const cautions=[];
 if(!r.confirmed)cautions.push('常驻总抗未实测，不能把推算的溢出当作可卸下的抗性。');
 if(!r.capConfirmed)cautions.push('抗性上限来自已识别的装备、珠宝及恐怖战旗，仍为估算。');
 if(!hasBase&&r.permanent)cautions.push('缺未计旗帜的独立基线，不从有旗面板倒推关旗结果。');
 if(uncertain)cautions.push('光环来源有变化。原实测失效，新技能与精魂未确认。');
 if(!output.estimate.ok)cautions.push('缺少可核对的侍从装备。仅显示旋风击基础倍率和词缀对照。');
 if(c.tree.unknown.length||c.tree.stale||c.tree.campaign.unresolved)cautions.push('部分天赋或剧情选择未核实，缺失效果未纳入。');
 if(trial.length&&attrs.str!==c.tree.companionStrength&&c.tree.sturdyAlly)cautions.push('伙伴继承的力量发生变化，未换算成伤害。');
 const spread=coverage(output.estimate,c.environment.weights);
 if(spread.ok&&spread.minPct<0&&spread.maxPct>0)cautions.push('有些站位的攻击指数会下降。请按实际站位时长核对，避免只看最高收益。');
 return {model:'CN-1.0-squire/1',settings:c.environment,stages,attack,cautions,coverage:spread,
  companionStr:c.tree.sturdyAlly?attrs.str:null,
  skill:{level:level||null,base,goal:goal||null,projected,gainPct:factor?Math.round((factor-1)*10000)/100:null,recent,morePct:recent*20},
  scope:'分别承受一次单元素伤害，只结算抗性层。输入惩罚为额外假设，不扣剧情，不含穿透、护甲、格挡和其他减伤。输出仅为同节杖攻击指数，等级试算只改旋风击基础倍率，技能需求、命中、风雷钟及总 DPS 未验证。'}
}
module.exports={options,simulate,attackPct};

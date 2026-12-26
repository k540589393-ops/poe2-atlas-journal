'use strict';

// All contrasts share one reference. Summon Squire is not a supported PoB2 DPS source.
const damage=require('./dps.js');
const modKeys=['minionDamage','minionSpeed','minionCrit','minionCritDamage',
 'allyDamage','allySpeed','allyCrit','allyCritDamage','allyFlat'];
const forms=new Map([
 ['召唤生物的伤害','minionDamage'],
 ['召唤生物的攻击和施法速度','minionSpeed'],
 ['召唤生物的攻击速度','minionSpeed'],
 ['召唤生物的暴击率','minionCrit'],
 ['召唤生物的暴击伤害加成','minionCritDamage'],
 ['在场的友军造成的伤害','allyDamage'],
 ['在场的友军的攻击速度','allySpeed'],
 ['你和在场的友军攻击速度','allySpeed'],
 ['在场的友军的暴击几率','allyCrit'],
 ['在场的友军的暴击率','allyCrit'],
 ['在场的友军的暴击伤害加成','allyCritDamage']
]);
// A line must match in full. In particular, neither player attack rolls nor
// modifiers conditional on hitting recently qualify as always-on minion damage.
function modsFromLines(lines,typed){
 const mods=Object.fromEntries(modKeys.map(k=>[k,0]));
 mods.ignored=[];
 if(!Array.isArray(lines))return {...mods,ignored:['请按行提供国服装备词缀。']};
 for(const line of lines){
  if(typeof line!=='string')continue;
  for(const raw of line.split(/\r?\n/)){
   const t=raw.normalize('NFKC').replace(/\s+/g,'').replace(/\((?:rune|desecrated|implicit|fractured|enchant|crafted)\)$/i,'');
   const m=/^(.+?)(提高|降低)(\d{1,4}(?:\.\d+)?)%$/.exec(t);
   const key=m&&forms.get(m[1]);
   if(key){mods[key]+=Number(m[3])*(m[2]==='提高'?1:-1);continue}
   const flat=/^在场的友军附加(\d{1,5})(?:-|–|至)(\d{1,5})攻击(物理|闪电|冰霜|火焰|混沌)伤害$/.exec(t);
   if(flat&&+flat[2]>=+flat[1]){
    const value=(+flat[1]+ +flat[2])/2;
    mods.allyFlat+=value;
    if(typed){
     const key={物理:'physical',闪电:'lightning',冰霜:'cold',火焰:'fire',混沌:'chaos'}[flat[3]];
     const range=((typed.ranges??={})[key]??=[0,0]);
     range[0]+=Number(flat[1]);range[1]+=Number(flat[2])
    }
    if(typed&&/攻击(?:火焰|冰霜|闪电)伤害$/.test(t))typed.elemental=(typed.elemental||0)+value;
    continue
   }
   if(/召唤生物|友军|光环|在场范围|伙伴/.test(t)&&/攻击|伤害|速度|暴击|等级|命中|范围|幅度/.test(t)){
    mods.ignored.push(raw.trim().slice(0,160))
   }
  }
 }
 return mods
}

const round=n=>Math.round(n*1e4)/1e4;
const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function terms(raw,keys){
 if(!record(raw)||Object.keys(raw).some(k=>!keys.includes(k)&&k!=='ignored'))return null;
 if('ignored' in raw&&(!Array.isArray(raw.ignored)||raw.ignored.some(x=>typeof x!=='string')))return null;
 const result={};
 for(const k of keys){
  const n=Object.hasOwn(raw,k)?raw[k]:0;
  if(!valid(n,/flat/i.test(k)?0:-10000,100000))return null;
  result[k]=n
 }
 return result
}
const unavailable=reason=>({ok:false,dps:null,inside:null,outside:null,presenceOnly:null,bannerOnly:null,limits:[reason]});

function compareSquireOutput(request,replacement,afterContext){
 if(!record(request))return unavailable('需要同一把侍从节杖及换装前后词缀。');
 const {weapon:w,maligaro,before,after,recentSkills=0,gloveCrit=20}=request;
 if([w,replacement===undefined?w:replacement].some(x=>!record(x)||!valid(x.dps,0.01,1e6)||!valid(x.aps,0.01,100)||!valid(x.crit,0,100)))
  return unavailable('请先确认侍从节杖当前镶嵌下的武器面板总秒伤、每秒攻击次数和暴击率。');
 if(maligaro!==true)return unavailable('尚未确认侍从使用固定 250% 暴击伤害加成的马雷格罗的玫红手套。仅展示词缀。');
 if(!valid(gloveCrit,20,30))return unavailable('手套暴击率提高值超出普通版 20% 至 30% 的范围，需单独核对。');
 if(!Number.isInteger(recentSkills)||!valid(recentSkills,0,2))
  return unavailable('该对照只支持过去 8 秒实际使用旋风击、风雷钟中的 0 至 2 种。');
 const a=terms(before,modKeys),b=terms(after,modKeys);
 const base=terms(request.base===undefined?{}:request.base,['damage','speed','crit','flat']);
 if(!a||!b||!base)return unavailable('请核对换装前后词缀和共用增幅。数值需为有限数字。');
 // Keep the old weapon and its own baseline as the single denominator.
 // A changed link supplies flat damage even outside both aura ranges.
 const prior={flat:base.flat,gloveCrit,recentSkills};
 const post=afterContext===undefined?prior:afterContext;
 if(!record(post)||!valid(post.flat,0,100000)||!valid(post.gloveCrit,20,30)||
  !Number.isInteger(post.recentSkills)||!valid(post.recentSkills,0,2))
  return unavailable('请核对换装后的羁绊点伤、手套暴击率与近期技能数。');
 const limits=[
  afterContext?'以现装为共同基准对照两套本体装备和侍从节杖，固定旋风击等级。':
   replacement?'仅替换侍从节杖，固定旋风击等级与辅助。':'同一侍从节杖、同等级旋风击和相同辅助下的攻击指数。只对比已识别词缀，未计算总 DPS。',
  '假设命中率 100%，各类点伤同权。未计敌人减伤、属性转伤、技能等级变化、风雷钟额外命中及实战覆盖率。',
  '手套固定暴击伤害加成 250%，暴击总倍率 3.5，额外暴击伤害加成不叠加。'
 ];
 if(request.gloveCrit===undefined)limits.push('手套暴击率提高按普通版低值 20% 试算，另计固定 5% 攻速。');
 if(!request.base||Object.keys(base).some(k=>!Object.hasOwn(request.base,k)))
  limits.push('未提供的共用天赋、属性和其他装备加成按零隔离，实际增幅和排名可能变化。');
 if(request.recentSkills===undefined)limits.push('未确认过去 8 秒侍从实际使用的不同技能数，暂不计该项总增。');
 if(before.ignored?.length||after.ignored?.length)limits.push('部分条件或未支持词缀已排除，请查看 ignored 清单。');
 // PoB2 v0.26.0 WhirlingAssaultPlayer has +1.50s attack time. This gives
 // uses per second in isolation, never hits per second for this multi-hit skill.
 if(request.flags){
  if(!Array.isArray(request.flags)||request.flags.length!==2||![0,1].every(i=>{
   const f=request.flags[i];
   return record(f)&&['attackSpeed','attackDamageMore'].every(k=>!Object.hasOwn(f,k)||valid(f[k],0,100000))
  }))return unavailable('请核对换装前后的战旗攻击加成。无战旗时使用空词缀。');
  limits.push('在场档同时计入权杖和已配置的常驻战旗，离场档两者都不计。两个范围可能不同，另列只受在场加成和只受战旗加成的情况。')
 }
 function value(mods,presence,context,flag={},staff=w){
  const weaponHit=staff.dps/staff.aps,attackTime=1/staff.aps+1.5;
  const extra=k=>presence?mods[k]:0;
  const flat=context.flat+extra('allyFlat');
  const inc=base.damage+mods.minionDamage+extra('allyDamage');
  const speed=base.speed+5+mods.minionSpeed+extra('allySpeed')+(flag.attackSpeed||0);
  const crit=base.crit+context.gloveCrit+mods.minionCrit+extra('allyCrit');
  if(speed<=-100||inc<=-100)return null;
  const critChance=Math.max(0,Math.min(100,Math.round(staff.crit*(100+crit))/100));
  const aps=(1+speed/100)/attackTime;
  const expected=(weaponHit+flat)*(1+inc/100)*(1+2.5*critChance/100)*(1+0.2*context.recentSkills)*(1+(flag.attackDamageMore||0)/100);
  return {raw:expected*aps,critChance,aps:round(aps),flat,damageInc:inc,speedInc:speed,critInc:crit}
 }
 const reference=value(terms({},modKeys),false,{...prior,recentSkills:0});
 if(!reference)return unavailable('请核对基础攻速和伤害提高值。');
 function scene(presence,banner){
  const flags=banner?request.flags:undefined;
  const old=value(a,presence,prior,flags?.[0]),next=value(b,presence,post,flags?.[1],replacement);
  if(!old||!next)return null;
  const show=({raw,...stats})=>({...stats,index:round(100*raw/reference.raw)});
  const change=damage.compare({total:old.raw,peak:old.raw},{total:next.raw,peak:next.raw});
  return {before:show(old),after:show(next),gainPct:round(change.changePct)}
 }
 const inside=scene(true,true),outside=scene(false,false);
 if(!inside||!outside)return unavailable('词缀合计使攻击速度或伤害不再为正，无法比较。');
 const presenceOnly=scene(true,false),bannerOnly=scene(false,true);
 return {ok:true,dps:null,inside,outside,presenceOnly,bannerOnly,limits,ignored:{before:before.ignored||[],after:after.ignored||[]},
  inputs:{weapon:{dps:w.dps,aps:w.aps,crit:w.crit},base,gloveCrit,recentSkills,critMultiplier:3.5,skillTimeAdded:1.5}}
}
// The four mutually exclusive states use a common same-weapon reference.
// Use the reported indices (four decimal places) for both the range and
// the blend so that the result also reproduces from a saved JSON contrast.
const positions=['inside','presenceOnly','bannerOnly','outside'];
function coverage(estimate,weights){
 let shares=null;
 if(weights!=null){
  if(!Array.isArray(weights)||weights.length!==4||!positions.every((_,i)=>
   Object.hasOwn(weights,i)&&Number.isInteger(weights[i])&&valid(weights[i],0,100))||
   weights.reduce((a,b)=>a+b,0)!==100){
   const message='请按双重覆盖、仅在场、仅战旗、均未覆盖的顺序填写四个 0 至 100 的整数百分比，合计须为 100%。';
   throw Object.assign(Error(message),{publicMessage:message})
  }
  shares=weights.slice()
 }
 const result={ok:false,minPct:null,maxPct:null,weightedPct:null,before:null,after:null,weights:shares,reason:null};
 if(estimate?.ok!==true){
  const hint=estimate?.limits?.[0];
  result.reason=typeof hint==='string'&&hint?hint:'缺少同一把侍从节杖的换装前后攻击指数。';
  return result
 }
 // Sum integer units of 0.0001 index-points times whole percentages. Retain
 // all six places in the final indices and round only the displayed gain.
 const units=value=>Number.isFinite(value)&&value>0?Math.round(value*1e4):0;
 const gain=(a,b)=>round(damage.compare({total:a,peak:a},{total:b,peak:b}).changePct)||0;
 const changes=[];
 let before=0,after=0;
 for(const [i,key] of positions.entries()){
  const scene=estimate[key],a=units(scene?.before?.index),b=units(scene?.after?.index);
  if(!Number.isSafeInteger(a*100)||!Number.isSafeInteger(b*100)||!a||!b){
   result.reason='四种站位的攻击指数不完整、非正或超出可用精度，无法对照覆盖率。';
   return result
  }
  changes.push(gain(a,b));
  if(shares){before+=a*shares[i];after+=b*shares[i]}
 }
 result.ok=true;
 result.minPct=Math.min(...changes);
 result.maxPct=Math.max(...changes);
 if(shares){
  result.before=before/1e6;
  result.after=after/1e6;
  result.weightedPct=gain(before,after)
 }
 return result
}
module.exports={compareSquireOutput,modsFromLines,coverage};

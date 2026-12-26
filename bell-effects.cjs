'use strict';
// Only an observed element on the bell can enable this effect. Whirling
// Assault and the landing impact do not inherit the shockwave effect.
const names={火:'fire',冰:'cold',电:'lightning'};
const options=['无','火','冰','电','火冰','火电','冰电','火冰电'];
function check(ok,msg){if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})}
function validate(s){
 if(s==null)return null;
 check(typeof s==='string'&&s.length<=3&&(s==='无'||s.length>0&&[...s].every(c=>Object.hasOwn(names,c))&&new Set(s).size===s.length),
  '钟上异常请填无或不重复的火、冰、电组合。每种元素最多按一种异常试算。');
 return s==='无'?s:Object.keys(names).filter(k=>s.includes(k)).join('')
}
function settings(input,bell){
 const elements=validate(input.bellElements);
 const stacks=input.bellStacks??0;
 check(Number.isInteger(stacks)&&stacks>=0&&stacks<=(bell?.hitLimit??10),'单次震波的品质层数应为不超过钟受击上限的非负整数。');
 check(!(stacks&&bell?.morePerHitPct==null),'风雷钟品质未知，不能指定品质层数。');
 const convert=input.convert??{};
 const allowed=['fire','cold','lightning','chaos'];
 check(convert&&typeof convert==='object'&&!Array.isArray(convert)&&
  Object.keys(convert).every(k=>allowed.includes(k)&&Number.isFinite(convert[k])&&convert[k]>=0)&&
  Object.values(convert).reduce((s,n)=>s+n,0)<=100,'侍从物理转伤只支持火、冰、电、混沌，合计须在 0 至 100% 之间。');
 return {elements,stacks,convert:{...convert}}
}
// Input endpoints already include all common multipliers. Physical damage
// converted or gained as an element also receives Elemental Armament.
// Companion cold/chaos gains apply together and do not feed one another.
function apply(raw,mod,elements){
 if(!mod)return raw;
 const {convert,elemental,extraCold,extraChaos,per}=mod;
 const added=elements&&elements!=='无'?[...elements].map(c=>names[c]):[];
 if(!added.length&&!Object.keys(convert).length)return raw;
 const parts={...raw};
 const total=Object.values(convert).reduce((a,b)=>a+b,0);
 if(total)parts.physical=raw.physical.map(n=>n*(100-total)/100);
 for(const key of ['fire','cold','lightning','chaos']){
  const gained=added.includes(key)?per:0;
  // The bell skill gains before the external stage. This extra pool
  // can contribute to the external "all damage as extra" properties.
  const tree=key==='cold'?extraCold:key==='chaos'?extraChaos:0;
  const pct=(convert[key]??0)+gained+added.length*per*tree/100;
  if(pct)parts[key]=raw[key].map((n,i)=>n+raw.physical[i]*pct/100*(key==='chaos'?1:elemental))
 }
 return parts
}
function snapshot(b,elements,bell){
 return {elements:elements??null,contacts:b.contacts,spent:b.spent,last:b.spent===bell.hitLimit}
}
module.exports={options,validate,settings,apply,snapshot};

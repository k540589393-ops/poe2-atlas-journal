'use strict';
const {link}=require('./squire-combat.cjs');
const skill='圣焰羁绊';
const unknown=reason=>({mode:'unknown',before:null,after:null,
 note:reason+'。本次对照两边均暂不计圣焰羁绊。'});

// Fixed life and strength are already netted by the outfit calculator,
// including the second copy of a mirrored ring. Only compare other effects.
function effects(gear){
 const lines=(gear?.mods||[]).map(m=>m.normalize('NFKC').replace(/\s+/g,'')
   .replace(/\((?:rune|desecrated|implicit|explicit|crafted)\)$/i,''));
 const key=re=>lines.filter(m=>re.test(m)&&!/(?:召唤生物|侍从|同伴|敌人|Minions?|Companions?|Enemies)/i.test(m))
   .filter(m=>!/^([+-]?\d+生命上限|生命上限[+-]?\d+)$/.test(m))
   .sort().join('\n');
 return {
  life:key(/生命上限|最大生命|生命最大值|maximumlife|(?:生命|life).*(?:转化|转换|取代|instead|convert)|(?:转化|转换|取代|instead|convert).*(?:生命|life)/i),
  strength:key(/(?:力量|所有属性|strength|attributes?).*%|%.*(?:力量|所有属性|strength|attributes?)/i)
 };
}

// A trial state can share the original combat object. Its existence alone
// does not prove the replacement grants the same skill at the same level.
function adjustLink(p,c,next,items,attrs,lifeDelta,observedLife){
 const old=c?.combat?.holyflame;
 if(!old)return {mode:'absent',before:null,after:null,note:null};
 const before=structuredClone(old);
 const fresh=next?.combat?.holyflame;
 const grant=old.source&&items.find(g=>g.slot===old.source);
 let active=old;
 if(grant){
  if(!Array.isArray(grant.grants))return unknown('换下了授予圣焰羁绊的装备，新装备是否授予该技能待确认');
  if(!grant.grants.includes(skill))return {mode:'lost',before,after:null,
   note:'替换装备不再授予圣焰羁绊，仅换前计入该加成。'};
  if(!fresh||fresh===old||fresh.source!==grant.slot)
   return unknown('新装备也授予圣焰羁绊，但换后技能等级待确认');
  active=fresh;
 }
 if(!old.source&&items.some(i=>p.gear.some(g=>g.slot===i.slot&&g.grants?.includes(skill))))
  return unknown('改动的装备可授予圣焰羁绊，当前技能来源待确认');
 const measured=observedLife!=null;
 if(measured&&(!Number.isSafeInteger(observedLife)||observedLife<=0))
  return unknown('换后生命上限实测值无效，请填写正整数');
 if(!measured){
  const changes=new Set();
  // A passive point adjustment also changes strength in staff-only trials.
  if(Number.isFinite(p.str)&&Number.isFinite(attrs?.str)?attrs.str!==p.str:items.length>0)changes.add('本体力量');
  if(lifeDelta!==0&&(items.length||lifeDelta!=null))changes.add('固定生命');
  for(const item of items){
   const a=effects(p.gear.find(g=>g.slot===item.slot)),b=effects(item);
   if(a.life!==b.life)changes.add('生命上限倍率、转化或其他生命词缀');
   if(a.strength!==b.strength)changes.add('力量倍率');
  }
  if(changes.size)return unknown([...changes].join('、')+'发生变化或待核，请实测这组装备换齐后的本体生命上限');
 }
 if(!measured&&active===old)return {mode:'same',before,after:structuredClone(old),note:null};
 // Use the existing rule and rounding for both scenarios. Reconstruct only
 // the selected active skill, never the archived weapon group's other grant.
 const source=active.source;
 const after=link({life:measured?observedLife:old.life,
  skills:[{name:skill,level:active.level,grantedBy:source}],
  gear:source?[{slot:source,grants:[skill]}]:[]},{linkPct:active.linkPct});
 if(!after)return unknown('换后圣焰羁绊等级或生命上限待核');
 return {mode:measured?'observed':'same',before,after,note:null};
}
module.exports={adjustLink};

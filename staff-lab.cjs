'use strict';
// Local experiments for the companion's quarterstaff. Never put a staff in
// the player's sceptre slot or forward raw clips / trade identifiers to AI.
const {parseStaff}=require('./staff-import.cjs');
const {weaponRules}=require('./squire-weapon-rules.cjs');
const {compareSquireOutput,coverage}=require('./squire-output.cjs');
const {supportData}=require('./bell-data.cjs');
const hits=require('./squire-hits.cjs');
const expectation=require('./squire-expectation.cjs');
const own=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const check=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const currencies=['divine','exalted','chaos'];
const positions=['inside','presenceOnly','bannerOnly','outside'];
const average=([a,b])=>(a+b)/2;
const round=n=>Math.round(n*10000)/10000;
const pct=(a,b)=>a>0?round(100*(b/a-1)):null;
const panel=({dps,aps,crit})=>({dps,aps,crit});
function limits(input,strategy,values){
 const allowed={};
 for(const k of currencies){
  const n=values?.[k]??0;
  check(Number.isInteger(n)&&n>=0&&n<=99999,'每个币种填 0 到 99999 的整数。');
  if(!n||strategy.budget===0)continue;
  const cap=input.targets?.price;
  allowed[k]=k==='exalted'?Math.min(n,strategy.budget??999,Number.isInteger(cap)&&cap>0?cap:10):n
 }
 return allowed
}
function prepare(input,strategy,playerLevel){
 const raw=input.squire?.staff;
 if(raw==null)return null;
 check(own(raw)&&(!raw.panel||own(raw.panel))&&(!raw.budget||own(raw.budget)),'请检查侍从节杖输入。');
 const candidates=raw.candidates??[];
 check(Array.isArray(candidates)&&candidates.length<=3,'手动对照每次最多三把候选节杖。');
 const current=raw.current==null?null:parseStaff(raw.current);
 check(current||raw.observed==null,'填写当前侍从技能等级时请同时粘贴现用节杖。');
 if(current)current.observed=hits.observed(raw.observed);
 check(current||raw.precision==null,'填写侍从命中数据前请粘贴现用节杖。');
 if(current)current.precision=expectation.read(raw.precision);
 const budget=limits(input,strategy,raw.budget??input.wallet);
 if(input.wallet)for(const k of currencies){
  if(budget[k]!=null){
   const n=Math.min(budget[k],limits(input,strategy,input.wallet)[k]||0);
   if(n)budget[k]=n;else delete budget[k]
  }
 }
 if(raw.panel!=null)weaponRules({panel:raw.panel});
 const options=candidates.map(x=>{
  check(own(x),'请按件粘贴节杖。');
  if(x.currency!=null||x.price!=null)check(currencies.includes(x.currency)&&Number.isFinite(x.price)&&x.price>0&&x.price<=99999,
   '节杖报价请同时提供正数价格与崇高石、混沌石或神圣石。');
  return {item:{...parseStaff(x.text),observed:hits.observed(x.observed),precision:expectation.read(x.precision)},currency:x.currency??null,price:x.price??null}
 });
 return {current,options,budget,targets:expectation.enemies(raw,playerLevel),
  panel:raw.panel==null?undefined:Object.fromEntries(['str','dex','int'].map(k=>[k,raw.panel[k]]))}
}
function describe(item,c){
 const r=weaponRules({companion:c.companion,panel:c.staff?.panel,req:item,mods:item.mods,skills:c.skills});
 const elemental=['fire','cold','lightning','untyped'].reduce((n,key)=>n+average(item[key]),0);
 const extraCraft=item.mods.some(m=>/额外.*工艺|工艺.*额外/.test(m));
 // Keep only structured flags in AI summaries. A total of two sockets still
 // says nothing about which ones are bonded or available for replacement.
 const warnings=[...item.warnings],risks=[];
 if(item.sockets==null)risks.push('unknownSockets');
 else if(item.sockets<2){
  risks.push('tooFewSockets');
  warnings.push('显示的插槽少于原攻略需要的两个，请先核对镶嵌方案。')
 }
 if(item.rarity==null)risks.push('unknownRarity');
 risks.push(...item.states);
 if(extraCraft){
  risks.push('extraCraft');
  warnings.push('发现额外工艺词缀。先保留镶嵌，换掉提供工艺的镶嵌物可能影响已有词缀。')
 }
 return {...panel(item),name:item.name,base:item.base,physical:average(item.physical),elemental,chaos:average(item.chaos),
  basis:hits.read(item,c,r.bonus),precision:item.precision??null,
  sockets:item.sockets??null,rarity:item.rarity,states:item.states,risks,extraCraft,warnings,
  requirements:{needs:r.needs,available:r.available,source:r.source,short:r.short,wearable:r.wearable},
  levels:{attack:r.attackLevel,melee:r.meleeLevel,bonus:r.bonus,verified:false,possibilities:r.skills.map(x=>({
   skill:x.name,base:x.level,assumed:x.assumed?.level??null,
   ...x.name==='旋风击'?{attack:x.assumed?.attackPct??null}:{impact:x.assumed?.impactPct??null,wave:x.assumed?.shockwavePct??null}
  }))},notes:r.notes}
}
// The unequipped staff panel already includes inherited Strength. Carry only
// the change in the owner's Strength through each body gear replacement.
function retained(c,before,after){
 const item=c?.staff?.current;
 if(!item||item.strReq===0||c.tree.sturdyAlly!==true||c.tree.stale||after.str>=before.str)return;
 const strength=c.staff.panel?.str;
 const prefix='顽强的战友使侍从继承的力量减少 '+(before.str-after.str)+'。';
 if(!Number.isInteger(strength)||item.strReq==null)return {message:prefix+'保留节杖的需求或卸杖力量待核对。'};
 const missing=item.strReq-(strength+after.str-before.str);
 if(missing>0)return {missing,message:prefix+'保留的侍从节杖还缺 '+missing+' 力量。'}
}
// Apply typed gains once from the unmodified base, before elemental attack
// support. No conversion or enemy resistance is inferred from panel colours.
function side(c,common,item){
 if(!own(c?.parameters)||!own(c?.tree)||!own(common?.mods)||!own(common?.banner)||!own(item))
  return {reason:'缺少侍从节杖、本体攻击词缀或战旗配置。'};
 if(c.parameters.maligaro!==true)return {reason:'未确认侍从的马雷格罗手套，暂不计算暴击期望。'};
 if(!c.combat?.whirling)return {reason:'未确认侍从的旋风击等级。'};
 if(item.requirements?.wearable===false)return {reason:'节杖与侍从穿戴要求冲突。'};
 if(!Number.isFinite(item.aps)||item.aps<=0||!Number.isFinite(item.crit))
  return {reason:'缺少有效的侍从节杖攻速或暴击率。'};
 const {mods,elementalFlat,banner}=common;
 const supports=c.combat.supports,link=c.combat.holyflame;
 const nonnegative=v=>Number.isFinite(v)&&v>=0;
 const {allyFlat=0}=mods;
 if(![item.physical,item.elemental,item.chaos,elementalFlat,allyFlat,
  c.tree.extraCold??0,c.tree.extraChaos??0].every(nonnegative)||elementalFlat>allyFlat)
  return {reason:'请核对节杖伤害、额外冰霜混沌和在场元素点伤。'};
 if(link!=null&&(!own(link)||!Array.isArray(link.added)||link.added.length!==2||
  !nonnegative(link.added[0])||!nonnegative(link.added[1])||link.added[0]>link.added[1]||
  (link.linkPct!=null&&(!nonnegative(link.linkPct)||link.linkPct>100))))
  return {reason:'请核对圣焰羁绊附加伤害和覆盖比例。'};
 const e=supports?.elemental?supportData.elementalArmament.elementalAttackMorePct/100:0;
 const base=1+(c.tree.extraCold??0)*(1+e)/100+(c.tree.extraChaos??0)/100;
 const scaled=(all,elemental)=>all*base+elemental*e;
 const weapon={aps:item.aps,crit:item.crit,dps:scaled(item.physical+item.elemental+item.chaos,item.elemental)*item.aps};
 const fixed={...mods,allyFlat:scaled(allyFlat,elementalFlat)};
 const flat=pct=>{
  const fire=link?average(link.added)*pct/100:0;
  return scaled(fire,fire)
 };
 return {weapon,fixed,banner,flat,link}
}
function joint(c,next,commonBefore,commonAfter,a,b){
 const old=side(c,commonBefore,a),now=side(next,commonAfter,b);
 if(old.reason||now.reason)return {ok:false,reason:old.reason||now.reason};
 const {gloveCrit=20,recentSkills=0}=next.parameters;
 // Unknown coverage is varied together, not optimised for the candidate.
 // A measured value, or absence of a link, belongs to that side alone.
 const fractions=[old,now].some(s=>s.link&&s.link.linkPct==null)?[0,100]:[0];
 const cases=[];
 for(const assumed of fractions){
  const rate=s=>s.link?s.link.linkPct??assumed:null;
  const left=rate(old),right=rate(now);
  const estimate=compareSquireOutput({...c.parameters,weapon:old.weapon,before:old.fixed,after:now.fixed,
   flags:[old.banner,now.banner],base:{damage:0,speed:0,crit:0,flat:old.flat(left)}},now.weapon,
   {flat:now.flat(right),gloveCrit,recentSkills});
  const blend=coverage(estimate,c.environment?.weights);
  if(!blend.ok)return {ok:false,reason:blend.reason};
  const scenes=positions.map(key=>{
   const {before,after,gainPct}=estimate[key];
   return {key,gainPct,crit:[before.critChance,after.critChance],uses:[before.aps,after.aps]}
  });
  const rates=left===right?{linkPct:left}:{linkPct:null,linkPctBefore:left,linkPctAfter:right};
  cases.push({...rates,scenes,minPct:blend.minPct,maxPct:blend.maxPct,weightedPct:blend.weightedPct})
 }
 return {ok:true,cases,minPct:Math.min(...cases.map(x=>x.minPct)),maxPct:Math.max(...cases.map(x=>x.maxPct))}
}
function study(c,common,feed){
 const a=c.staff?.current?describe(c.staff.current,c):null;
 const options=feed?.offers.map(o=>({item:parseStaff(o.text),price:o.price,currency:o.currency}))??c.staff?.options??[];
 const budget=feed?.budget??c.staff?.budget??{};
 const missing=!a?'未提供现用节杖，无法计算换杖变化。':a.requirements.wearable===false?'现用节杖与侍从需求冲突，请核对面板。':
  !c.combat.whirling?'未确认侍从的旋风击等级。':!c.parameters.maligaro?'未确认侍从的马雷格罗手套，暂不计算暴击期望。':null;
 const rows=options.map(({item,price,currency},i)=>{
  const b=describe(item,c);
  const affordable=price==null?null:price<=(budget[currency]||0);
  const blocked=b.requirements.wearable===false?'侍从未达到穿戴要求。':affordable===false?'超出该币种的可用预算。':null;
  const reason=blocked||missing;
  const result=reason?{ok:false,reason}:joint(c,c,common,common,a,b);
  const outcome=blocked?'blocked':!result.ok?'unknown':result.minPct>0?'higher':result.maxPct<0?'lower':
   result.minPct===0&&result.maxPct===0?'equal':'conditional';
  const comparison=!blocked&&a&&a.requirements.wearable!==false?hits.compare(a.basis,b.basis,result,c.combat.replay,c.staff.targets):null;
  const left={actor:c,common,item:a},right={actor:c,common,item:b};
  const model=expectation.compare(left,right,result,comparison);
  const bellTrial=expectation.compareWindow(left,right,result,comparison,model);
  return {id:i+1,staff:b,price,currency,affordable,outcome,result,comparison,expectation:model,bellTrial,panelGainPct:a?pct(a.dps,b.dps):null,
   needsCheck:b.requirements.wearable!==true||affordable!==true||!a||a.levels.bonus!==b.levels.bonus||b.levels.bonus==null||
    comparison?.uncertain||comparison?.sensitive||comparison?.unresolvedTarget||b.risks.length>0||
    !model||!!model.unavailable||model.assumed.some(Boolean)||model.reversed||model.conflict||!!model.flip||
    !!(bellTrial&&(bellTrial.reversed||bellTrial.conflict||bellTrial.unavailable||bellTrial.overLimit||bellTrial.quality==null||
     bellTrial.cases.some(q=>q.unavailable||q.unknownElements||q.rows.some(r=>r.targets.some(t=>!t.pct)))))||
    model.rows.some(r=>r.targets.some(t=>!t.pace))}
 });
 return {current:a,rows,budget,source:feed?'market':'manual',context:{
  targets:c.staff?.targets||[],weights:c.environment.weights,extraCold:c.tree.extraCold||0,extraChaos:c.tree.extraChaos||0,
  elementalMore:c.combat.supports?.elemental?supportData.elementalArmament.elementalAttackMorePct:0,
  gloveCrit:c.parameters.maligaro===true?c.parameters.gloveCrit??20:null,gloveDefault:c.parameters.maligaro===true&&c.parameters.gloveCrit==null,
  allyFlat:common.mods.allyFlat,allyElemental:common.elementalFlat,link:c.combat.holyflame?.added??null,
  ignored:common.mods.ignored.length},
  limits:['固定本体、旋风击等级、目标状态和近期技能种数，只有侍从节杖变化。单独对照现装，未合并试穿的本体词缀。',
   '指数按基础击中期望与旋风击使用频率相乘。只比较已识别来源，假设全中、无转伤和敌方减伤，未计震波次数、技能实际命中段数及侍从其余装备。',
   '主指数固定技能等级，另列换杖后的等级对照。武器面板已含当前镶嵌。未实测羁绊时分别列出全无和全有，不代表实战。',
   ...hits.limits,...expectation.limits,
   '已知小计不保证可穿。未核穿戴、孔位、特殊工艺和库存前不建议购买。各候选互斥，币种不换算。']}
}
function summary(study){
 const trim=s=>s?{...panel(s),precision:s.precision,physical:s.physical,elemental:s.elemental,chaos:s.chaos,extraCraft:s.extraCraft,sockets:s.sockets,
  rarity:s.rarity,states:s.states,risks:s.risks,requirements:s.requirements,levels:s.levels,
  basis:s.basis?{average:s.basis.average,secondsPerUse:s.basis.secondsPerUse,observed:s.basis.observed,
   rows:s.basis.rows.map(({mode,whirling,bell,mean})=>({mode,whirling,bell,mean}))}:null}:null;
 return {...study,current:trim(study.current),rows:study.rows.map(({staff,result,...row})=>({...row,staff:trim(staff),
  result:result.ok?{...result,cases:result.cases.map(({scenes,...s})=>s)}:result}))}
}
module.exports={prepare,limits,study,summary,panel,retained,describe,joint};

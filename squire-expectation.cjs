'use strict';
// Conditional hit comparison only. Input attacks are opportunities, not
// completed casts. Never feed final damage or replay totals into this pass.
const target=require('./squire-targets.cjs');
const wave=require('./bell-effects.cjs');
const {whirlingData,bellData,supportData}=require('./bell-data.cjs');
const kinds=['physical','fire','cold','lightning','chaos'];
const actions=['strike','impact','wave'];
const round=n=>Math.round(n*1e5)/1e5;
const bounds=xs=>xs.length&&xs.every(Number.isFinite)?[round(Math.min(...xs)),round(Math.max(...xs))]:null;
const gain=(x,y)=>x>0?100*(y/x-1):null;
const valid=n=>Number.isInteger(n)&&n>=0&&n<=1e7;
function check(ok,message){if(!ok)throw Object.assign(Error(message),{publicMessage:message})}
function read(value){
 if(value==null)return null;
 const keys=Object.keys(value);
 if(keys.length===1&&Number.isFinite(value.chance)&&value.chance>=0&&value.chance<=100)return {chance:value.chance};
 check(keys.every(k=>['accuracy','bannerAccuracy'].includes(k))&&valid(value.accuracy)&&
  (!keys.includes('bannerAccuracy')||valid(value.bannerAccuracy)),
  '每把杖只填一套命中数据。命中率在 0 至 100 之间，或填写 0 至 1000 万的整数命中值，有旗命中值需同时提供无旗值。');
 return {accuracy:value.accuracy,...(value.bannerAccuracy==null?{}:{bannerAccuracy:value.bannerAccuracy})}
}
function enemies(input,level){
 const list=target.prepare(input,level);
 if(input.enemyEvasion!=null){
  check(input.enemy&&valid(input.enemyEvasion),'自定闪避值请填 0 至 1000 万的整数，同时填全自定敌人。');
  list.find(t=>t.id==='custom').evasion=input.enemyEvasion
 }
 return list
}
function chance(input,enemy,banner){
 if(!input)return 100; // explicit ceiling, never presented as a measurement
 if(input.chance!=null)return input.chance;
 return target.accuracyChance(banner?input.bannerAccuracy??input.accuracy:input.accuracy,enemy.evasion)
}
// Invert the rounded display used by the pinned engine.
function minimum(evasion,percent){
 if(!valid(evasion))return null;
 let lo=1,hi=1e7;
 if(target.accuracyChance(hi,evasion)<percent)return null;
 while(lo<hi){
  const mid=Math.floor((lo+hi)/2);
  if(target.accuracyChance(mid,evasion)>=percent)hi=mid;else lo=mid+1
 }
 return lo
}
function goals(staff,level){
 const rows=(staff?.targets??target.prepare({},level)).map(t=>{
  const current=staff?.current?.precision;
  return {id:t.id,level:t.level??null,evasion:t.evasion??null,
   at90:minimum(t.evasion,90),at100:minimum(t.evasion,100),
   current:current?[chance(current,t,false),chance(current,t,true)]:null}
 });
 return {rows,scope:'PoB2 0.28 无格挡，at90、at100 是达到显示命中率所需的最低有效命中值。current 仅用侍从输入，顺序为无旗、有旗。空值不能当作命中不足。'}
}
function coefficients(mode,i){
 const strike=whirlingData(mode.whirling[i]),bell=bellData(mode.bell[i]);
 return {strike:strike?.attackPct,impact:bell?.impactPct,wave:bell?.shockwavePct,max:bell?.maxBells}
}
// Preserve the endpoints of the player's aura and the companion weapon.
// Gained-as-extra types share one original pool. They cannot generate
// another layer of extra damage from one another at the same stage.
function ranges(side,presence,banner,isolated,linked){
 const {actor,common,item}=side,mods=common.mods,tree=actor.tree;
 const {supports,holyflame}=actor.combat;
 const more=1+(banner?common.banner.attackDamageMore||0:0)/100;
 const mult=(1+(mods.minionDamage+(presence?mods.allyDamage:0))/100)*more*
  (1+.2*(actor.parameters.recentSkills??0))*
  (1+(supports?.feeding?supportData.feedingFrenzy.minionDamageMorePct:0)/100)*
  (1+(supports?.vorana&&isolated?supportData.vorana.isolatedHitMorePct:0)/100);
 const elemental=1+(supports?.elemental?supportData.elementalArmament.elementalAttackMorePct:0)/100;
 const parts={untyped:[]};
 for(const k of kinds){
  const ally=presence?common.allyRanges?.[k]:null;
  parts[k]=item.basis.ranges[k].map((n,i)=>n+(ally?.[i]??0)+(k==='fire'&&linked?holyflame.added[i]:0))
 }
 for(const i of [0,1]){
  const source=kinds.reduce((v,k)=>v+parts[k][i],0);
  parts.cold[i]+=source*(tree.extraCold??0)/100;
  parts.chaos[i]+=source*(tree.extraChaos??0)/100;
  for(const k of kinds)parts[k][i]*=mult*(k==='physical'||k==='chaos'?1:elemental)
 }
 const {wave:input,bell}=actor.combat;
 return {parts,mod:input?{convert:input.convert,elemental,extraCold:tree.extraCold??0,extraChaos:tree.extraChaos??0,
  per:bell?.physicalAsExtraPerAilmentPct??0}:null}
}
// A partially active link is a mixture of two attacks after mitigation.
// This preserves per-type rounding and never fractionalises armour.
function packets(side,scene,isolated,forced){
 const {key}=scene;
 const presence=key==='inside'||key==='presenceOnly',banner=key==='inside'||key==='bannerOnly';
 const link=side.actor.combat.holyflame;
 const coverage=link?(link.linkPct??forced)/100:0;
 const shots=[];
 for(const [on,weight] of [[false,1-coverage],[true,coverage]]){
  if(weight>0)shots.push({weight,...ranges(side,presence,banner,isolated,on)})
 }
 return {shots,banner}
}
function bindHits(p,enemy,crit,rate,elements){
 const name=elements||'无';
 const shots=p.shots.map(({weight,parts,mod,types})=>{
  const raw=types?(types[name]??=wave.apply(parts,mod,elements)):wave.apply(parts,mod,elements);
  return {weight,run:target.bindExpected(raw,enemy,{chance:rate,crit,multiplier:3.5})}
 });
 return factor=>{
  let value=0,linear=0,quadratic=0,landed=0;
  for(const {weight,run} of shots){
   const out=run?.(factor);
   if(!out)return null;
   value+=out.perAttempt*weight;
   landed+=out.onHit*weight;
   linear+=out.normal*weight;
   quadratic+=(out.critical-out.normal)*crit/100*weight
  }
  return {value,linear,quadratic,landed}
 }
}
function one(packet,enemy,factor,crit,rate,elements){
 return bindHits(packet,enemy,crit,rate,elements)(factor)
}
// Made by the caller once per batch, never attached to a returned model.
// Everything in a batch is read-only. Bound the number of live numeric
// samples even if every kit and every contact deals different damage.
function createCache(){
 const cache={packets:new Map(),plans:new WeakMap(),hits:0,results:new WeakMap()};
 // A one-use handoff to compareWindow. Never expose actor references
 // through Object.keys, JSON or the returned combat model.
 return Object.defineProperty(cache,'last',{value:null,writable:true})
}
function recent(map,key){
 const cached=map.get(key);
 if(cached){map.delete(key);map.set(key,cached)}
 return cached
}
function intern(packet,cache){
 if(!cache)return packet;
 // These are only the final typed endpoint pairs, the link mixture and
 // the wave modifiers. Item names, slots and ids do not identify damage.
 const key=JSON.stringify(packet);
 const found=recent(cache.packets,key);
 if(found)return found;
 if(cache.packets.size>=512)cache.packets.delete(cache.packets.keys().next().value);
 packet.memo=new Map();
 for(const shot of packet.shots)shot.types=Object.create(null);
 cache.packets.set(key,packet);
 return packet
}
function context(packet,enemy,crit,rate,cache){
 if(!cache)return {rate,at:(factor,elements)=>one(packet,enemy,factor,crit,rate,elements)};
 // Evasion and banner accuracy are already in rate. Do not use the enemy
 // id as a key: two "custom" opponents need not have the same defences.
 const key=[enemy.armour,enemy.fire,enemy.cold,enemy.lightning,enemy.chaos,crit,rate].join('/');
 let windows=recent(packet.memo,key);
 if(!windows){
  if(packet.memo.size>=16)packet.memo.delete(packet.memo.keys().next().value);
  packet.memo.set(key,windows=new WeakMap())
 }
 const found=cache.results.get(windows);
 if(found)return found;
 const variants=Object.create(null);
 const ctx={rate,windows,at(factor,elements){
  const name=elements||'无';
  const item=variants[name]??={run:bindHits(packet,enemy,crit,rate,elements),hits:new Map()};
  const value=item.hits.get(factor);
  if(value!==undefined)return value;
  const result=item.run(factor);
  item.hits.set(factor,result);cache.hits++;
  return result
 }};
 cache.results.set(windows,ctx);
 return ctx
}
// The scene is local to this pair of weapons, so we can share the selected
// contexts between all level assumptions and both replay durability rules.
function resolve(row,sides,enemy){
 let selected=row.selected.get(enemy);
 if(!selected){
  selected=row.packets.map((p,i)=>context(p,enemy,row.scene.crit[i],
   chance(sides[i].item.precision,enemy,p.banner),row.cache));
  row.selected.set(enemy,selected)
 }
 return selected
}
// Solve for the smallest whole percentage that beats the current weapon.
// Roundoff at exact equality must not turn a tie into a purchase signal.
function needed(base,a,b){
 if(!(base>0))return null;
 const wins=n=>a*(n/100)+b*(n/100)**2>base*(1+1e-12);
 if(!wins(100))return null;
 let l=1,h=100;
 while(l<h){const mid=(l+h)>>1;if(wins(mid))h=mid;else l=mid+1}
 return l
}
function build(before,after,scenes,cache){
 // Short-lived raw hits and reusable replay totals have different working
 // sets. Cycling the raw hits must not evict a common control weapon.
 if(cache&&cache.hits>65536){cache.results=new WeakMap();cache.hits=0}
 const both=[before,after];
 const uncertain=both.some(s=>s.actor.combat.holyflame&&s.actor.combat.holyflame.linkPct==null);
 const status=before.actor.combat.supports;
 const isolated=status?.vorana&&status.isolated==null?[false,true]:[status?.isolated===true];
 const weights=before.actor.environment.weights;
 const groups=[];
 for(const alone of isolated)for(const fixed of uncertain?[0,100]:[0])add(alone,fixed);
 function add(alone,fixed){
  const group=scenes.flatMap((s,i)=>{
   const w=weights?weights[i]/100:1;
   if(!w)return [];
   return [{w,scene:s,cache,selected:new Map(),packets:both.map(side=>intern(packets(side,s,alone,fixed),cache))}]
  });
  if(weights)groups.push(group);
  else for(const row of group)groups.push([row])
 }
 return groups
}
function measure(groups,sides,factors,enemy,onlyStrike){
 const byAction={strike:[],impact:[],wave:[]},pace=[],thresholds=[];
 const {wave:config,bell}=sides[0].actor.combat;
 const changed=!!(config&&(config.stacks||config.elements&&config.elements!=='无'));
 const without=[],boost=[[],[]];
 let flip=false;
 const rates=[[],[]],effective=[[],[]];
 for(const group of groups){
  let base=0,next=0,a=0,b=0;
  for(const row of group){
   const {w,scene}=row,selected=resolve(row,sides,enemy);
   const values=[selected[0].rate,selected[1].rate];
   if(values.includes(null))return {id:enemy.id,missing:true};
   for(const i of [0,1]){
    rates[i].push(values[i]);effective[i].push(scene.crit[i]*values[i]/100)
   }
   for(const k of onlyStrike?['strike']:actions){
    if(!factors[0][k]||!factors[1][k])continue;
    const active=changed&&k==='wave';
    const scale=active?1+config.stacks*bell.morePerHitPct/100:1;
    const x=selected[0].at(factors[0][k]*scale,active&&config.elements);
    const y=selected[1].at(factors[1][k]*scale,active&&config.elements);
    if(!x||!y)continue;
    if(active){
     const l=selected[0].at(factors[0][k]),r=selected[1].at(factors[1][k]);
     without.push(gain(l.value,r.value));
     boost[0].push(gain(l.value,x.value));boost[1].push(gain(r.value,y.value));
     if((r.value-l.value)*(y.value-x.value)<0)flip=true
    }
    byAction[k].push(gain(x.value,y.value));
    if(k==='strike'){
     base+=x.value*scene.uses[0]*w;next+=y.value*scene.uses[1]*w;
     a+=y.linear*scene.uses[1]*w;b+=y.quadratic*scene.uses[1]*w
    }
   }
  }
  if(base>0){pace.push(gain(base,next));thresholds.push(needed(base,a,b))}
 }
 const possible=thresholds.filter(Number.isFinite);
 const result={id:enemy.id,pace:bounds(pace),required:bounds(possible),failed:thresholds.length-possible.length,count:thresholds.length};
 if(!onlyStrike)Object.assign(result,{hit:rates.map(bounds),confirmedCrit:effective.map(bounds),
  attempts:Object.fromEntries(actions.map(k=>[k,bounds(byAction[k])]))});
 if(without.length)result.waveEffect={without:bounds(without),boost:boost.map(bounds),flip};
 return result
}
function compare(before,after,estimate,comparison,onlyStrike=false,cache){
 const sides=[before,after];
 if(!estimate?.ok||!comparison?.rows?.length||!before.actor.staff?.targets?.length)return null;
 // Combining unnamed elemental ranges with other elemental sources before
 // rounding cannot be reproduced. The previous neutral table still works.
 if(sides.some(s=>!s.item?.basis?.ranges||s.item.basis.ranges.untyped.length))
  return {unavailable:'合并元素伤害缺少分项，无法与其他来源逐类合并取整。'};
 const groups=build(before,after,estimate.cases[0].scenes,cache);
 if(cache)cache.last=before.actor.combat.replay?{before,after,estimate,groups}:null;
 const rows=[];
 for(const mode of comparison.rows){
  const factors=[0,1].map(i=>coefficients(mode,i));
  if(!actions.some(k=>factors[0][k]&&factors[1][k]&&(!onlyStrike||k==='strike')))continue;
  const targets=before.actor.staff.targets.map(e=>measure(groups,sides,factors,e,onlyStrike));
  rows.push({mode:mode.mode,targets})
 }
 if(!rows.length)return null;
 const assumed=sides.map(s=>!s.item.precision);
 const values=rows.flatMap(x=>x.targets.flatMap(t=>t.pace||[]));
 const reversed=values.some(v=>v<0)&&values.some(v=>v>0);
 const conflict=rows.some(r=>{
  const index=comparison.rows.find(x=>x.mode===r.mode).index;
  return index&&r.targets.some(t=>t.pace&&(index.low>0&&t.pace[0]<=0||index.high<0&&t.pace[1]>=0))
 });
 const config=before.actor.combat.wave;
 return {assumed,byTime:!!before.actor.environment.weights,rows,reversed,conflict,
  ...(!onlyStrike&&config?{wave:config,flip:rows.some(r=>r.targets.some(t=>t.waveEffect?.flip))}:{})}
}
function compareWindow(before,after,estimate,comparison,model,cache){
 if(!before.actor.combat.replay||!model?.rows)return null;
 const last=cache?.last;
 if(cache)cache.last=null;
 const groups=last&&last.before===before&&last.after===after&&last.estimate===estimate?
  last.groups:build(before,after,estimate.cases[0].scenes,cache);
 return require('./bell-window.cjs').compare(before.actor.combat,model,comparison,
  groups,[before,after],{bounds,gain,coefficients,chance,one,resolve},cache)
}
const limits=[
 'expectation 按无格挡、常规暴击确认、马雷格罗普通版 3.5 倍暴击试算。两把杖各自使用有效命中值或固定命中率，缺失侧仅取全中上界。各段共用输入，距离和旗帜带来的命中变化须由相应读数体现。',
 '只计已识别的攻击来源。仅计手填的侍从物理转伤。单次震波按指定品质层数和钟上异常，未知按零作参考。技能获得在先，伙伴额外冰混在后，交互未在国服实测。不含幸运、敌方异常或易伤。pace 按旋风击频率对比，不能换算为实战 DPS，不得再乘指数、回放或实际均伤。'
];
module.exports={read,enemies,compare,compareWindow,needed,goals,limits,createCache};

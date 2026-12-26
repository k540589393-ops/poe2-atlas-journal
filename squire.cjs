'use strict';
const {modsFromLines,compareSquireOutput}=require('./squire-output.cjs');
const {squireMarket}=require('./squire-market.cjs');
const rules=require('./rules.js');
const {strategy}=require('./build-kit.js');
const {passiveFacts}=require('./squire-passives.cjs');
const {foundation}=require('./loadout.cjs');
const {requirements}=require('./transition-core.js');
const sim=require('./simulation.cjs');
const progress=require('./squire-growth.cjs');
const {squireAttributes}=require('./squire-attributes.cjs');
const combat=require('./squire-combat.cjs');
const staffLab=require('./staff-lab.cjs');
const expectation=require('./squire-expectation.cjs');
const guide='https://docs.qq.com/doc/DWlVoeVNLa09UcFln';
const elements=['fire','ice','light'],rings=['Ring','Ring2'];
const expected=['旋风击','风雷钟','元素军械 II','沃拉娜的围城','狂噬 II'];
const banners=['战旗','抗争战旗','恐怖战旗'];
function check(ok,m){if(!ok)throw Object.assign(Error(m),{publicMessage:m})}
const has=p=>p.skills?.some(s=>s.name==='召唤侍从'&&s.supports?.includes('旋风击'));
const copySlot=p=>p.gear.find(g=>rings.includes(g.slot)&&(g.name==='卡兰德之触'||g.mods?.includes('映射另一枚戒指')))?.slot;
const copies=(p,slot)=>rings.includes(slot)&&copySlot(p)&&slot!==copySlot(p)?2:1;
const sum=(arr,b)=>arr.map((n,i)=>n+b[i]);
const asTriple=(v,a,b)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isInteger(n)&&n>=a&&n<=b);
// Imported attributes already include modifiers. Scale only the combined net
// change, once. Floor is the conservative bound when the old fraction is lost.
function attributes(base,flat,c){
 return Object.fromEntries(['str','dex','int'].map(k=>[k,base[k]+Math.floor((flat[k]||0)*(100+(c?.rates?.[k]||0))/100)]))
}
// Explain which parts of the imported baseline can be independently rebuilt.
// A source ledger is never a list of bonuses to add back to the panel.
function sources(p,basis,tree,set){
 const r=rules(p,()=>({strategy:{weaponSet:set}})),campaign=tree.campaign.sum;
 const worn=p.gear.filter(g=>g.slot!==copySlot(p)&&basis.sources.some(s=>s.slot===g.slot));
 const gear=worn.map(g=>{
  const v=r.itemValues(g),n=copies(p,g.slot);
  const printed=/^Weapon2?$/.test(g.slot)&&g.props?.match(/精魂\s*[:：]?\s*(\d+)/)?.[1];
  return {slot:g.slot,copies:n,spirit:n*(printed?+printed:v.spirit),res:elements.map(k=>n*v[k])}
 });
 const purity=[];
 for(const g of basis.groups){
  const i=['火焰净化','冰霜净化','闪电净化'].indexOf(g.name),lv=parseInt(g.level,10);
  if(i<0||!Number.isInteger(lv)||lv<1||lv>40||!worn.some(a=>a.slot===g.source&&a.grants?.includes(g.name)))continue;
  purity.push({slot:g.source,name:g.name,level:lv,element:i,base:lv<=30?21+lv:51+Math.floor((lv-30)/2)})
 }
 const spiritKnown=gear.reduce((n,a)=>n+a.spirit,campaign.spirit||0);
 const companion=basis.groups.find(g=>g.name==='召唤侍从'),level=parseInt(companion?.level,10);
 return {gear,purity,spiritKnown,spiritGap:p.spirit-spiritKnown,
  gearRes:elements.map((_,i)=>gear.reduce((n,a)=>n+a.res[i],0)),storyRes:elements.map(k=>campaign[k]||0),
  squireBase:level>=1&&level<=40?level*6:null}
}
function staticCaps(p,set,jewels){
 const caps=[0,0,0];
 for(const g of p.gear){
  const hand=/^(?:Weapon|Offhand)(2?)$/.exec(g.slot);
  if(g.slot==='Flask'||g.slot===copySlot(p)||hand&&(hand[1]||'1')!==set)continue;
  for(const line of g.mods){
   const clean=line.normalize('NFKC').replace(/\s/g,'').replace(/−/g,'-').replace(/\((?:rune|implicit|desecrated|crafted|enchant|fractured)\)$/i,'');
   const m=/^(火焰|冰霜|闪电|(?:所有|全部|全)?元素)抗性上限([+-]?\d+)%$/.exec(clean.replace(/^([+-]?\d+)%(.+)$/,'$2$1%'));
   if(m)for(const [i,element] of ['火焰','冰霜','闪电'].entries())if(m[1]===element||m[1].endsWith('元素'))caps[i]+=Number(m[2])*copies(p,g.slot)
  }
 }
 return sum(caps,jewels.maxRes||[0,0,0])
}
function setup(p,input={}){
 const s=strategy(p,input.strategy),x=input.squire||{},environment=sim.options(x.environment);
 const staff=staffLab.prepare(input,s,p.level);
 check(!staff?.current||x.weapon==null,'已有节杖原文，请清空旧的三项手填面板，避免重复。');
 check(x.quality==null||Number.isInteger(x.quality)&&x.quality>=0&&x.quality<=100,'请核对召唤侍从本身的普通品质。');
 const staffs=p.gear.filter(g=>/^Weapon2?$/.test(g.slot)&&/权杖|短杖/.test(g.kind||g.base));
 const set=['1','2'].includes(s.weaponSet)?s.weaponSet:staffs.length===1?(staffs[0].slot==='Weapon'?'1':'2'):'auto';
 const owner=set==='2'?'Weapon2':set==='1'?'Weapon':'';
 const chosen=staffs.find(g=>g.slot===owner);
 const offhand=p.gear.find(g=>g.slot===(set==='2'?'Offhand2':'Offhand'));
 const copy=copySlot(p);
 const locked=new Set([...s.locked,...p.gear.filter(g=>rulesFor(g)).map(g=>g.slot)]);
 function rulesFor(g){
  return g.slot===copy||['法师之血','圣洁君临','斯瓦林','溃灭之阵'].includes(g.name)||g.mods?.some(m=>/配置\s*庞大侍从/.test(m))
 }
 const raw=p.res.slice(0,3);
 const triple=(v,a,b)=>{if(v==null)return null;check(asTriple(v,a,b),'请按火、冰、电顺序完整填写三项整数。');return v};
 const map=triple(x.map,-200,2000),neutral=triple(x.neutral,-200,2000);
 check(!(x.disableFlags&&map&&!neutral),'已关闭战旗，不能沿用有旗总抗。请填写未计旗帜的独立基线。');
 const basis=foundation(p,set),tree=passiveFacts(p,set),leader=tree.inspiringLeader;
 basis.ledger=sources(p,basis,tree,set);
 const rates={str:tree.allAttributes+(basis.jewels.strengthPct||0),dex:tree.allAttributes,int:tree.allAttributes};
 if(input.strategy?.locked?.includes('SquireWeapon'))locked.add('SquireWeapon');
 const banner=p.skills.find(g=>g.name==='不灭传承');
 const b=tree.banner,sp=basis.spirit;
 const permanent=sp.formed&&sp.flags.length>0&&x.disableFlags!==true;
 // Sample only free Spirit. The difference cancels other reservations when
 // the weapon set, gear and all other switches remain unchanged.
 const on=x.freeSpirit??null,off=x.freeWithoutFlags??null;
 check([on,off].every(n=>n==null||Number.isSafeInteger(n)&&n>=0&&n<=p.spirit),'剩余精魂应为 0 到当前精魂上限之间的整数。');
 check(on==null&&off==null||permanent,'测量开关前后剩余精魂需要本组已配置常驻战旗。');
 check(on==null||off==null||off>on,'开启后剩余精魂应更低。请核对同组装备和其他技能开关。');
 sp.measured={on,off,reserved:on!=null&&off!=null?off-on:null,other:off==null?null:p.spirit-off};
 sp.reference=permanent?require('./banner-source.cjs').reference(banner,sp):null;
 const estimate=permanent&&leader===true&&Number.isFinite(b?.floorPerBannerTotal)&&b.floorPerBannerTotal>0;
 const projected=estimate&&neutral&&!map?neutral.map(n=>n+b.floorPerBannerTotal):null;
 // The built-in skill keeps the socketed banners on the wearer. A measured
 // combat total already includes them. Never apply the estimate a second time.
 const baseline=x.disableFlags===true?neutral||raw:map||projected||neutral||raw;
 const fromShare=baseline===map&&x.mapFromShare===true;
 const source=baseline===map?(fromShare?'分享值 · 已含常驻战旗':'异界实测 · 常驻战旗'):baseline===projected?'未计旗帜基线 + 常驻战旗估算':baseline===neutral?'未计旗帜基线':'WeGame 分享 · 状态未校准';
 const extraMax=permanent?Math.floor(b?.effects?.maxEleRes||0):0;
 const prediction=estimate&&neutral?neutral.map(n=>n+b.floorPerBannerTotal):null;
 const observed=permanent&&map&&!fromShare?map:null;
 const calibration={prediction,observed,delta:observed&&prediction?observed.map((n,i)=>n-prediction[i]):null};
 const baseMax=staticCaps(p,set,basis.jewels);
 const explicitCaps=triple(x.caps,75,90);
 const caps=(!x.disableFlags&&explicitCaps)||baseMax.map(n=>Math.min(90,75+extraMax+n));
 const skill=p.skills.find(g=>g.name==='召唤侍从');
 const links=(g,names)=>names.map(name=>{
  const matches=g?.linked?.filter(y=>y.name===name)||[],a=matches.length===1?matches[0]:null;
  return {name,seen:!!g?.supports.includes(name)&&a?.enabled!==false,level:a?.level||null,quality:a?.quality??null}
 });
 const skills=links(skill,expected),flags=links(banner,banners).map(f=>({...f,seen:sp.flags.includes(f.name)}));
 const notes=[];
 if(sp.source==='inferred')notes.push('缺少完整胸甲授予记录，战旗按现有连接推演。请先核对不灭传承来源。');
 if(sp.source==='conflict')notes.push('不灭传承的技能组或授予装备不唯一、不一致，未计入战旗。');
 if(sp.conflict)notes.push('折射 I、折射 II、强控属于同一辅助家族，同组冲突。暂停战旗试算。');
 if(calibration.delta?.some(Boolean))notes.push('战旗估算与常驻实测有偏差。本次沿用实测总抗，不把偏差移用到新光环或关旗场景。');
 if(basis.ledger.purity.length)notes.push('权杖的净化光环单独列出，未在面板上重复加抗。更换时需确认新权杖保留的净化技能及等级。');
 if(tree.reducedRequirements)notes.push('已点装备和技能宝石属性需求降低 '+tree.reducedRequirements+'%。分享需求可能已折算，校验保留原值，临界差额需复核。');
 if(projected&&neutral.every((v,i)=>v===caps[i]))notes.push('基线三项恰好等于估算上限。分享值可能已截断，试算余量不能直接用作可拆抗性。');
 if(permanent&&sp.flagBase+sp.extra+sp.other.reduce((n,t)=>n+t.base,0)>sp.ceiling)notes.push('旗帜和其余技能的标注保留之和超过精魂上限。未折算保留效能和开关，不能据此认定技能全部开启或无法开启。');
 if(!map&&!neutral)notes.push('未确认分享面板是否已含常驻战旗，不再扣剧情或另加旗帜。请选择分享值口径。');
 if(permanent)notes.push('溃灭之阵通过不灭传承持续施加已启用的旗帜。本体无需插旗。侍从能否吃到光环仍取决于范围。');
 if(permanent&&banner?.supports.includes('强控'))notes.push('强控要求放置旗帜。未给常驻战旗计敌人降抗，也不把额外保留当作已消耗。');
 if(projected)notes.push('按每旗独立生效、逐旗向下取整试算。实际取整、珠宝影响和未识别天赋以游戏为准。');
 if(!permanent&&!map)notes.push('未确认常驻旗帜组合或已手动关闭，未增加旗帜收益。');
 if(!chosen)notes.push('当前组未确认本体权杖，先核对武器组。');
 if(!offhand||offhand.name!=='斯瓦林')notes.push('本组未见斯瓦林，请核对盾牌与权杖是否同组。');
 if(leader!==true)notes.push(leader===false?'该组未见领袖英姿，不能计入战旗抗性。':'天赋未同步，不计领袖英姿。');
 if(!tree.giganticFollowing)notes.push('未核实庞大侍从，请核对涂油与天赋。');
 const missing=[...skills,...flags].filter(v=>!v.seen).map(v=>v.name);
 if(missing.length)notes.push('分享未见攻略连接 '+missing.join('、')+'，先核对技能面板。');
 if(flags.some(f=>f.seen&&(!f.quality||f.quality<20||!f.level||f.level<18)))notes.push('战旗等级影响范围，品质影响保留。先核对恐怖战旗品质与可用精魂，不按低等级推断低增伤。');
 if(chosen&&!chosen.runes?.includes('殉道者之雕像')&&!chosen.runes?.includes('狂猿雕像'))notes.push('本体权杖未见原攻略的殉道者或狂猿雕像。比较光环幅度与在场覆盖后再换，别把原孔收益同时计入。');
 const grants=p.skills.filter(g=>g.grantedBy&&p.gear.some(it=>it.slot===g.grantedBy&&it.grants?.includes(g.name))).map(g=>g.name);
 if(grants.length)notes.push('装备自带技能另列 '+grants.join('、')+'。未据宝石需求判定已开启，换装备前复核来源。');
 const c={growth:progress.config(x.growth),set,owner,copy:copy||null,locked:[...locked],s:{...s,weaponSet:set},rates,weaponFound:!!chosen,skills,flags,grants,notes,leader,gemFan:tree.gemEnthusiast,basis,tree,baseMax,
  companion:squireAttributes(p,tree,p,x.quality),combat:combat.combat({...p,gear:basis.sources},skills,environment,x.combat),
  calibration,
  resist:{raw,map:x.disableFlags?null:map,neutral,projected,baseline,caps,source,permanent,extraMax,confirmed:baseline===map&&!fromShare,capConfirmed:!!explicitCaps&&!x.disableFlags,chaos:p.res[3]},
  staff,environment,parameters:{weapon:staff?.current?staffLab.panel(staff.current):x.weapon,maligaro:x.maligaro,gloveCrit:x.gloveCrit,recentSkills:environment.recent}}
 const lab=require('./sceptre-lab.cjs');
 sp.sceptre=lab.budget(p,c);
 if(x.sceptre!=null)c.sceptre=lab.candidate(x.sceptre,c);
 return c
}
function totals(p,c,items=[],cache,typed){
 const total=modsFromLines([]);
 for(const slot of ['Helm','BodyArmour','Boots','Gloves','Amulet','Belt',...rings,c.owner,c.set==='2'?'Offhand2':c.set==='1'?'Offhand':'']){
  if(!slot||slot===c.copy)continue;
  const g=items.find(i=>i.slot===slot)||p.gear.find(i=>i.slot===slot);
  if(!g)continue;
  const split={};
  const part=cache?.get(g.mods)||modsFromLines(g.mods,split);
  if(typed)typed.elemental+=(split.elemental||0)*copies(p,slot);
  if(typed)for(const [k,r] of Object.entries(split.ranges||{})){
   const range=(typed.ranges[k]??=[0,0]);
   for(const i of [0,1])range[i]+=r[i]*copies(p,slot)
  }
  cache?.set(g.mods,part);
  for(let n=0;n<copies(p,slot);n++)for(const key in total){
   if(key==='ignored')total.ignored.push(...part.ignored);
   else total[key]+=part[key]
  }
 }
 return total
}
const offenseKeys=['minionDamage','minionSpeed','minionCrit','allyDamage','allySpeed','allyCrit','allyFlat'];
const combine=(terms,tree)=>Object.fromEntries(Object.entries(terms).map(([k,v])=>[k,k==='ignored'?[...v,...(tree.mods?.ignored||[])]:v+(tree.mods?.[k]||0)]));
const banner=x=>x.resist.permanent&&x.tree.banner?.allies?x.tree.banner.effects:{};
function attackContext(p,c,items=[]){
 const typed={elemental:0,ranges:{}},mods=combine(totals(p,c,items,null,typed),c.tree);
 return {mods,elementalFlat:typed.elemental,allyRanges:typed.ranges,banner:banner(c)}
}
function staffReview(p,c,feed){
 return staffLab.study(c,attackContext(p,c),feed)
}
function growthReview(p,c){
 const common=attackContext(p,c),training=progress.review(p,c,common);
 if(c.staff?.current)training.reference=require('./squire-comparison.cjs').reference(c,common,
  staffLab.describe(c.staff.current,c),training,expectation.createCache());
 return training
}
function compare(p,c,items,next=c,cache){
 const before=cache?.before||totals(p,c),after=totals(p,c,items,cache?.lines);
 const delta=Object.fromEntries(offenseKeys.map(k=>[k,after[k]-before[k]]));
 const estimate=compareSquireOutput({...c.parameters,before:combine(before,c.tree),after:combine(after,next.tree),flags:[banner(c),banner(next)]});
 const mixed=Object.values(delta).some(v=>v<0)&&Object.values(delta).some(v=>v>0);
 const weaker=Object.values(delta).some(v=>v<0)&&!mixed;
 return {before,after,delta,estimate,mixed,weaker}
}
// Re-evaluate auras and caps after a socket or sceptre changes. Unchanged
// measured bonuses stay measured. A new aura setup invalidates the old reading.
function trialState(p,c,items){
 if(!items.length)return c;
 // Normal ring, belt and armour swaps cannot change the passive graph.
 // Rebuild on both loss and gain of any source consumed by passiveFacts.
 const changedSlots=new Set(items.map(i=>i.slot));
 const relevant=g=>changedSlots.has(g.slot)&&(g.slot===c.owner||g.slot==='Amulet'||g.slot==='BodyArmour'||
  g.name==='卡兰德之触'||g.mods.some(m=>/光环|在场范围|Aura|映射另一枚戒指|抗性\s*上限|配置|Allocates/.test(m)));
 if(!p.gear.some(relevant)&&!items.some(relevant)&&!c.basis.ledger.purity.some(g=>changedSlots.has(g.slot)))return c;
 const next={...p,gear:p.gear.filter(g=>!items.some(i=>i.slot===g.slot)).concat(items.map(i=>({slot:i.slot,mods:i.mods,name:i.name||'',kind:i.slot===c.owner?'权杖':'',runes:[]})))};
 const tree=passiveFacts(next,c.set),baseMax=staticCaps(next,c.set,c.basis.jewels);
 const changed=tree.banner?.multiplier!==c.tree.banner?.multiplier;
 const r={...c.resist};
 const lost=c.basis.ledger.purity.filter(g=>items.some(i=>i.slot===g.slot&&
  (i!==c.sceptre||!i.skills.some(a=>a.name===g.name&&a.level===g.level)||i.risks.includes('grants')||changed)));
 if(lost.length){
  r.purityAtRisk=lost;
  r.confirmed=false
 }
 if(changed&&r.permanent){
  r.map=null;
  r.confirmed=false;
  r.projected=r.neutral&&tree.banner.floorPerBannerTotal!=null?r.neutral.map(v=>v+tree.banner.floorPerBannerTotal):null;
  r.baseline=r.projected||r.neutral||r.raw;
  r.source=r.projected?'光环变化 · 常驻战旗重算':'光环变化 · 需重新校准';
 }
 if(lost.length)r.source='假设保留原净化 · 需重新校准';
 const extra=r.permanent?Math.floor(tree.banner?.effects?.maxEleRes||0):0;
 if(extra!==r.extraMax||baseMax.some((v,i)=>v!==c.baseMax[i]))r.capConfirmed=false;
 r.caps=r.caps.map((n,i)=>Math.min(90,n+baseMax[i]-c.baseMax[i]+extra-r.extraMax));
 r.extraMax=extra;
 return {...c,tree,resist:r,baseMax}
}
function balance(resist,net=[0,0,0]){
 const {baseline,caps,neutral,map,projected}=resist;
 const total=sum(baseline,net),gap=total.map((n,i)=>Math.max(0,caps[i]-n));
 return {...resist,total,gap,excess:total.map((n,i)=>n-caps[i]),mapAfter:map&&sum(map,net),
  neutralAfter:neutral&&sum(neutral,net),projectionAfter:projected&&sum(projected,net)}
}
// Treat projected banner bonuses as a scenario only. Never finance a sale
// with estimated overcap. Protect both old caps and unmodified map totals.
function resistanceRisk(before,after){
 const capLoss=before.caps.map((v,i)=>Math.max(0,v-after.caps[i]));
 const independent=after.confirmed?after.total:after.neutralAfter||after.total;
 const unverified=independent.map((n,i)=>{
  const reference=after.neutral?.[i]??before.baseline[i];
  if(after.confirmed||n>=reference)return 0;
  // A share tagged as buffed still isn't a separate measurement. No
  // neutral reading means we cannot prove how much overcap is permanent.
  if(after.map&&!after.neutral)return reference-n;
  return Math.max(0,after.caps[i]-n)
 });
 return {capLoss,unverified}
}
function facts(p,c){
 const {ignored,...terms}=totals(p,c);
 const scenario=sim.simulate(c,balance(c.resist),compare(p,c,[]),p);
 return {参考:'原攻略第三部分 · 旋风击骑士侍从。主攻及风雷钟由侍从使用，本体权杖的友军攻击词缀与在场范围生效条件分开核对。',
  常驻精魂:{上限:p.spirit,战旗基础:c.basis.spirit.flagBase,差分实测:c.basis.spirit.measured,说明:'on 和 off 均为剩余精魂。只有两次读数齐全时 reserved 才是实测保留。不可从基础值或引擎普通战旗推断实战剩余。details 是单旗普通品质效能与未修正半径，禁止合计品质或用作实际覆盖。source=verified 仅确认装备授予关系。'},
  环境试算:scenario,侍从属性:c.companion,现装战旗校准:c.calibration,侍从战斗:combat.summary(c.combat),
  武器组:c.set,权杖已见:c.weaponFound,映射戒槽:c.copy,异界抗性:balance(c.resist),领袖英姿:c.leader,宝石爱好者:c.gemFan,
  侍从连接:c.skills,不灭传承:c.flags,装备提供:c.grants,装备输出词缀合计:terms,核对:c.notes,
  天赋与涂油:c.tree,珠宝:c.basis.jewels,精魂基础值:c.basis.spirit,来源核对:c.basis.ledger,已识别辅助颜色:c.basis.counts,固定属性净变化增幅百分比:c.rates,
  侍从命中参照:expectation.goals(c.staff,p.level),天赋技能对照:growthReview(p,c),
  ...(c.staff?{节杖对照:staffLab.summary(staffReview(p,c))}:{}),
  ...(c.sceptre?{仅试换本体权杖:trialReport(p,{},structuredClone(c),{}).sceptre}:{}),
  限制:'已计映射。召唤暴击率提高不是最终暴击率。友军抗性不算本体。侍从独立装备只以另行提供的资料为准，禁止用本体或节杖面板冒充实战总 DPS。'}
}
function searches(p,c,limits,options={}){
 const r=rules(p,()=>({strategy:c.s})),locked=new Set(c.locked);
 const slots=options.slots||[...rings,'Belt',c.owner,...(options.includeStaff?['SquireWeapon']:[])];
 for(const slot of [...rings,'Belt',c.owner,'SquireWeapon'])if(!slots.includes(slot))locked.add(slot);
 const gaps=elements.map((k,i)=>Math.max(0,c.resist.caps[i]-c.resist.baseline[i]+p.gear
  .filter(g=>slots.includes(g.slot)&&!locked.has(g.slot))
  .reduce((n,g)=>n+r.itemValues(g)[k]*copies(p,g.slot),0)));
 const spiritMin=c.basis.spirit.sceptre.searchMin;
 const query=budget=>squireMarket({league:options.league||p.league,level:p.level,weaponSet:c.set,locked:[...locked],copySlot:c.copy||'',gaps,limits:budget,spiritMin,squire:c.staff?.panel});
 const result=query(limits);
 if(!c.staff||locked.has('SquireWeapon'))return result;
 const separate=Object.fromEntries(Object.entries(limits).map(([k,n])=>[k,Math.min(n,c.staff.budget[k]||0)]));
 return [...result.filter(r=>r.slot!=='SquireWeapon'),...query(separate).filter(r=>r.slot==='SquireWeapon')]
}
function report(p,input={}){
 check(has(p),'当前角色的召唤侍从未连接旋风击。');
 const c=setup(p,input),limits=staffLab.limits(input,c.s,input.wallet);
 if(input.staffSearch!=null){
  const {currency,variant,batch}=input.staffSearch;
  check(Object.hasOwn(limits,currency)&&['primary','fallback'].includes(variant),'请先确认查询币种和非零预算。');
  const league=input.league||p.league;
  const spec=searches(p,c,{[currency]:limits[currency]},{slots:['SquireWeapon'],league}).find(x=>x.variant===variant);
  check(spec&&spec.slot==='SquireWeapon','未能为当前侍从生成节杖查询。');
  if(batch===undefined)return {spec,league};
  const feed=require('./staff-offers.cjs').staffOffers(batch,spec);
  const staff=staffReview(p,c,{...feed,budget:{[currency]:spec.price}});
  return {spec,league,feed,staff,canRelax:variant==='primary'&&!feed.total}
 }
 return trialReport(p,input,c,limits)
}
function trialReport(p,input,c,limits){
 check(Array.isArray(input.trial??[])&&(input.trial??[]).length+(c.sceptre?1:0)<=4,'含权杖最多试穿四个部位。');
 const trial=[...(c.sceptre?[c.sceptre]:[]),...(input.trial??[])];
 const used=new Set(),r=rules(p,()=>({strategy:c.s}));
 const net={fire:0,ice:0,light:0,chaos:0,str:0,dex:0,int:0,life:0};
 for(const i of trial){
  check(i&&i.slot&&[...rings,'Boots','Gloves','Belt',c.owner].includes(i.slot)&&!c.locked.includes(i.slot)&&!used.has(i.slot),'部位重复、受保护或武器组不符。');
  check(Array.isArray(i.mods)&&(i===c.sceptre||i.mods.length>0)&&i.mods.length<=40&&i.mods.every(m=>typeof m==='string'&&m.length<=300&&!/映射另一枚戒指/.test(m)),'请填写候选装备的实际词缀，不能试穿第二枚复制戒。');
  check(i.req==null||typeof i.req==='string'&&i.req.length<=300,'请用文本填写候选需求。');
  used.add(i.slot);
  const old=r.itemValues(p.gear.find(g=>g.slot===i.slot)),next=r.itemValues(i);
  for(const k in net)net[k]+=(next[k]-old[k])*copies(p,i.slot)
 }
 const next=trialState(p,c,trial);
 const output=compare(p,c,trial,next);
 const resistance=balance(next.resist,elements.map(k=>net[k]));
 const attrs=attributes(p,net,c);
 const unmet=r.activeRequirements().filter(o=>!used.has(o.slot)).flatMap(o=>Object.keys(attrs).filter(k=>o.req[k]>attrs[k]).map(k=>({item:o.name,key:k,missing:o.req[k]-attrs[k]})));
 const retained=staffLab.retained(c,p,attrs);
 if(retained){
  c.notes.push(retained.message);
  if(retained.missing)unmet.push({item:'侍从节杖',key:'str',missing:retained.missing})
 }
 for(const item of trial){
  if(item.slot===c.owner&&item!==c.sceptre)c.notes.push('试穿权杖只比较所贴词缀，原权杖授予技能与精魂上限未沿用到候选。请另核候选的精魂和技能。');
  if(!item.req)continue;
  const req=requirements(item.req),contrib=r.itemValues(item);
  const own=Object.fromEntries(Object.keys(attrs).map(k=>[k,net[k]-Math.max(0,contrib[k])*copies(p,item.slot)]));
  const available={...attributes(p,own,c),level:p.level};
  for(const key in available)if(req[key]>available[key])unmet.push({item:item.slot,key,missing:req[key]-available[key]})
 }
 const simulation=sim.simulate(next,resistance,output,attrs,trial);
 const risk=resistanceRisk(c.resist,resistance);
 if(risk.capLoss.some(Boolean))simulation.cautions.push('火、冰、电抗性上限分别损失 '+risk.capLoss.join(' / ')+'。即使面板显示满抗，也会承受更多对应伤害。');
 if(risk.unverified.some(Boolean))simulation.cautions.push('减抗方案依赖未实测的余量，已排除自动推荐。');
 const companion=squireAttributes(p,next.tree,attrs,input.squire?.quality);
 if(next.tree.sturdyAlly&&trial.length)next.tree={...next.tree,companionStrength:attrs.str};
 const queries=searches(p,c,limits,{includeStaff:input.includeStaff===true,league:input.league}).map(({query,...v})=>v);
 const sceptre=c.sceptre&&require('./sceptre-lab.cjs').audit(p,c,r,trial,next,{attrs,unmet,resistance,risk,output,net});
 return {guide,set:c.set,copy:c.copy,locked:c.locked,skills:c.skills,flags:c.flags,leader:c.leader,notes:c.notes,gemFan:c.gemFan,queries,basis:c.basis,tree:next.tree,rates:c.rates,
  ...(sceptre?{sceptre}:{}),
  hitGoals:expectation.goals(c.staff,p.level),growth:growthReview(p,c),
  ...(c.staff?{staff:staffReview(p,c)}:{}),
  trial:[...used],resistance,risk,calibration:c.calibration,net,attrs,companion,combat:c.combat,unmet,output,simulation,chaosAfter:p.res[3]+net.chaos,spirit:p.spirit}
}
module.exports={has,copySlot,copies,setup,totals,compare,balance,report,facts,searches,trialState,attributes,resistanceRisk,attackContext};

'use strict';
// Reuse the trade verification rules for both the ordinary body-only path
// and a joint plan. A SquireWeapon is never a player weapon or stat source.
const {requirements}=require('./transition-core.js');
const knight=require('./squire.cjs');
const staffLab=require('./staff-lab.cjs');
const {weaponRules}=require('./squire-weapon-rules.cjs');
const keys=['str','dex','int'];
const labels={str:'力量',dex:'敏捷',int:'智慧',level:'等级'};
const ownerChecks=Object.entries(labels);
const clean=v=>typeof v==='string'?v.replace(/\[([^|\]]+\|)?([^\]]+)\]/g,'$2').replace(/https?:\/\/\S+|[<>\u0000-\u001f]/g,' ').trim().slice(0,60):'';
const check=(ok,msg,category)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg,category})};
const pending='侍从穿戴待核';
const current=Symbol('current');

// Only accept an entire unconditional percentage line from protected gear.
// The selected weapon set and ring mirroring follow the passive audit.
function fixedRate(text,rates){
 if(typeof text!=='string')return;
 const line=text.normalize('NFKC').replace(/−/g,'-').replace(/\s/g,'')
  .replace(/\((?:implicit|rune|desecrated|fractured|crafted|explicit|enchant|mutated|augmented)\)$/i,'');
 const end=/^(?:你的)?(所有属性|全属性|属性|力量|敏捷|智慧)(提高|降低)(\d{1,3})%$/.exec(line);
 const start=/^([+-]?\d{1,3})%(所有属性|全属性|力量|敏捷|智慧)$/.exec(line);
 if(!end&&!start)return;
 const name=end?end[1]:start[2],value=end?Number(end[3])*(end[2]==='降低'?-1:1):Number(start[1]);
 for(const key of keys)if(name===labels[key]||name.endsWith('属性'))rates[key]+=value
}
function attributeModel(p,group,c,r){
 const {passiveFacts,equipped}=require('./squire-passives.cjs');
 const sets=group==='auto'?['1','2']:[group],bySet={};
 let keepAmulet=false;
 for(const set of sets){
  const tree=c?.set===set?c.tree:passiveFacts(p,set);
  const jewels=c?.set===set?c.basis.jewels:require('./squire-jewels.cjs').jewelFacts(p,set);
  const all=tree.allAttributes;
  const rates={str:all+(jewels.strengthPct||0),dex:all,int:all};
  if(tree.contributions.some(t=>t.key==='allAttributes'&&t.source==='anoint'))keepAmulet=true;
  for(const g of equipped(p.gear,set)){
   if(r.unsafeReplacement(g))for(const line of g.mods)fixedRate(line,rates)
  }
  for(const key of keys)rates[key]=Math.max(-100,rates[key]);
  bySet[set]=rates
 }
 const branches=Object.values(bySet);
 if(!branches.some(rates=>keys.some(k=>rates[k]))&&!keys.some(k=>c?.rates?.[k])&&!keepAmulet)return null;
 // The sheet is already scaled and the fraction discarded at the source
 // is unknown. Floor just the aggregate change. In auto mode compare
 // each possible multiplier on that same sheet, never add the two sets.
 const project=flat=>{
  if(branches.length===1)return knight.attributes(p,flat,{rates:branches[0]});
  const rates=Object.fromEntries(keys.map(k=>[k,(flat[k]<0?Math.max:Math.min)(branches[0][k],branches[1][k])]));
  return knight.attributes(p,flat,{rates})
 };
 return {project,bySet,keepAmulet}
}

function checkStaff(ctx,after,choice){
 const {c,p}=ctx;
 const isOld=choice===current;
 const item=isOld?c?.staff?.current:choice.item;
 const label=isOld?'现用侍从节杖':'候选侍从节杖';
 check(item,'缺少'+label+'的穿戴需求，请粘贴完整节杖。',pending);
 // The unequipped panel already includes inherited Strength. Carry only
 // the owner's change since that measurement, including assumed passives.
 const panel=c?.staff?.panel?{...c.staff.panel}:null;
 const delta=after.str-p.str;
 if(panel&&delta!==0){
  if(c.tree?.stale||typeof c.tree?.sturdyAlly!=='boolean')panel.str=null;
  else if(c.tree.sturdyAlly&&Number.isInteger(panel.str))panel.str+=delta
 }
 let rule;
 try{rule=weaponRules({companion:c?.companion,panel,req:item})}
 catch(e){
  if(!e.publicMessage)throw e;
  check(false,e.publicMessage,pending)
 }
 // The known companion subtotal cannot prove either an attribute shortfall
 // or adequate gear. A known companion level is independent of that panel.
 for(const k of ['level',...keys]){
  if((k!=='level'&&rule.source!=='panel')||!(rule.short[k]>0))continue;
  check(false,label+'需要 '+rule.needs[k]+' '+labels[k]+'，侍从可用 '+rule.available[k]+'，还缺 '+rule.short[k]+' '+labels[k]+'。','侍从节杖需求')
 }
 check(rule.source==='panel','请填写卸下旧节杖后的侍从独立面板，不能用本体属性或侍从已知小计代替。',pending);
 if(rule.wearable!==true){
  const missing=Object.keys(labels).filter(k=>rule.short[k]===null).map(k=>labels[k]);
  const why=panel.str==null&&delta!==0&&rule.short.str==null?'请核对顽强的战友与卸杖后的力量。':'请核对侍从等级、卸杖面板和完整的节杖需求。';
  check(false,label+'的'+missing.join('、')+'尚未确认。'+why,pending)
 }
 return rule.available.str
}

function checkRequirements(requirementsInUse,used,items,facts,after,ctx,flat,choice){
 let squireStr;
 if(choice)squireStr=checkStaff(ctx,after,choice);
 else{
  const retained=staffLab.retained(ctx.c,ctx.p,after);
  if(retained)check(false,retained.message,'保留侍从节杖')
 }
 const kept=requirementsInUse.filter(x=>!used.has(x.slot));
 const incoming=items.map(it=>({name:it.name||it.base,req:requirements(it.req),values:it.values}));
 for(const {name,req,values,slot} of [...kept,...incoming]){
  for(const [key,label] of ownerChecks){
   if(!req[key])continue;
   const own=Math.max(0,values?.[key]||0);
   let available=key==='level'?facts.等级:after[key]-own;
   if(key!=='level'&&own&&(ctx.project||ctx.c)){
    const delta={[key]:flat[key]-own};
    available=(ctx.project?ctx.project(delta):knight.attributes(ctx.p,delta,ctx.c))[key]
   }
   if(Number.isFinite(available)&&available>=req[key])continue;
   const kind=values?'候选装备':slot?'保留装备':'保留技能';
   check(Number.isFinite(available),'无法确认换装后的'+label+'，请重新同步。',kind+'需求');
   check(false,kind+'「'+(clean(name)||'未命名')+'」需要 '+req[key]+' '+label+
    '，可用 '+available+'，还缺 '+(req[key]-available)+' '+label+'，已拦截该组合。',kind+'需求')
  }
 }
 return squireStr
}

function sequence(ctx,requirementsInUse,items,cache,choice){
 const {stats,r,allowed,facts,c,p}=ctx;
 check(Array.isArray(items)&&items.length<=4&&items.every(it=>it?.slot&&it.slot!=='SquireWeapon')&&new Set(items.map(it=>it.slot)).size===items.length,
  '请提供至多四个不同的本体换装部位，侍从节杖单独指定。','逐件替换');
 const deltas=items.map(it=>{
  let old=cache?.old?.get(it.slot);
  if(!old){
   const gear=allowed.find(g=>g.slot===it.slot);
   check(gear,'本体待换部位不在可选清单内。','逐件替换');
   const v=r.itemValues(gear),copies=knight.copies(p,it.slot);
   old=Object.fromEntries(keys.map(k=>[k,(v[k]||0)*copies]))
  }
  // Candidate values and cache.old already include Kalandra's Touch.
  return Object.fromEntries(keys.map(k=>[k,(it.values[k]||0)-(old[k]||0)]))
 });
 const staffBit=1<<items.length,full=choice?2*staffBit-1:staffBit-1;
 const origin={str:0,dex:0,int:0};
 const start=c||ctx.project?(ctx.flat||origin):stats;
 const add=(panel,d)=>Object.fromEntries(keys.map(k=>[k,(panel[k]||0)+d[k]]));
 const attrs=ctx.project||(raw=>c?knight.attributes(p,raw,c):raw);
 function validate(mask,raw,next){
  const equipped=items.filter((_,i)=>mask&(1<<i));
  return checkRequirements(requirementsInUse,new Set(equipped.map(i=>i.slot)),equipped,facts,next,ctx,raw,
   choice&&(!(mask&staffBit)?current:choice))
 }
 let finalStrength;
 if(choice){
  check(c&&c.staff?.current,'请先导入现用侍从节杖及卸杖面板。',pending);
  check(choice.item&&Number.isInteger(choice.id)&&choice.id>0,'请指定有效的侍从节杖候选。','侍从节杖需求');
  // Check the actual baseline, any proposed point changes, and the target
  // independently. Never reject the target because the *old* staff no longer fits.
  validate(0,origin,p);
  if(keys.some(k=>start[k]))validate(0,start,attrs(start));
  const final=deltas.reduce(add,start);
  finalStrength=validate(full,final,attrs(final))
 }
 // A subset always has the same net raw attributes, regardless of order.
 // Failed subsets need not be explored twice (at most 2^5 states).
 const failed=new Set(),reasons=new Map();
 let unknown;
 function visit(mask,panel){
  if(mask===full)return [];
  if(failed.has(mask))return null;
  for(let i=0;i<items.length+(choice?1:0);i++){
   const bit=1<<i,nextMask=mask|bit;
   if(mask&bit||failed.has(nextMask))continue;
   const staff=bit===staffBit;
   const raw=staff?panel:add(panel,deltas[i]),next=attrs(raw);
   let squireStr;
   try{squireStr=choice&&nextMask===full?finalStrength:validate(nextMask,raw,next)}
   catch(e){
    if(!e.publicMessage)throw e;
    if(e.category===pending)unknown??=e;
    if(!reasons.has(e.category)&&reasons.size<(choice?3:1))reasons.set(e.category,e.publicMessage);
    failed.add(nextMask);
    continue
   }
   const rest=visit(nextMask,raw);
   if(rest){
    const step={slot:staff?'SquireWeapon':items[i].slot,...next};
    if(Number.isInteger(squireStr))step.squireStr=squireStr;
    return [step,...rest]
   }
  }
  failed.add(mask);
  return null
 }
 const steps=visit(0,start);
 if(!steps&&unknown)throw unknown;
 check(steps,'整套最终属性达标，但逐件替换时没有能维持已识别需求的顺序。'+[...reasons.values()].join(' '),'逐件替换');
 return steps
}
module.exports={checkRequirements,sequence,attributeModel};

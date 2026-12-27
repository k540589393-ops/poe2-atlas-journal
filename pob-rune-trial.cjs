'use strict';
// Compare the same build and optional market ticket twice. A plan is a
// counterfactual; it never mutates the source or replaces the main report.
const {isDeepStrictEqual:equal}=require('node:util');
const runes=require('./pob-runes.cjs'),searcher=require('./pob-rune-search.cjs');
const pob=require('./pob.cjs'),tiers=require('./pob-tiers.cjs'),steps=require('./pob-steps.cjs');
const keys=['FireResist','ColdResist','LightningResist'];
const check=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
function panel(row){
 const read=x=>keys.map(k=>x?.[k]);
 return {total:read(row.pools),effective:read(row.sheet),caps:read(row.resistCaps)}
}
function basis(r){
 const pair=r.audit28?.banner?.after;
 const off=panel(r.after.map);
 if(!equal(off,panel(r.after.boss)))return {reason:'普通怪和标准首领的抗性条件不同。'};
 if(r.audit28?.verifiedGrants!=null&&(!pair||!equal(pair.off,off)))
  return {reason:'不灭传承与战旗抗性未核实，暂不分配符文。'};
 return pair?{...pair.on,off,banner:true}:{...off,banner:false}
}
function catalogue(r,binding){
 const map=r.after.map.armourSockets,boss=r.after.boss.armourSockets;
 const sockets=[];
 if(map&&equal(map,boss))for(const [slot,key] of Object.entries(runes.slots)){
  const entries=map[key];
  if(!Array.isArray(entries)||entries.length>3||!entries.every(x=>typeof x==='string'))continue;
  const fromGame=binding?.sockets?.filter(x=>x.slot===slot);
  if(binding&&(!fromGame||fromGame.length!==entries.length||
    !entries.every((from,i)=>fromGame.some(x=>x.index===i+1&&x.from===from))))continue;
  entries.forEach((from,i)=>sockets.push({slot,index:i+1,from}))
 }
 return {sockets,options:binding?binding.options:runes.catalogue(r.level)}
}
function config(opts,args){
 check(opts&&typeof opts==='object'&&!Array.isArray(opts)&&Object.keys(opts).every(k=>['locked','maxChanges'].includes(k))&&
  Array.isArray(opts.locked)&&opts.locked.length<=20&&opts.locked.every(k=>typeof k==='string'&&Object.hasOwn(runes.slots,k))&&
  (opts.maxChanges===undefined||Number.isInteger(opts.maxChanges)&&opts.maxChanges>=1&&opts.maxChanges<=6),'请确认符文保护部位和最多可调整的孔数。');
 check(args.engineVersion==='0.28.0','自动补抗需要 0.28.0 引擎和最新适配器。');
 check(args.runes===undefined&&!['fire','cold','light','life','chaos'].some(k=>args[k]),
  '自动补抗前请清除手填的符文和生命抗性差值，避免重复计算。')
}
function gaps(r){
 return [...new Set([...r.steps.flatMap(x=>x.gaps||[]),...steps.deficits(r.after.map),...steps.deficits(r.after.boss)])]
}
function confirmed(control,trial,plan,before){
 if(!tiers.sameBaseline(control,trial)||!equal(control.changes.equipment,trial.changes.equipment))
  return {ok:false,reason:'两轮的初始构筑或装备不同，无法复验。'};
 const after=basis(trial);
 if(after.reason||after.banner!==before.banner)return {ok:false,reason:after.reason||'两轮战旗条件不同。'};
 const proof=searcher.verify(plan,after);
 if(!proof.ok)return proof;
 if(after.banner&&(!equal(after.off.caps,before.off.caps)||
   !equal(after.off.total.map((n,i)=>n-before.off.total[i]),after.total.map((n,i)=>n-before.total[i]))))
  return {ok:false,reason:'战旗开关前后的抗性变化不同，不能归因于符文。'};
 for(const scene of ['map','boss']){
  const a=control.after[scene],b=trial.after[scene];
  if(a.freeSpirit!==b.freeSpirit||a.skillId!==b.skillId||a.weaponSet!==b.weaponSet||
    ['Str','Dex','Int','Spirit','ChaosResist'].some(k=>a.sheet[k]!==b.sheet[k])||
    !plan.runes.every(x=>b.armourSockets?.[runes.slots[x.slot]]?.[x.index-1]===x.to))
   return {ok:false,reason:'引擎回读的孔位、属性、技能或保留状态出现异常。'}
 }
 const safety=gaps(trial);
 return {...proof,gaps:safety,off:after.off,
  used:plan.changes,complete:plan.complete,
  map:tiers.sceneEvidence(trial.after.map),boss:tiers.sceneEvidence(trial.after.boss),
  freeSpirit:trial.after.map.freeSpirit}
}
function create(opts,context={},run=pob.compare){
 const {menu,current=()=>true,replacing=[]}=context;
 return async function compare(args,dir,profile,groups,gear){
  config(opts,args);
  const valid=()=>check(current(),'角色、符文或市集报价已更新，请重新试算。');
  valid();
  const control=await run({...args,checkRewards:true},dir,profile,groups,gear);
  valid();
  const basis0=basis(control),note='仅核对防具现有孔位，材料和价格另计。'+(basis0.banner?
   '抗性按战旗开启情景，伤害和承伤仍用未放置旗帜的对照。':'抗性按当前引擎配置。')+'只复验补抗最多的一档。';
  const stop=reason=>{control.runeTrial={reason,note,plans:[]};return control};
  if(basis0.reason)return stop(basis0.reason);
  if(profile&&(!menu||control.level!==profile.level))return stop('未找到同一等级角色的已核实孔位。');
  const locked=new Set(opts.locked);
  if(profile){
   const rules=require('./rules.js')(profile,{});
   for(const item of profile.gear)if(rules.protect(item))locked.add(item.slot)
  }
  const blocked=[...new Set([...replacing,...(gear?.items||[]).map(x=>x.slot)])];
  const catalogue0=catalogue(control,menu);
  const search=searcher.search(catalogue0,{...basis0,level:control.level,weaponSet:control.after.map.weaponSet,
   maxChanges:opts.maxChanges,locked:[...locked],replacing:blocked});
  const report=control.runeTrial={...search,banner:basis0.banner,off:basis0.off,note};
  const original=control.audit28?.banner?.before?.on||panel(control.before.map);
  const shared=profile?.res?.slice(0,3);
  if(shared?.length===3&&shared.every(Number.isFinite)){
   report.source={shared,effective:original.effective,caps:original.caps,total:original.total};
   if(!equal(shared,original.effective))report.warning='原装的分享抗性与引擎生效值不同，先核对武器组和无减抗地图面板。禁止据此购买或覆盖符文。'
  }
  report.gaps=gaps(control);
  const plan=search.plans.at(-1);
  if(!plan)return control;
  runes.plan(plan.runes,catalogue0,[...locked,...blocked]);
  try{
   valid();
   const trial=await run({...args,runes:plan.runes,checkRewards:true},dir,profile,groups,gear);
   report.proof=confirmed(control,trial,plan,basis0)
  }catch(e){
   if(!e.publicMessage)throw e;
   report.proof={ok:false,reason:e.publicMessage}
  }
  valid();
  return control
 }
}
function brief(t){
 if(!t)return;
 const proof=t.proof;
 return {banner:t.banner,before:t.before,note:t.note,source:t.source,warning:t.warning,gaps:t.gaps,reason:t.reason||proof?.reason,
  ...(proof?.ok?{verified:proof.actual,edits:t.plans.at(-1).labels,resourceGaps:proof.gaps,remainingSpirit:proof.freeSpirit,
   map:proof.map,boss:proof.boss}:{})}
}
module.exports={panel,basis,catalogue,config,confirmed,create,brief};

'use strict';
// A player sceptre and a squire quarterstaff occupy independent inventories.
// Compare the change against the active set. Never add a local Spirit roll
// to the value printed in the item's header.
const {parseSceptre}=require('./sceptre-import.cjs');
const staff=require('./staff-lab.cjs');
const {sequence}=require('./squire-sequence.cjs');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
const panel=g=>{
 const m=g?.props?.match(/精魂\s*[:：]?\s*(\d+)/);
 return m?Number(m[1]):null
};
const restricted=g=>g?.mods?.some(line=>/精魂|保留|技能等级|技能宝石等级/.test(line)&&
 !/^该装备精魂(?:提高|降低)\d+%(?:\(\w+\))?$/.test(line.normalize('NFKC').replace(/\s+/g,'')));
function budget(p,c){
 const current=p.gear.find(g=>g.slot===c.owner);
 const printed=c.weaponFound?panel(current):null;
 const sp=c.basis.spirit;
 const free=sp.measured.on;
 const verified=c.resist.permanent&&sp.source==='verified'&&free!=null&&printed!=null&&
  printed<=p.spirit&&!c.basis.ledger.spiritGap&&!restricted(current)&&!c.tree.stale;
 const minimum=verified?Math.max(0,printed-free):null;
 return {printed,free,minimum,searchMin:Math.max(100,minimum??printed??100)}
}
function candidate(raw,c){
 check(c.owner&&c.weaponFound,'先选择本体权杖所在武器组。');
 check(!c.locked.includes(c.owner),'本组权杖已锁定。');
 return {...parseSceptre(raw),slot:c.owner}
}
function grants(p,c,item){
 const old=p.gear.find(g=>g.slot===c.owner);
 const names=new Set([...(old.grants||[]),...p.skills.filter(s=>s.grantedBy===c.owner).map(g=>g.name)]);
 const changes=[...names].map(name=>{
  const list=p.skills.filter(g=>g.grantedBy===c.owner&&g.name===name);
  const level=list.length===1?parseInt(list[0].level,10):null;
  const from=level>=1&&level<=40?level:null;
  const to=item.skills.find(x=>x.name===name)?.level??null;
  const status=!item.grants.includes(name)?item.risks.includes('grants')?'unknown':'lost':
   !from||!to||!old.grants?.includes(name)?'unknown':from===to?'same':'changed';
  return {name,from,to,status}
 });
 for(const x of item.skills)if(!names.has(x.name))changes.push({name:x.name,from:null,to:x.level,status:'added'});
 return changes
}
function audit(p,c,r,items,next,result){
 const {attrs,unmet,resistance,risk,output,net}=result,item=c.sceptre;
 const {printed,free,minimum,searchMin}=budget(p,c);
 const skills=grants(p,c,item),blocked=[],unknown=[];
 const oldFor=i=>p.gear.find(g=>g.slot===i.slot);
 const unchanged=skills.length>0&&skills.every(x=>x.status==='same')&&!item.risks.includes('grants');
 if(skills.some(s=>s.status==='lost'))blocked.push('原权杖授予的技能缺失，无法维持原配置。');
 if(!unchanged)unknown.push('授予技能或等级发生变化或缺少证据。原净化和精魂读数不能直接沿用。');
 const peers=items.filter(i=>i!==item);
 const changed=peers.some(i=>!oldFor(i)||oldFor(i).grants?.length||restricted(oldFor(i))||restricted(i)||
  i.mods.some(m=>/获得技能|赋予技能|配置/.test(m)));
 const delta=printed==null?null:item.spirit-printed;
 const ceiling=delta==null||changed||restricted(item)||restricted(oldFor(item))||c.basis.ledger.spiritGap||printed>p.spirit?
  null:p.spirit+delta;
 const left=ceiling==null||minimum==null||!unchanged||item.risks.includes('unknownLine')?null:free+delta;
 if(left==null)unknown.push('换后剩余精魂未核实。需同组开旗读数、可追溯的上限和相同保留条件。');
 else if(left<0)blocked.push('沿用原开关还缺 '+(-left)+' 精魂。');
 if(item.mods.some(m=>/没有可用精魂|无法使用精魂/.test(m)))blocked.push('候选明确限制使用精魂。');
 if(unmet.length)blocked.push('有穿戴或技能需求缺口。');
 if(resistance.gap.some(Boolean)||risk.capLoss.some(Boolean))blocked.push('试算未守住原异界三抗目标或上限。');
 if(!resistance.confirmed||!resistance.capConfirmed||risk.unverified.some(Boolean))
  unknown.push('异界常驻总抗及上限需复测，估算溢出不能拿来拆抗。');
 if(item.risks.length)unknown.push('候选有待核对的物品信息。');
 let order=null;
 if(items.some(i=>!i.req))unknown.push('部分候选缺少穿戴需求，未确认换装顺序。');
 else if(!unmet.length){
  const checked=items.map(i=>{
   const values=r.itemValues(i),count=require('./squire.cjs').copies(p,i.slot);
   return {...i,values:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v*count]))}
  });
  try{
   order=sequence({p,c,r,allowed:p.gear,facts:{等级:p.level}},r.activeRequirements(),checked).map(x=>x.slot)
  }catch(e){
   if(!e.publicMessage)throw e;
   if(e.category==='保留侍从节杖')unknown.push('侍从节杖的穿戴条件未确认。');
   else blocked.push('未找到逐件替换且保留装备与技能需求的顺序。')
  }
 }
 let attack=null;
 if(c.staff?.current){
  const {linkedComparison,distribution}=require('./squire-joint.cjs');
  const current=staff.describe(c.staff.current,c);
  const before=require('./squire.cjs').attackContext(p,c);
  const {link,estimate,b}=linkedComparison(p,c,before,current,items,null,next,attrs,net);
  attack={...distribution(estimate),link:link.mode};
  if(link.note)unknown.push(link.note);
  if(b.requirements.wearable!==true)unknown.push('侍从独立属性需要核对。')
 }
 if(!attack||attack.outcome==='unknown')unknown.push('缺少可核对的侍从节杖、手套或技能资料，不能判定实战增伤。');
 if(attack?.outcome==='lower'||output.weaker)unknown.push('存在输出损失，先保留现装。');
 if(next.tree.gearPresence!==c.tree.gearPresence)unknown.push('在场范围有变化，原站位占比仅供对照。');
 if(output.before.ignored.length||output.after.ignored.length)unknown.push('还有条件词缀未计入攻击指数。');
 return {slot:c.owner,spirit:{printed,free,minimum,searchMin,candidate:item.spirit,delta,ceiling,left},
  skills,order,attack,delta:output.delta,presence:[c.tree.gearPresence,next.tree.gearPresence],
  caps:resistance.caps,total:resistance.total,confirmed:resistance.confirmed,capConfirmed:resistance.capConfirmed,
  sockets:item.sockets,warnings:item.warnings,blocked,unknown,
  state:blocked.length?'blocked':unknown.length?'pending':'conditional'}
}
module.exports={budget,candidate,audit};

'use strict';
// An opt-in, read-only experiment. Stock or saved reservations are never
// evidence of a purchase. No model output participates in arithmetic.
const knight=require('./squire.cjs');
const staff=require('./staff-lab.cjs');
const hits=require('./squire-hits.cjs');
const expectation=require('./squire-expectation.cjs');
const analysis=require('./squire-comparison.cjs');
const progress=require('./squire-growth.cjs');
const {shortlist}=require('./kit-frontier.cjs');
const {adjustLink}=require('./squire-link.cjs');
const {requirements}=require('./transition-core.js');
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const coins={divine:'神圣石',chaos:'混沌石',exalted:'崇高石'};
const gate=(ok,category,msg)=>{if(!ok)throw Object.assign(Error(msg),{category,publicMessage:msg})};
const order=['higher','mixed','equal','lower','unknown'];
const baseScope='同一档案按现装重算，列入单换与合换。ids 是本体候选下标，staffId 为节杖编号，0 表示保留。只统计首个拦截原因。按实际填写的三种通货独立累计，不换算。';
const scope=baseScope+' evidence 独立核对旋风击频率与回放命中。无回放则分别检查旋风击、落钟和震波。完整实填等级优先，缺失时覆盖可算的分享等级假设。assumed 为真仅有全中上界。三档只比较同种币、未达目标项数最少且各项增幅下界为正的候选。低预算优先最省，性价比按下界除花费，长期先看最大额外地图缺口再看下界。多币种合换不折价。growthTrial 是同一原装下额外加点和技能增量试算，独立于报价。待核项、输入价格和库存快照均不能当作下单依据。';
function cost(ctx,body,choice){
 const all={};
 for(const it of choice?[...body,choice]:body){
  const {price,currency:k}=it;
  gate(price>0&&Object.hasOwn(coins,k)&&Math.abs(price*1000-Math.round(price*1000))<1e-6,
   '报价待核','缺少候选价格、币种或价格多于三位小数。');
  const limit=ctx.limits[k]||0;
  const single=k==='exalted'?ctx.facts.单件崇高上限:limit;
  gate(price<=single&&(it!==choice||price<=(ctx.c.staff.budget[k]||0)),coins[k]+'预算','单价超过'+coins[k]+'可用上限。');
  all[k]=(all[k]||0)+Math.round(1000*price);
  gate(all[k]<=1000*limit,coins[k]+'预算','本体和侍从合计需要 '+(all[k]/1000)+' '+coins[k]+'，超出上限 '+limit+'。')
 }
 return Object.fromEntries(Object.entries(all).map(([k,n])=>[k,n/1000]))
}
function protection(ctx,body,choice){
 gate(!choice||!ctx.c.locked.includes('SquireWeapon'),'锁定部位','侍从节杖已锁定。');
 for(const it of body){
  const old=ctx.p.gear.find(g=>g.slot===it.slot);
  const lines=[...(old?.mods||[]),...it.mods];
  const oil=g=>(g?.mods||[]).filter(m=>/配置|Allocates/i.test(m)).sort().join('\n');
  gate(oil(old)===oil(it),'涂油变化','涂油节点发生变化，需要先重建天赋和属性。');
  gate(!old?.grants?.length&&!lines.some(x=>/精魂|保留效|技能等级|授予.*技能|获得等级.*技能|配置.*侍从/.test(x))&&
   !/精魂/.test(it.props||''),'技能或精魂','涉及技能来源、等级或精魂变化，不能直接沿用现有技能配置。')
 }
}
function distribution(result){
 if(!result.ok)return {outcome:'unknown',coverage:null,cases:[]};
 const {minPct,maxPct}=result;
 const cases=result.cases.map(({scenes,...x})=>x);
 const weighted=cases.map(x=>x.weightedPct);
 const byTime=weighted.length&&weighted.every(Number.isFinite);
 const low=byTime?Math.min(...weighted):minPct,high=byTime?Math.max(...weighted):maxPct;
 return {outcome:low>0?'higher':high<0?'lower':low===0&&high===0?'equal':'mixed',
  coverage:{minPct,maxPct,weightedPct:byTime&&low===high?low:null},low,high,byTime:!!byTime,cases}
}
function linkedComparison(p,c,before,current,group,choice,next,after,loss,observedLife){
 const link=adjustLink(p,c,next,group,after,loss.life||0,observedLife);
 const changed={...next,combat:{...next.combat,holyflame:link.after}};
 const panel=c.staff.panel&&{...c.staff.panel};
 if(panel&&after.str!==p.str){
  if(c.tree.stale||typeof c.tree.sturdyAlly!=='boolean')panel.str=null;
  else if(c.tree.sturdyAlly&&Number.isInteger(panel.str))panel.str+=after.str-p.str
 }
 // Never judge a gated candidate from the pre-swap panel. A strength
 // increase on a copied ring can enable it during the selected sequence.
 changed.staff={...c.staff,panel};
 const b=staff.describe(choice?.item||c.staff.current,changed);
 const a={...c,combat:{...c.combat,holyflame:link.before}};
 const attack=knight.attackContext(p,changed,group);
 const estimate=staff.joint(a,changed,before,attack,current,b);
 return {panel,link,attack,estimate,b,changed,a}
}
function sample(ctx,before,current,group,choice,paid,proof,observedLife,bodyAlone,training,cache){
 const {p,c}=ctx,{after,missing,loss,sequence,squire:{resist,simulation},next}=proof;
 const {panel,link,attack,estimate,b,changed,a}=linkedComparison(p,c,before,current,group,choice,next,after,loss,observedLife);
 const notes=[];
 if(!resist.confirmed||!resist.capConfirmed)notes.push('异界常驻总抗或上限未实测');
 if(resist.permanent&&c.basis.spirit.measured.reserved==null)notes.push('战旗精魂保留未做开关实测');
 if(!choice&&(b.requirements.wearable!==true||current.requirements.wearable!==true))notes.push('现用节杖穿戴待核');
 if(link.note)notes.push(link.note);
 if(!estimate.ok)notes.push(estimate.reason);
 if(c.parameters.maligaro===true&&c.parameters.gloveCrit==null)notes.push('手套暴击率按低值试算');
 if(group.some(i=>!Object.values(requirements(i.req)).some(Boolean)&&!/^无(?:需求)?$/.test(i.req)))notes.push('本体候选的穿戴需求未填全');
 if(choice){
  if(b.risks.length)notes.push('候选节杖的孔位、状态或工艺需核对');
  if(b.levels.bonus!==current.levels.bonus||b.levels.bonus==null)notes.push('节杖技能等级变化未计入指数');
 }
 if((choice||after.str!==p.str)&&c.companion.checks.some(g=>!g.covered&&
    (!Object.keys(g.needs).length||Object.entries(g.needs).some(([k,n])=>!(panel?.[k]>=n)))))
  notes.push('侍从镶嵌主动技能仍依赖未确认的独立装备属性');
 if(c.tree.stale||c.leader==null)notes.push('天赋同步状态需核对');
 if(attack.mods.ignored.length||before.mods.ignored.length)notes.push('存在未计入的条件词缀');
 const spread=distribution(estimate);
 const comparison=choice?hits.compare(current.basis,b.basis,estimate,c.combat.replay,c.staff.targets):null;
 const left={actor:a,common:before,item:current},right={actor:changed,common:attack,item:b};
 const levelsForBoth=comparison||hits.compare(current.basis,b.basis,estimate);
 const {model,trial:bellTrial}=analysis.measure(left,right,estimate,levelsForBoth,cache);
 const view=analysis.envelope(model,bellTrial),evidence=analysis.assess(view);
 const growthTrial=analysis.project(left,right,levelsForBoth,training,cache);
 if(model?.flip)notes.push('钟上异常和品质会改变换装后单次震波的升降方向');
 if(Object.keys(missing).length)notes.push('仍有未达到的玩家目标');
 if(bellTrial?.conflict||bellTrial?.reversed)notes.push('同段命中对照的收益方向有分歧');
 if(bellTrial?.overLimit)notes.push('高频接触超过耐久，品质封顶待测');
 if(bellTrial?.cases?.some(x=>x.unknownElements))notes.push('钟上异常未全记录，缺失处按无异常参考');
 if(bellTrial?.unavailable)notes.push(bellTrial.unavailable);
 if(bellTrial&&evidence.state==='unknown')notes.push('该组合的回放依据不全');
 if(bellTrial&&bellTrial.quality==null)notes.push('震波品质未确认');
 if(evidence.state==='mixed')notes.push('各场景未一致提升，请先核对分段与命中');
 if(model?.unavailable)notes.push(model.unavailable);
 else if(model){
  if(model.reversed||model.conflict)notes.push('计入命中、暴击和敌人防御后，旋风击的收益方向可能变化');
  if(model.assumed.some(Boolean))notes.push('命中数据不全，未填的一侧按全中上界试算');
  if(model.rows.some(r=>r.targets.some(t=>!t.pace)))notes.push('部分目标无法比较命中期望')
 }
 const levels=comparison?.rows.filter(x=>x.index&&x.mode!=='fixed').map(({mode,index,whirling})=>({mode,whirling,...index}));
 if(comparison?.uncertain)notes.push('旋风击等级口径改变升级结论，暂不据此换杖');
 if(comparison?.sensitive)notes.push('节杖分段收益随敌人防御反转，请对照普通怪和首领。整套指数未扣敌人减伤');
 if(comparison?.unresolvedTarget)notes.push('节杖缺少元素分项，部分敌人的减伤结果无法确认');
 // Quote the extra spend against exactly the same body, only if retaining
 // the original staff passed that outfit's requirements and defense checks.
 let marginal=null;
 if(choice&&group.length&&bodyAlone){
  const old=staff.describe(c.staff.current,changed);
  const extra=staff.joint(changed,changed,attack,attack,old,b);
  if(extra.ok&&old.requirements.wearable===true){
   const {low,high,outcome,byTime}=distribution(extra);
   marginal={low,high,outcome,byTime,currency:choice.currency,price:choice.price,
    levelComparable:old.levels.bonus!=null&&old.levels.bonus===b.levels.bonus}
  }
 }
 return {ids:group.map(x=>x.id),staffId:choice?.id||0,paid,after,loss,missing,expectation:model,
  view,evidence,bellTrial,growthTrial,
  ...spread,marginal,...(levels?.length?{levels}:{}),order:sequence.map(x=>x.slot),sequence,stress:simulation.stages[0]?.shortfall??null,
  confirmed:resist.confirmed,capConfirmed:resist.capConfirmed,caps:resist.caps,source:resist.source,
  linkMode:link.mode,lifeAfter:link.mode==='observed'?observedLife:null,needsCheck:!!notes.length,notes}
}
function rank(rows,picks,limit=18){
 const winners=[],seen=new Set();
 const joint=x=>x.ids.length&&x.staffId;
 const sorted=rows.slice().sort((a,b)=>order.indexOf(a.evidence.state)-order.indexOf(b.evidence.state)||
  Number(!!a.evidence.assumed)-Number(!!b.evidence.assumed)||(b.evidence.low??-Infinity)-(a.evidence.low??-Infinity)||
  order.indexOf(a.outcome)-order.indexOf(b.outcome)||
  Number(a.needsCheck)-Number(b.needsCheck)||(b.low??0)-(a.low??0));
 if(sorted.length<=limit)return sorted;
 // Encode the independent weapon only for frontier identity. It must
 // never alias a body item in the same input. Keep representative single
 // changes visible, even when the highest increase comes from a pair.
 const append=x=>{if(x&&!seen.has(x)&&winners.length<limit){seen.add(x);winners.push(x)}};
 for(const v of picks)append(v.row);
 const groups=[sorted.filter(joint),sorted.filter(x=>!x.staffId),sorted.filter(x=>!x.ids.length)];
 for(const g of groups)append(g[0]);
 const front=shortlist(sorted.map(x=>({...x,ids:[...x.ids,100+x.staffId],row:x})),limit);
 for(const v of front)append(v.row);
 for(const x of sorted)append(x);
 return winners
}
async function evaluate(ctx,pool,verify,life,effective){
 const {c,p}=ctx;
 gate(c?.staff?.current,'缺少现装','请粘贴侍从当前节杖。');
 const slots=[...new Set(pool.map(x=>x.slot))],buckets=slots.map(slot=>pool.filter(x=>x.slot===slot));
 gate(buckets.every(g=>g.length<=8),'候选过多','联合试穿每个本体部位最多 8 件。');
 gate(life==null||buckets.every(g=>g.length===1),'生命实测','仅当每个本体部位一件候选时，可以录入全部换上后的生命。');
 const before=knight.attackContext(p,c),current=staff.describe(c.staff.current,c);
 const training=progress.review(p,c,before),engine=expectation.createCache();
 const reference=analysis.reference(c,before,current,training,engine);
 const cache={old:new Map(ctx.allowed.map(g=>[g.slot,effective(ctx,g)])),
  requirements:ctx.r.activeRequirements(),lines:new WeakMap(),before:knight.totals(p,c)};
 const staffs=[null,...c.staff.options.map((x,i)=>({...x,id:i+1}))];
 const groups=buckets.reduce((list,bucket)=>list.flatMap(x=>[x,...bucket.map(it=>[...x,it])]),[[]]);
 const rows=[],rejected={},examples={};let total=0;
 for(const group of groups){
  let bodyAlone=false;
  const subset={...ctx,facts:{...ctx.facts,件数:group.length}};
  const answer={decision:'联合试穿',choices:group.map(x=>({id:x.id}))};
  for(const choice of staffs){
   if(!group.length&&!choice)continue;
   if(++total%48===0)await wait();
   try{
    protection(ctx,group,choice);
    const paid=cost(ctx,group,choice);
    const proof=verify(subset,pool,pool,answer,cache,{choice});
    rows.push(sample(ctx,before,current,group,choice,paid,proof,group.length===pool.length?life:null,bodyAlone,training,engine));
    if(!choice)bodyAlone=true
   }catch(e){
    if(!e.publicMessage)throw e;
    const key=e.category||'其他校验';
    rejected[key]=(rejected[key]||0)+1;
    examples[key]??={ids:group.map(x=>x.id),staffId:choice?.id||0,message:e.publicMessage}
   }
  }
 }
 const picks=analysis.tiers(rows),samples=rank(rows,picks);
 return {model:'CN-1.0-joint/1',scope,limits:ctx.limits,
  training,reference,tiers:picks.map(({row,currency,labels})=>({labels,currency,ids:row.ids,staffId:row.staffId,
   paid:row.paid,low:row.evidence.low,needsCheck:row.needsCheck,missing:row.missing})),
  baseline:{totals:c.resist.baseline,caps:c.resist.caps,confirmed:c.resist.confirmed,source:c.resist.source,enemies:c.staff.targets,
   permanent:c.resist.permanent,spirit:p.spirit,flagBase:c.basis.spirit.flagBase,measured:c.basis.spirit.measured,life:p.life,staffDps:current.dps,points:ctx.flat},
  items:pool.map(({id,slot,price,currency})=>({id,slot,price,currency})),
  summary:{total,passed:rows.length,shown:samples.length,rejected,examples,
   evidence:Object.fromEntries(order.map(k=>[k,rows.filter(x=>x.evidence.state===k).length])),
   outcomes:Object.fromEntries(order.map(k=>[k,rows.filter(x=>x.outcome===k).length]))},samples}
}
// Model input is always recomputed. Never trust an imported result, pass
// through clipboard text, arbitrary rejection messages or seller data.
function digest(report){
 const {model,scope,summary:{examples,...summary},baseline,limits,items,samples}=report;
 const {training,reference,tiers,pobNote}=report;
 return {model,scope,baseline,limits,items,summary,training,reference,tiers,...(pobNote?{pobNote}:{}),
  samples:samples.map(({sequence,cases,expectation:x,bellTrial:t,...s})=>({...s,
   expectation:x?.rows?{assumed:x.assumed,conflict:x.conflict,reversed:x.reversed,flip:x.flip}:x,
   bellTrial:t?{unavailable:t.unavailable,reversed:t.reversed,conflict:t.conflict,quality:t.quality,overLimit:t.overLimit}:null}))}
}
async function fromWeb(p,input,checkEvidence){
 const {kit,squire,points,targets,strategy}=input;
 gate(kit&&Array.isArray(kit.items)&&kit.items.length<=24,'载入失败','请确认组合候选。');
 const {items,wallet,jointLife}=kit;
 // Use the same allowlist on the local website and in MCP. Never take a
 // supplied profile or a ready-made result from the joint comparison form.
 const args=JSON.parse(JSON.stringify({profile:p,items,wallet,joint:true,jointLife,squire,points,targets,strategy}));
 gate(!kit.requiresEvidence||typeof checkEvidence==='function','宝石需求','已保存的试穿使用过 PoB2 需求，请重新附加同组现装试算。');
 const result=await require('./mcp.cjs').callTool('compare_kits',args,checkEvidence);
 gate(result?.model==='CN-1.0-joint/1','试穿失败',result?.error||'联合试穿数据不完整。');
 gate(!kit.requiresEvidence||result.pobNote&&!result.pobNote.startsWith('未采用'),'宝石需求',result.pobNote||'缺少原有 PoB2 宝石需求。');
 if(result.pobNote&&!result.pobNote.startsWith('未采用')){
  result.proofGroup=checkEvidence().武器组;
  gate(!kit.proofGroup||result.proofGroup===kit.proofGroup,'宝石需求','与保存时的 PoB2 武器组不同，请附加原武器组试算。')
 }
 return result
}
module.exports={evaluate,digest,fromWeb,linkedComparison,distribution};

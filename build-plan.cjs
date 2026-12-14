'use strict';
const kit=require('./build-kit.js'),equipment=require('./transition-core.js'),skills=require('./skill-context.cjs');
const db=require('./poe2db.js');
const slots=['Helm','BodyArmour','Gloves','Boots','Amulet','Belt','Ring','Ring2','Weapon','Weapon2','Offhand','Offhand2'];
const actions=['保留','过渡','更换','补齐','停用'];
const verdicts=['先优化现装','可以试切','准备后切换','暂缓切换','建议另练','资料不足'];
const list=properties=>({type:'array',items:object(properties)}),text={type:'string'},enumOf=values=>({type:'string',enum:values});
function object(properties){return {type:'object',properties,required:Object.keys(properties),additionalProperties:false}}
const schema=object({
 title:text,verdict:enumOf(verdicts),decision:text,weakness:text,
 options:list({build:text,fit:text,cost:text,tradeoff:text}),
 items:list({slot:enumOf(slots),action:enumOf(actions),reason:text,requirement:text}),
 skills:list({skill:text,role:text,supports:text,usage:text}),
 nodes:list({id:{type:'integer'},reason:text}),
 respec:text,ascendancy:text,stages:list({title:text,action:text,verify:text}),rotation:text,rollback:text
});
const instructions=`
你是玩家的配装顾问。核心方案写入 plan，简报 summary 和 steps 必须与之统一。先根据构筑任务的模式工作。
优化现有 BD 时保持玩家主技能和玩法，找证据最强的瓶颈，给出最值得先做的改动，并与另一种投入比较。
按想法配装时把玩家的描述变成可以落地的目标技能和核心机制，检查当前职业、升华、武器组和预算能否实现。已选主技能只代表现状，目标技能可以不在当前技能栏。若不能直接切换，请给可玩的近似方案并说明另练的条件。
用现装转型时主动从已装备的武器、核心词缀、可保留装备和已点天赋中挑出 2 至 3 条具体的可行路线，目标未填也要给出有依据的选项。比较原 BD 与新路线，先给最能复用装备且符合玩家目标的一条，再说明什么情况下另一条更好。不要声称绝对最优。优先满足目标、锁定部位、资源和存活门槛，再比较操作、伤害与成本。
plan.title 是明确的推荐流派，decision 用一两句写出为何推荐和切换条件，weakness 引用实际数值指出目前短板。options 每条写流派、匹配的装备词缀或天赋证据、缺什么以及放弃什么。items 覆盖主要装备，最多 12 件，写明保留、过渡、更换或补齐的具体条件和卸下损失，数字不能与装备试算矛盾。必须保留锁定部位。两套武器分开。budget 是总崇高石上限，null 未设置，0 不采购，另有单件上限。价格未知时只给筛选上限。没有足够预算或需要换职业时不要先拆现装。market 仅针对最有价值且允许更换的可搜索部位。
skills 给主技能、核心辅助、增益或防御等 2 到 5 组，注明优先级、用途、兼容性、资源要求和无法满足时的替代。目标机制不确定时标明。rotation 分清怪和首领。nodes 从天赋证据 candidates 中只选 0 到 3 个实际有益的节点 ID，按建议投入顺序说明理由和代价，无法核实则空数组。路径与所需点数由工具计算，不可发明节点、默认已点或把当前节点数量当作剩余点。respec 写分批调整和保留哪些连接、升华与属性，不能凭空要求退某个节点；ascendancy 给出适用方向及前提。stages 给 3 个可操作阶段，先准备、再试用、最后稳定或继续优化，每段有具体动作和同条件验证。rollback 给出失败时恢复办法。各字段讲具体决策，每项最多两句。
如实比较同样预算下的两个方案。区分能用面板验证的收益、要实测的推断和不能确定的机制。没有支持数据时不得给出虚构的增伤或收益数字。若有目标节点，明确评价值得优先点、留到以后还是不适用，解释此节点的效果和放弃的其他选择。available 为可用普通天赋点，0 时把新增点数列为后续升级路线。若天赋证据 stale 为 true，旧记录不能当作当前角色状态。
目标技能.facts 仅描述计划中的技能，不能归给当前技能。技能索引仅用于核对简体中文名称，不能证明技能当前可用、装备满足要求或辅助兼容。plan.skills 的 skill 字段每行尽量只填一个准确的游戏技能名，优先级写入 role。`;
function context(p,input,who,short){
 const sel=kit.strategy(p,input.strategy);
 sel.target=short(sel.target,100);
 const gear=equipment.analyze(p,sel);
 const hint=[sel.target,who.玩法,who.目标,who.卡点,sel.mode==='improve'?who.主技能:'',...gear.sets.filter(x=>sel.weaponSet==='auto'||sel.weaponSet===x.id).flatMap(x=>x.items.map(i=>i.kind))].join(' ');
 const exact=Object.hasOwn(db.active,sel.target)?sel.target:null;
 const names=exact?[exact]:Object.keys(db.active).filter(n=>n.length>=3&&sel.target.includes(n)).sort((a,b)=>b.length-a.length);
 const matched=names.filter((n,i)=>!names.slice(0,i).some(x=>x.includes(n)));
 const target=matched.length===1?{name:matched[0],slug:db.active[matched[0]].slug}:null;
 return {技能索引:sel.mode==='improve'&&!sel.target?undefined:{主动:Object.keys(db.active).join('、'),辅助:Object.keys(db.supports).join('、')},构筑任务:{...sel,模式:kit.modes[sel.mode]},装备试算:gear,天赋证据:kit.treeFacts(p,sel,hint),目标技能:target?{...target,facts:skills.localFacts(target)}:null}
}
function sanitize(raw,data){
 if(!raw||typeof raw!=='object')return null;
 const clean=(s,n=360)=>typeof s==='string'&&s.trim().length<=n&&!/(?:[<>]|https?:\/\/|www\.|javascript:|data:text\/)/i.test(s)?s.trim():'';
 const strings=(o,keys)=>Object.fromEntries(keys.map(k=>[k,clean(o?.[k])]));
 const rows=(field,keys,max)=>Array.isArray(raw[field])?raw[field].slice(0,max).map(o=>strings(o,keys)).filter(o=>Object.values(o).every(Boolean)):[];
 const base=strings(raw,['title','decision','weakness','respec','ascendancy','rotation','rollback']);
 if(!base.title||!base.decision||!verdicts.includes(raw.verdict))return null;
 const items=rows('items',['slot','action','reason','requirement'],12).filter((v,i,all)=>slots.includes(v.slot)&&actions.includes(v.action)&&all.findIndex(x=>x.slot===v.slot)===i);
 const allowed=new Set((data?.天赋证据?.candidates||[]).map(n=>n.id));
 const nodes=Array.isArray(raw.nodes)?raw.nodes.slice(0,3).map(n=>({id:n?.id,reason:clean(n?.reason)}))
  .filter((n,i,a)=>Number.isInteger(n.id)&&n.reason&&(!data||allowed.has(n.id))&&a.findIndex(b=>b.id===n.id)===i):[];
 const locked=data?.构筑任务?.locked||[];
 return {...base,verdict:raw.verdict,options:rows('options',['build','fit','cost','tradeoff'],3),
  items:items.filter(x=>!locked.includes(x.slot)||x.action==='保留'),skills:rows('skills',['skill','role','supports','usage'],5),
  nodes,stages:rows('stages',['title','action','verify'],4)}
}
module.exports={schema,instructions,context,sanitize};

'use strict';

// Keep different stages separate. A skill's built-in conversion is not the
// character's final damage mix after equipment, support gems and passives.
function skillFacts(db,skill,name){
 const facts={},groups=new Map();
 for(const part of skill?.parts||[])for(const raw of part.stats||[]){
  const stat=raw.replace(/\s+/g,' ').trim().replace(/。$/,'');
  if(!/伤害/.test(stat)||!/\d+(?:\.\d+)?\s*[%％]/.test(stat)||!/(?:转化|转换|转为)/.test(stat))continue;
  if(!groups.has(stat))groups.set(stat,new Set());
  if(part.name)groups.get(stat).add(part.name)
 }
 if(groups.size){
  const details=Array.from(groups,([stat,parts])=>[...parts].map(n=>'「'+n+'」').join('和')+stat).join('，');
  facts.conversion=name+(details.startsWith('「')?'的':'')+details+'。这是技能自带的转化比例，最终伤害构成还要看角色面板。'
 }
 if(skill?.tags?.length)facts.tags=name+'的技能标签包括'+skill.tags.join('、')+'。';
 if(skill?.weapons?.length)facts.weapons=name+'可使用'+skill.weapons.join('、')+'。';
 const row=db.skillLevels?.find(x=>x.name===name);
 for(const key of ['current','next']){
  const stats=row?.[key];
  if(!stats)continue;
  const req=Object.entries({lv:'角色等级',str:'力量',dex:'敏捷',int:'智慧'})
   .filter(([k])=>stats[k]>0).map(([k,label])=>label+' '+stats[k]);
  if(req.length)facts[key]=name+(key==='next'?'下一级':'当前等级')+'的基础需求为'+req.join('、')+'。'
 }
 return Object.fromEntries(Object.entries(facts).filter(([,v])=>v.length<=320&&!/(https?:\/\/|www\.|javascript:|data:text\/)/i.test(v)))
}

const conversion=/转伤|(?:物理|物|冰|火|电|闪电|混沌)转(?:物|冰|火|电|闪电|混沌|元素)|转(?:化|换)(?:比例|率|条目|词条|机制)|伤害.{0,15}转[化换为]|转[化换为].{0,10}(?:物理|元素|冰|火|电|混沌)/;
const request=/[?？]|确认|核对|看清|核实|查[看证明]|检查|贴出|复述|转述|补充|提供|记下|告诉|发[给来]|抄|截图|缺少|缺失|未知|未明|不明确|不清楚|不确定|待查|无法判断|多少|写的是|是否/;
const personal=/命中率|命中值|耗魔|魔耗|魔力消耗|实测|实战|输出占比|伤害占比|实际伤害|最终伤害|各伤害类型|输出构成|玩法|主打|主玩|主要[靠用打]|常用|偏好|打算|你选|计划|倾向|DPS/i;
const contextual=/额外|其他来源|总转[化换伤]|最终转[化换伤]|天赋|装备|词缀|符文|辅助|戒指|手套|武器提供/;
function topic(text,facts){
 if(!request.test(text)||contextual.test(text)||personal.test(text))return;
 if(/已(?:经)?(?:确认|核实|核对)|无需|不用|不必/.test(text)&&!/[?？]/.test(text))return;
 if(facts.conversion&&(conversion.test(text)||/(?:主技能|技能本身|技能基础)的?伤害构成/.test(text)))return 'conversion';
 if(facts.tags&&/技能标签|技能的标签|有哪些标签/.test(text))return 'tags';
 if(facts.weapons&&/武器(?:种类|类型)?要求|可(?:以)?使用哪.*武器|需要什么武器|支持哪些武器/.test(text))return 'weapons';
 if(/(?:技能|宝石|升级|下一级)/.test(text)&&/(?:等级|属性|力量|智慧|敏捷)(?:需求|要求|门槛)|需要多少(?:级|点?力量|点?敏捷|点?智慧)/.test(text)){
  const key=/下一级|升级|升到/.test(text)?'next':'current';
  if(facts[key])return key
 }
}
function sameQuestion(question,player){
 if(!player?.补充?.trim()||/^(未知|未填写)$/.test(player.补充.trim()))return false;
 const clean=s=>(s||'').normalize('NFKC').replace(/[\s\p{P}]+/gu,'').replace(/^(?:请问|请再确认|再问一下|请补充|请确认)/,'').toLowerCase();
 const last=clean(player.上次追问);
 return !!last&&last!=='未知'&&last===clean(question)
}

// A planned skill may not be equipped yet. Never transfer the current
// skill's mechanics to a different skill or an ambiguous comparison.
function factSelector(data){
 const db=data.PoE2DB||{},goal=data.目标技能;
 const main=db.mainSkill?.name||db.selectedSkill||data.玩家?.主技能,target=goal?.name;
 const changing=['idea','convert'].includes(data.构筑任务?.mode)||!!(target&&target!==main);
 const facts=new Map();
 if(main)facts.set(main,skillFacts(db,db.mainSkill,main));
 if(target&&goal.facts?.name===target&&(!goal.slug||goal.facts.slug===goal.slug))
  facts.set(target,{...facts.get(target),...skillFacts(db,goal.facts,target)});
 const names=[...new Set([main,target,...(data.技能||[]).map(s=>s.name)])].filter(n=>n&&n!=='未知'&&n!=='请根据搭配判断');
 function named(s){
  const found=names.filter(n=>s.includes(n));
  if(!found.length)return;
  const distinct=found.filter(n=>!found.some(m=>m!==n&&m.includes(n)));
  return distinct.length===1?distinct[0]:null
 }
 return (sentence,hint)=>{
  let key=named(sentence);
  if(key===undefined){
   if(/目标技能|新技能|转型后(?:的)?主技能/.test(sentence))key=target;
   else if(/(?:当前|原来|现有|已装备)(?:的)?主技能/.test(sentence))key=main;
   else if(hint)key=named(hint);
   else if(!changing)key=main
  }
  return facts.get(key)
 }
}
function reviewAdvice(report,data={}){
 const select=factSelector(data),used=new Set(),out={...report};
 function review(text,fallback='',hint='',collect=true){
  if(!text)return text;
  // Work on clauses rather than dropping an entire mixed request.
  let found,kept='';
  for(const sentence of text.match(/[^。；;!?？\n！]+[。；;!?？\n！]*/g)||[]){
   const facts=select(sentence,hint);
   if(!facts){kept+=sentence;continue}
   const end=sentence.match(/[。；;!?？\n！]+$/)?.[0]||'';
   const body=sentence.slice(0,sentence.length-end.length);
   const chunks=body.split(/([，,]|以及|并且|并(?=看清|核对|确认|检查)|[、和](?=命中率|每次耗魔|单次耗魔|转伤|技能标签))/);
   let rest='',removed=false;
   for(let i=0;i<chunks.length;i+=2){
    const clause=chunks[i].trim();
    const kind=topic(clause+end,facts);
    if(kind){removed=true;found=facts[kind];if(collect)used.add(found);continue}
    if(clause)rest+=(rest?chunks[i-1]:'')+clause
   }
   if(!removed){kept+=sentence;continue}
   if(!rest||/(?:详情|说明|描述|面板)(?:中|里|上)?$/.test(rest)&&!personal.test(rest))continue;
   kept+=rest+end
  }
  return !found?text:kept.trim()||(fallback==='fact'?found:fallback)
 }
 out.summary=review(report.summary,'fact');
 out.steps=report.steps.map(s=>{
  const title=review(s.title,'比较主技能的实际输出');
  const reason=review(s.reason,'fact');
  const verify=review(s.verify,'在相同武器组和增益下，对比调整前后的持续输出。');
  return {...s,title,reason,verify}
 });
 for(const key of ['skills','gear','combat','passives','road','season'])if(report[key])out[key]=review(report[key],'fact');
 if(report.plan){
  // Only touch explanation fields, preserving validated choices and node IDs.
  function fields(row,keys,hint=''){
   const clean={...row};
   for(const k of keys)if(typeof row[k]==='string')clean[k]=review(row[k],'fact',hint,false);
   return clean
  }
  const plan=fields(report.plan,['decision','weakness','respec','ascendancy','rotation','rollback']);
  for(const [key,keys] of Object.entries({
   options:['fit','cost','tradeoff'],items:['reason','requirement'],skills:['role','supports','usage'],
   nodes:['reason'],stages:['title','action','verify']
  }))if(Array.isArray(plan[key]))plan[key]=plan[key].map(row=>fields(row,keys,row.skill||row.build||row.title));
  out.plan=plan
 }
 out.question=review(report.question);
 if(sameQuestion(out.question,data.玩家))out.question='';
 else if(out.question)out.question=out.question.replace(/[^?？]+[?？]*/g,q=>sameQuestion(q,data.玩家)?'':q).trim();
 for(const fact of used){
  if(out.summary.includes(fact)||out.skills?.includes(fact))continue;
  for(const k of ['summary','skills']){
   if(!out[k])continue;
   const combined=out[k]+(/[。？！]$/.test(out[k])?'':'。')+fact;
   if(combined.length<=800){out[k]=combined;break}
  }
 }
 return out
}
module.exports={reviewAdvice};

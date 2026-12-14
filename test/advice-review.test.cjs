'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {reviewAdvice}=require('../advice-review.cjs');
const {validate,finalize}=require('../ai.cjs');
function evidence(){
 return {玩家:{主技能:'充能挥砍'},PoE2DB:{
  mainSkill:{name:'充能挥砍',slug:'Charged_Slash',tags:['攻击','近战'],weapons:['单手剑','双手剑'],
   parts:['基本','就绪回旋','投射物'].map((name,i)=>({name,stats:['将物理伤害的 '+(i===2?100:75)+'% 转化为闪电伤害']}))},
  skillLevels:[{name:'充能挥砍',current:{lv:66},next:{lv:72,str:90}}]
 }}
}
function advice(question){
 return validate({summary:'优先补电抗。',skills:'比较辅助。',gear:'核对替换损失。',passives:'保留属性。',road:'推进异界。',season:'对照当前进度。',combat:'与首领保持距离。',question,
  steps:Array.from({length:3},()=>({title:'检查主攻面板',reason:'确认当前命中率。',verify:'记录每次耗魔。',page:'skills'})),pick:'none'})
}
test('有多段转化的数据时，用资料解答静态问题，保留主攻实测和同句的换装建议',()=>{
 const raw=advice('充能挥砍的技能说明里，转伤是多少？');
 raw.summary='分析当前主攻。尚未确认主技能的伤害构成，右戒优先用来补电抗。';
 raw.steps[0].reason='实测角色命中率和每次耗魔。';
 raw.steps[0].verify='记下命中率和实战耗魔，并看清技能说明里的转伤条目。';
 const original=structuredClone(raw),d=evidence(),out=reviewAdvice(raw,d);
 assert.deepEqual(raw,original);
 assert.equal(out.question,'');
 assert.match(out.summary,/基本.*就绪回旋.*75%.*闪电.*投射物.*100%/);
 assert.match(out.summary,/右戒优先用来补电抗/);
 assert.doesNotMatch(out.summary,/尚未确认/);
 assert.equal(out.steps[0].reason,raw.steps[0].reason);
 assert.equal(out.steps[0].verify,'记下命中率和实战耗魔。');
 assert.deepEqual(reviewAdvice(out,d),out);
 assert.deepEqual(validate(out),out)
});
test('不碰玩家额外转化、实战构成、具体打法或其他技能，缺少静态资料时保持原文',()=>{
 const d=evidence();
 d.技能=[{name:'另一技能'}];
 for(const question of ['你是否从天赋获得额外转伤？','实战中主要靠投射物还是近战？','主技能命中率和每次耗魔是多少？','实际伤害构成是什么？','物转电玩法还是物理玩法？','另一技能的转伤条目写的是什么？']){
  const r=advice(question);assert.deepEqual(reviewAdvice(r,d),r)
 }
 const r=advice('转伤条目写的是什么？');
 assert.deepEqual(reviewAdvice(r,{PoE2DB:{mainSkill:null}}),r);
 d.PoE2DB.mainSkill.parts=[{name:'基本',stats:['攻击速度总增 15%']}];
 assert.deepEqual(reviewAdvice(r,d),r)
});
test('支持其他技能和元素，并区分已知技能说明与仍需实测的问题',()=>{
 const d=evidence(),r=advice('请核对转伤比例，以及命中率是多少？');
 d.PoE2DB.mainSkill={name:'测试技能',parts:[{name:'爆炸',stats:['将物理伤害的 60% 转化为火焰伤害']}]};
 Object.assign(r.steps[0],{title:'核实技能的转伤',reason:'暂时不清楚物转火比例。',verify:'记下技能说明里的转伤条目。'});
 const out=reviewAdvice(r,d);
 assert.match(out.summary,/爆炸.*60%.*火焰/);
 assert.doesNotMatch(out.steps[0].title,/核实/);
 assert.doesNotMatch(out.steps[0].verify,/记下/);
 assert.equal(out.question,'命中率是多少？');
 assert.deepEqual(validate(out),out)
});
test('有对应证据才解答标签、武器要求和下一级需求',()=>{
 for(const [question,fact] of [['主技能有哪些标签？',/攻击、近战/],['这个技能的武器要求是什么？',/单手剑、双手剑/],['下一级的属性需求是多少？',/角色等级 72、力量 90/]]){
  const r=advice(question),out=reviewAdvice(r,evidence());
  assert.equal(out.question,'');
  assert.match(out.summary,fact);
  assert.deepEqual(reviewAdvice(r,{}),r)
 }
});
test('已回答的上次问题不会重复提出，但保留未答问题和新增问题',()=>{
 const r=advice('当前实战命中率是多少?');
 for(const 补充 of ['','未知'])assert.equal(reviewAdvice(r,{玩家:{上次追问:r.question,补充}}).question,r.question);
 const 玩家={上次追问:'请问，当前实战命中率是多少？',补充:'约 95%'};
 assert.equal(reviewAdvice(r,{玩家}).question,'');
 r.question='当前实战命中率是多少？每次耗魔是多少？';
 assert.equal(reviewAdvice(r,{玩家}).question,'每次耗魔是多少？')
});
function conversion(){
 const d=evidence();
 d.技能=[{name:'充能挥砍'}];
 d.构筑任务={mode:'convert',target:'寒霜爆'};
 d.目标技能={name:'寒霜爆',slug:'Frost_Bomb',facts:{name:'寒霜爆',slug:'Frost_Bomb',tags:['法术','冰霜']}};
 return d
}
test('未装备的转型目标按自己的机制核对，主技能与目标证据不串用',()=>{
 const d=conversion(),raw=advice('目标技能有哪些标签？');
 raw.summary='确认寒霜爆的技能标签。';
 raw.steps[0].reason='请确认寒霜爆的技能标签。';
 raw.skills='请复述充能挥砍的转化比例。';
 const out=reviewAdvice(raw,d);
 assert.match(out.summary,/寒霜爆.*法术、冰霜/);
 assert.doesNotMatch(out.summary,/充能挥砍|近战/);
 assert.match(out.steps[0].reason,/寒霜爆.*法术、冰霜/);
 assert.match(out.skills,/充能挥砍.*75%.*100%/);
 assert.equal(out.question,'');
 assert.deepEqual(reviewAdvice(out,d),out)
});
test('没有目标证据、两技能比较或指代不明时不擅自代入当前技能',()=>{
 const d=conversion();
 for(const question of ['请核对技能标签。','请比较寒霜爆和充能挥砍的技能标签。','今后打算主玩寒霜爆还是充能挥砍？']){
  const raw=advice(question);assert.deepEqual(reviewAdvice(raw,d),raw)
 }
 for(const facts of [null,d.PoE2DB.mainSkill]){
  d.目标技能.facts=facts;
  const raw=advice('寒霜爆有哪些标签？');
  assert.deepEqual(reviewAdvice(raw,d),raw)
 }
});
test('方案说明字段按行内技能核对，保留选择、实际需求和个人信息问题',()=>{
 const d=conversion(),raw=advice('');
 raw.plan={title:'寒霜爆',decision:'请复述充能挥砍的转化比例。',verdict:'准备后切换',
  skills:[{skill:'寒霜爆',role:'主攻',supports:'比较辅助',usage:'请确认技能标签。'}],
  options:[{build:'寒霜爆',fit:'请核对技能标签。',cost:'未知',tradeoff:'失去近战距离'}],
  nodes:[{id:44605,reason:'核对充能挥砍的技能标签。'}],
  items:[{slot:'Weapon',action:'保留',reason:'实测当前武器额外转伤。',requirement:'保留力量'}],
  stages:[{title:'检查寒霜爆',action:'请核对技能标签。',verify:'实测首领战中耗魔是否可持续。'}]};
 const copy=structuredClone(raw);
 const out=reviewAdvice(raw,d);
 assert.deepEqual(raw,copy);
 assert.match(out.plan.decision,/充能挥砍.*75%.*100%/);
 for(const line of [out.plan.skills[0].usage,out.plan.options[0].fit,out.plan.stages[0].action])
  assert.match(line,/寒霜爆.*法术、冰霜/);
 assert.equal(out.plan.nodes[0].id,44605);
 assert.match(out.plan.nodes[0].reason,/充能挥砍.*攻击、近战/);
 assert.deepEqual(out.plan.items,raw.plan.items);
 assert.equal(out.plan.stages[0].verify,raw.plan.stages[0].verify);
 assert.equal(out.summary,raw.summary);
 assert.deepEqual(reviewAdvice(out,d),out)
});
test('正式报告在过滤节点后保留目标技能校正，缓存重读结果一致',()=>{
 const d=conversion(),raw=advice('');
 d.可搜索部位=[];
 d.天赋证据={candidates:[{id:44605}]};
 raw.plan={title:'法术转型',decision:'请确认寒霜爆的技能标签。',verdict:'准备后切换',
  nodes:[{id:44605,reason:'核对当前主技能的武器要求。'},{id:99999,reason:'非候选'}]};
 const out=finalize(raw,d);
 assert.match(out.plan.decision,/寒霜爆.*法术、冰霜/);
 assert.equal(out.plan.nodes.length,1);
 assert.match(out.plan.nodes[0].reason,/充能挥砍.*单手剑、双手剑/);
 assert.deepEqual(finalize(out,d),out)
});

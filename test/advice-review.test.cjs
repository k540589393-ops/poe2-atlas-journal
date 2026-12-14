'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {reviewAdvice}=require('../advice-review.cjs');
const {validate}=require('../ai.cjs');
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

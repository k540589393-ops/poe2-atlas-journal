'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chooseSkill,createResolver}=require('../skill-context.cjs');
const demo=require('../demo.js'),{payload,finalize}=require('../ai.cjs');
function example(){
 const p=demo();
 p.skills=[{name:'充能挥砍',level:'16',supports:[],count:0,req:''},{name:'火球',level:'9',supports:[],count:0,req:''}];
 return p
}
function raw(question,impact){
 const step={title:'对比两套戒指',reason:'看净增属性',verify:'对比旧戒指和候选',page:'market'};
 return {summary:'对比三抗',gear:'戒指',skills:'对比辅助',passives:'力量',combat:'走位',season:'派遣',road:'地图',steps:[step,step,step],pick:'none',question,impact}
}
test('顾问和 MCP 构筑上下文均包含当前技能等级、分段效果与基础倍率',()=>{
 const data=payload(example(),{answers:{主技能:'充能挥砍'}});
 const {mainSkill,skillLevels}=data.PoE2DB;
 assert.equal(mainSkill.name,'充能挥砍');
 assert.equal(skillLevels[0].current.mana,24);
 assert.deepEqual(skillLevels[0].current.damagePct,{基本:167,就绪回旋:167,投射物:154});
 assert.ok(mainSkill.parts[2].stats.some(s=>s.includes('100%')));
 assert.equal(chooseSkill(example().skills,{}),null);
 assert.equal(chooseSkill(example().skills,{补充:'我使用充能挥砍'}).slug,'Charged_Slash');
 assert.equal(chooseSkill(example().skills,{主技能:'闪电箭矢'}),null);
 assert.equal(chooseSkill(example().skills,{主技能:'__proto__'}),null)
});
test('只展示影响取舍且还没回答过的问题，可以完全没有追问',()=>{
 const data=payload(example(),{answers:{主技能:'充能挥砍'},dialog:[{question:'常用什么武器？',answer:'双手剑'}]});
 const impact='缺魔时优先回魔，否则比较命中词缀。',q='持续攻击会因缺魔停手吗？';
 for(const a of [raw('转伤比例是多少？',impact),raw(q,''),raw('请问常用什么武器?',impact),raw('',impact)]){
  const out=finalize(a,data);
  assert.equal(out.question,'');assert.equal(out.impact,'')
 }
 const out=finalize(raw(q+'还需要多少力量？',impact),data);
 assert.equal(out.question,q);assert.equal(out.impact,impact)
});
test('已收录技能无需联网，索引中缺机制的技能仅按可信路径获取，并发请求共用缓存',async()=>{
 const db={active:{甲:{slug:'Alpha'},乙:{slug:'Beta'}},skills:{甲:{facts:{name:'甲',slug:'Alpha'}}},revision:'1'};
 let calls=0,now=500;
 const resolve=createResolver({db,clock:()=>now,read:async slug=>{calls++;assert.equal(slug,'Beta');return 'page'},
  parse:(html,name,slug)=>({name,slug,parts:[{name:'基本',stats:['测试']} ]})});
 assert.equal((await resolve({name:'甲',slug:'Alpha'})).name,'甲');
 assert.equal(await resolve({name:'乙',slug:'../Alpha'}),null);
 const b={name:'乙',slug:'Beta'};
 await Promise.all([resolve(b),resolve(b)]);
 assert.equal((await resolve(b)).name,'乙');assert.equal(calls,1);
 db.revision='2';await resolve(b);assert.equal(calls,2);
 const fail=createResolver({db,read:async()=>{calls++;throw Error()},clock:()=>now});
 assert.equal(await fail(b),null);assert.equal(await fail(b),null);assert.equal(calls,3);
 now+=61000;await fail(b);assert.equal(calls,4)
});

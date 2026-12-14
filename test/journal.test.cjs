const {test}=require('node:test');
const assert=require('node:assert/strict');
const profile=require('../demo.js');
const rules=require('../rules.js');
const ai=require('../ai.cjs');
test('换左戒要先补回旧戒指上的抗性',()=>{
 const p=profile(), r=rules(p,()=>({})), [best]=r.upgradePlan().picks;
 assert.equal(best.g.slot,'Ring');
 assert.deepEqual([best.v.ice,best.v.light,best.v.int],[24,58,13]);
 assert.equal(best.gains.light,29);
 assert.equal(r.gemGoal().target,16);
 p.res[2]=75;p.int=116;
 assert(!r.actions().some(a=>['res','int'].includes(a[0])));
 assert.equal(r.gemGoal().ready,16)
});
test('没有灵体时不套用召唤流规则',()=>{
 const p=profile();p.skills=[];p.role='Monk';
 assert.equal(rules(p,()=>({})).gemGoal(),null)
});
test('AI 数据不含角色名、头像地址和分享链接',()=>{
 const p=profile();p.hero='private-account';p.share='private-link';p.gear[0].src='private-icon';
 const d=ai.payload(p,{targets:{price:7}});
 assert.equal(d.每件崇高上限,7);
 assert.doesNotMatch(JSON.stringify(d),/private-/);
 assert.equal(d.备选[0].搜索.light,58)
});

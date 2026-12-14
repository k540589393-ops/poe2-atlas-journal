'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const d=require('../dps.js'),sample=require('../demo.js');
test('单只 DPS 与平均命中伤害两种输入一致，数量和有效时间只各算一次',()=>{
 const a=d.scenario({dps:1000,units:4,uptime:75});
 const b=d.scenario({hit:400,rate:2.5,units:4,uptime:75},'hit');
 assert.deepEqual(a,b);assert.equal(a.total,3000);
 const c=d.scenario({dps:1200,units:3,uptime:75});
 assert.equal(d.compare(a,c).changePct,-10);
 assert.equal(d.compare(a,c).breakEven,100*3000/3600)
});
test('零基准不产生无限涨幅，未输入或无效数据不参与建议',()=>{
 const s={dps:1000,units:4,uptime:0};
 assert.equal(d.compare(d.scenario(s),d.scenario({...s,uptime:100})).changePct,null);
 for(const bad of [{units:0},{units:1.5},{uptime:101},{dps:' '},{dps:-10},{uptime:null},{dps:Infinity}]){
  assert.equal(d.scenario({...s,...bad}),null)
 }
 assert.equal(d.scenario(s,'hit'),null)
});
test('装备、属性或技能变更后停止向 AI 提交旧试算',()=>{
 const p=sample();
 const s={skillIndex:0,current:{dps:1000,units:4,uptime:75},candidate:{},stamp:d.stamp(p),mode:'dps',compare:true};
 assert.equal(d.evaluate(s,p).advice,null);
 s.candidate={...s.current,units:5};
 const a=d.evaluate(s,p).advice;
 assert.equal(a.current,3000);assert.equal(a.candidate,3750);assert.equal(a.changePct,25);
 assert.ok(d.summary(a).includes('+25%'));
 for(const update of [t=>t.skills[0].level++,t=>t.gear[0].mods.push('test'),t=>t.int++]){
  const alt=sample();update(alt);assert.equal(d.evaluate(s,alt).advice,null);assert.ok(d.evaluate(s,alt).stale)
 }
});

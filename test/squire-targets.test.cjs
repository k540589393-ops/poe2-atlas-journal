'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {prepare,hit,accuracyChance,expected}=require('../squire-targets.cjs');

// Synthetic Lunar Quarterstaff from tools/probe-squire-bases.cjs.
const empty=[0,0];
const ranges={physical:[282,480],lightning:[10,262],fire:empty,cold:empty,chaos:empty,untyped:[]};
const [map,boss]=prepare({},80);
const close=(actual,value)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-value)<1e-8,actual+' ≠ '+value);

test('固定版等级表按 1 起算，非自定敌人同时提供护甲和闪避',()=>{
 assert.deepEqual(prepare({},1).map(x=>x.evasion),[24,24]);
 assert.deepEqual([map.armour,map.evasion,boss.armour,boss.evasion],[4803,905,4803,905]);
 assert.deepEqual(prepare({},93).map(x=>x.evasion),[996,996]);
 assert.deepEqual(prepare({targetLevel:81},93).map(x=>x.evasion),[923,923]);
 const enemy={fire:0,cold:30,lightning:10,chaos:-20,armour:50};
 assert.deepEqual(prepare({enemy},null),[{id:'custom',...enemy}]);
 assert.throws(()=>prepare({enemy:{...enemy,evasion:0}},81),/自定敌人/)
});

test('准确值以已计距离惩罚的数值输入，普通攻击的命中几率限制为 5% 至 100%',()=>{
 for(const [a,e,chance] of [[654,905,88],[1434,905,100],[788,905,93],[143,905,43],
  [143,100000,5],[0,905,5],[20,0,100],[3,10,63]]){
  assert.equal(accuracyChance(a,e),chance)
 }
 for(const [a,e] of [[0,0],[-1,20],[10,-1],[10,null],[null,1],['9',5],[Infinity,8],[1,NaN],[0,undefined]]){
  assert.equal(accuracyChance(a,e),null)
 }
});

test('端点先取整，暴击倍率先于物理护甲，只有物理部分过甲',()=>{
 const enemy={...boss,armour:10000},data={...ranges,physical:[144,191],lightning:empty};
 // 141% gives 203–269. Non-crit caps at 75%; crit does not.
 assert.equal(hit(data,141,enemy),59);
 close(hit(data,141,enemy,2),472*(1-10000/(10000+4720)));
 const v=expected(data,141,enemy,{chance:100,crit:10,multiplier:2});
 close(v.onHit,68.234782608696);
 assert.ok(v.critical>2*v.normal);
 const small={...data,physical:empty,lightning:[1,1],fire:[1,1],chaos:[1,1]};
 // Each 1.41 becomes 1 before applying a 3.5 multiplier or resistance.
 close(hit(small,141,boss,3.5),3.5*(.7+.7+1));
 close(hit({...small,untyped:[[1,1]]},141,boss,3.5),3.5*(.7+.7+1+.7))
});

test('低命中另作暴击确认，命中记录与尝试记录不重复扣命中率',()=>{
 const opts={chance:88,crit:12.5,multiplier:3.5};
 const a=expected(ranges,141,map,opts);
 assert.equal(a.critEffective,11);
 close(a.onHit,661.64210654326);
 close(a.perAttempt,582.24505375807);
 close(a.onHit,a.normal*.89+a.critical*.11);
 const full=expected(ranges,141,map,{...opts,chance:100});
 close(full.onHit,687.04507721616);
 assert.equal(full.perAttempt,full.onHit);
 const noHit=expected(ranges,141,map,{...opts,chance:0});
 assert.equal(noHit.onHit,noHit.normal);assert.equal(noHit.perAttempt,0);
 assert.equal(noHit.critEffective,0);
 const all=expected(ranges,141,map,{...opts,chance:100,crit:100});
 assert.equal(all.perAttempt,all.critical);
 const noBonus=expected(ranges,141,map,{...opts,multiplier:1});
 assert.equal(noBonus.normal,noBonus.critical)
});

test('不从实测均伤反推倍率，缺失的机制、来源不明的元素和非法值保留未知',()=>{
 const good={chance:90,crit:10,multiplier:2};
 for(const k of Object.keys(good)){
  for(const n of [null,undefined,'10',NaN,Infinity,-1,k==='multiplier'?0.99:100.01]){
   assert.equal(expected(ranges,141,boss,{...good,[k]:n}),null)
  }
 }
 for(const x of [null,0,-1,NaN,Infinity,'2'])assert.equal(hit(ranges,141,boss,x),null);
 assert.equal(expected(ranges,141,boss,{averageHit:3000}),null);
 assert.equal(expected(null,141,boss,good),null);
 assert.equal(expected({...ranges,physical:[10,1]},141,boss,good),null);
 assert.equal(expected(ranges,141,null,good),null);
 assert.equal(expected(ranges,0,boss,good),null);
 assert.equal(expected({...ranges,untyped:[[10,60]]},141,{...boss,cold:0},good),null);
 assert.equal(expected(ranges,141,boss),null)
});

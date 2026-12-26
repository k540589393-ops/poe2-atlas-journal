'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {compareSquireOutput,coverage}=require('../squire-output.cjs');
const compare=options=>compareSquireOutput({
 weapon:{dps:800,aps:2,crit:10},maligaro:true,before:{},after:{},...options
});
const contrast=()=>compare({
 flags:[{attackSpeed:21,attackDamageMore:10},{attackSpeed:42,attackDamageMore:20}],
 after:{allyDamage:25,allySpeed:21,allyFlat:40}
});
const empty={ok:false,minPct:null,maxPct:null,weightedPct:null,before:null,after:null,weights:null};

test('侍从覆盖率 · 未填写时只列全站位范围，不设默认分布',()=>{
 const e=contrast(),out={...empty,ok:true,minPct:0,maxPct:100,reason:null};
 assert.deepEqual(coverage(e),out);
 assert.deepEqual(coverage(e,null),out);
 assert.equal(e.dps,null);
 assert.equal(coverage(compare({})).maxPct,0)
});

test('四档依次是双重、仅在场、仅战旗、都没有，零权重不改变极值范围',()=>{
 const e=contrast();
 for(const [i,[before,after,pct]] of [[132,264,100],[100,165,65],[132,168,27.2727],[100,100,0]].entries()){
  const w=[0,0,0,0];w[i]=100;
  assert.deepEqual(coverage(e,w),{ok:true,minPct:0,maxPct:100,weightedPct:pct,before,after,weights:w,reason:null})
 }
});

test('先分别合并前后指数再算变化率，快照可复现，不修改输入',()=>{
 const e=contrast(),json=JSON.stringify(e),w=Object.freeze([40,30,20,10]);
 const r=coverage(e,w);
 assert.deepEqual(r,{ok:true,minPct:0,maxPct:100,weightedPct:66.6946,before:119.2,after:198.7,weights:w,reason:null});
 assert.notEqual(r.weightedPct,100*.4+65*.3+27.2727*.2);
 assert.notStrictEqual(r.weights,w);
 assert.equal(JSON.stringify(e),json);
 assert.deepEqual(coverage(JSON.parse(json),w),r)
});

test('换装有站位取舍时保留负号，正确识别平衡点和全负区间',()=>{
 const e=compare({before:{allyDamage:100},after:{minionDamage:25}});
 assert.deepEqual(coverage(e,[50,0,0,50]),{ok:true,minPct:-37.5,maxPct:25,weightedPct:-16.6667,
  before:150,after:125,weights:[50,0,0,50],reason:null});
 assert.equal(coverage(e,[25,0,0,75]).weightedPct,0);
 assert.equal(coverage(e,[24,0,0,76]).weightedPct,.8065);
 assert.equal(coverage(e,[26,0,0,74]).weightedPct,-.7937);
 const loss=coverage(compare({before:{minionDamage:25,allyDamage:75}}));
 assert.equal(loss.minPct,-50);assert.equal(loss.maxPct,-20)
});

test('四位小数指数按整数百分比加权保留六位，不提前截断',()=>{
 const e=compare({after:{allyDamage:.0001}});
 const r=coverage(e,[49,0,0,51]);
 assert.equal(r.before,100);assert.equal(r.after,100.000049);
 assert.equal(r.weightedPct,0);
 assert.equal(coverage(e,[51,0,0,49]).weightedPct,.0001);
 const tiny=compare({before:{allyDamage:.0001}});
 assert.equal(coverage(tiny,[1,0,0,99]).weightedPct,0)
});

test('缺少装备、站位或有效指数时附原因，不把缺失当作零',()=>{
 const w=[100,0,0,0],noGloves=compare({maligaro:false});
 assert.deepEqual(coverage(noGloves,w),{...empty,weights:w,reason:noGloves.limits[0]});
 const partial=compare({after:{allySpeed:-106},flags:[{},{attackSpeed:20}]});
 assert.equal(partial.ok,true);assert.equal(partial.presenceOnly,null);
 for(const e of [null,undefined,{},partial,...[0,-1,Infinity,NaN,1e30,'100'].map(index=>{
  const bad=contrast();bad.inside.before.index=index;return bad
 })]){
  const {reason,...r}=coverage(e);
  assert.deepEqual(r,empty);assert.ok(reason)
 }
});

test('无效占比显示可公开的输入错误，缺少装备也不能绕过验证',()=>{
 for(const w of [true,{},'100,0,0,0',[],[100,0,0],[100,0,0,0,0],[100,,,0],[-1,1,100,0],[101,0,0,0],
  [33.5,33.5,33,0],[1,2,3,4],['100',0,0,0],[100,null,0,0],[NaN,0,0,0],[Infinity,0,0,0]]){
  for(const e of [null,contrast()])assert.throws(()=>coverage(e,w),err=>/整数.*100%/.test(err.publicMessage))
 }
});

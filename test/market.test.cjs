'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {pointsPlan,withPoints,variants,tradeQuery}=require('../market-core.js');
const stats={str:32,dex:48,int:103};
const needs={floor:{int:103,str:26,dex:45},targets:{int:116,str:26,dex:45}};
test('未填写的节点保持面板，增加、改点和退点均以 5 点试算',()=>{
 const baseline=pointsPlan(stats,needs);
 assert.deepEqual(baseline.result,stats);
 assert.deepEqual(baseline.warnings,[]);
 const change=pointsPlan(stats,needs,{int:3,dex:0,str:-1});
 assert.deepEqual(change.result,{int:118,dex:48,str:27});
 assert.equal(change.remaining.int,0);
 assert.equal(pointsPlan(stats,needs,{dex:-1}).warnings.length,1);
 const plan=withPoints({ice:23,int:13},{int:0},change,needs);
 assert.equal(plan.int,0);assert.equal(plan.ice,23);
 assert.equal(stats.int,103)
});
test('核心搜索优先补抗性，放宽后仍保留等级和价格限制',()=>{
 const options=variants({life:65,ice:20,light:30},{life:65,ice:20},{light:30});
 assert.equal(options.length,3);
 assert.deepEqual(options[1].values,{light:30,ice:20});
 for(const {values} of options){
  const q=tradeQuery({slot:'Belt',values,lvl:65,price:12});
  assert.deepEqual(q.filters.req_filters.filters,{lvl:{max:65}});
  assert.deepEqual(q.filters.trade_filters.filters.price,{option:'exalted',max:12})
 }
});
test('要求三维为可选，明确给出的零上限不应丢失，单件护盾使用装备过滤器',()=>{
 const q=tradeQuery({slot:'Gloves',values:{es:90,light:28},price:20,lvl:70,requirements:{str:0,dex:48,int:103}});
 assert.equal(q.filters.req_filters.filters.str.max,0);
 assert.equal(q.filters.equipment_filters.filters.es.min,90);
 assert.equal(q.stats[0].filters.length,1)
});

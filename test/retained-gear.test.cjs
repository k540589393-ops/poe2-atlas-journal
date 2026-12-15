'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js');
const {context,buildQueries,candidates,verify}=require('../trade-live.cjs');

function swap(p,{bonus=0,req='',targets={},points={},weaponSet='auto'}={}){
 const ctx=context(p,{count:2,wallet:{chaos:3},strategy:{weaponSet},points,targets});
 const queries=buildQueries(ctx,{searches:['Ring2','Belt'].map(slot=>({slot,key:'light',min:20}))});
 const pool=candidates(ctx,queries,queries.map((q,i)=>({queryId:'demo'+i,items:[
  {id:'listed'+i,price:1,currency:q.currency,req:i?req:'',mods:['闪电抗性 +20%',...(i&&bonus?['+'+bonus+' 智慧']:[])]}
 ]})));
 return verify(ctx,queries,pool,{decision:'模拟换装',choices:[{id:0},{id:1}]})
}
test('多件联查拦截保留技能失效，另一件补足 23 智慧后放行',()=>{
 const p=demo();p.skills[0].req='等级 50 · 智慧 100';
 assert.throws(()=>swap(p),/保留技能.*需要 100 智慧.*可用 77.*还缺 23 智慧/);
 assert.equal(swap(p,{bonus:23}).after.int,100);
 assert.throws(()=>swap(p,{bonus:22}),/还缺 1 智慧/);
});
test('识别反向属性格式和保留装备需求，旧件需求不残留，软目标只作提示',()=>{
 const p=demo(),chest=p.gear.find(g=>g.slot==='BodyArmour');
 chest.req='需求：等级 54, 100 智慧';
 assert.throws(()=>swap(p),/保留装备.*还缺 23 智慧/);
 chest.req='等级 51 · 智慧：77';
 p.gear.find(g=>g.slot==='Ring2').req='智慧 103';
 assert.equal(swap(p).missing.int,undefined);
 assert.equal(swap(p,{targets:{int:95}}).missing.int,18);
 assert.throws(()=>swap(p,{req:'等级 67, 70 智慧'}),/候选装备.*还缺 1 等级/);
 assert.throws(()=>swap(p,{bonus:23,req:'100 智慧'}),/候选装备.*还缺 23 智慧/);
});
test('保留武器需求按组区分，未选择时保护双组',()=>{
 const p=demo();
 p.gear.push({slot:'Weapon2',name:'第二组',req:'智慧 100',mods:[],props:''});
 assert.equal(swap(p,{weaponSet:'1'}).items.length,2);
 for(const weaponSet of ['2','auto'])assert.throws(()=>swap(p,{weaponSet}),/第二组.*还缺 23 智慧/);
});

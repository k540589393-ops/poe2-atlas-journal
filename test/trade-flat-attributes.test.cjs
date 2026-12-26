'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),rules=require('../rules.js'),trade=require('../trade-live.cjs');
const {analyze}=require('../transition-core.js');
function compare(mods,expected){
 const p=demo(),g=p.gear.find(x=>x.slot==='Ring2');
 g.mods=mods;
 const live=rules(p,()=>({})).itemValues(g);
 const old=analyze(p).slots.find(x=>x.slot==='Ring2').loss;
 for(const info of [live,old])assert.deepEqual([info.str||0,info.dex||0,info.int||0],expected)
}
test('联查和卸装共用无条件词缀，前后置、双属性、全属性和来源标签只计一次',()=>{
 compare(['+9 力量与敏捷 (implicit)','全属性 +5（符文）','+4 点智慧 (desecrated)'],[14,14,9]);
 compare(['敏捷和智慧提高 20','+3 力量 (rune)','+2 所有属性 (fractured)'],[5,22,22]);
 compare(['力量、敏捷及智慧 +3','+9 敏捷 (crafted)'],[3,12,3])
});
test('Unicode 负号与降低词缀都表示扣减，不得当加成',()=>{
 compare(['−18 力量','敏捷 －14（符文）','智慧降低 13'],[-18,-14,-13]);
 compare(['所有属性减少 5','敏捷与智慧降低 -3','−4 智慧 (rune)'],[-5,-8,-12])
});
test('条件属性、属性门槛、百分比和依赖属性的其他数值不进入常驻属性',()=>{
 compare(['低血时 +20 智慧','持盾时 +15 全属性','力量大于 100 时获得额外伤害','每 20 智慧获得 1 生命',
  '你拥有的所有属性提高 5%','力量需求降低 10%','智慧提高 10%','智慧不超过 100 时获得魔力','+6 力量与敏捷 (implicit)'],[6,6,0])
});
test('联查与手填组合都不能用临时智慧或负值凑够保留技能需求',async()=>{
 for(const [mod,old] of [['低血时 +20 智慧',23],['智慧 −13',0],['智慧降低 13',0]]){
  const p=demo();
  p.int=100;
  p.gear.find(g=>g.slot==='Ring2').mods=old?['+'+old+' 智慧']:[];
  p.gear.find(g=>g.slot==='Belt').mods=[];
  p.skills=[{name:'示例技能',level:'12',count:0,supports:[],req:'智慧 90'}];
  const opts={count:2,league:p.league,hash:'demo',wallet:{chaos:3}};
  const items=['Ring2','Belt'].map((slot,i)=>({slot,currency:'chaos',price:1,mods:['+45 生命上限',...(i?[]:[mod])]}));
  const card={archive:{hash:opts.hash,profile:p}};
  const plan=await trade.live(card,{...opts,phase:'plan'},()=>({searches:items.map(it=>({slot:it.slot,key:'life',min:35}))}));
  const batches=plan.queries.map((q,i)=>({queryId:'mock'+i,total:1,items:[{...items[i],id:'listing'+i}]}));
  await assert.rejects(trade.live(card,{...opts,phase:'choose',batches,id:plan.id},()=>assert.fail('无合格组合时不能再调用选案模型')),
   /保留技能.*智慧/);
  const manual=await trade.compareKits(p,{...opts,items});
  assert.equal(manual.summary.passed,0)
 }
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const sample=require('../demo.js'),createRules=require('../rules.js'),marketCore=require('../market-core.js');
const script=fs.readFileSync(require.resolve('../market-ui.js'),'utf8');
function market(strategy){
 const P=sample(),saved={strategy,price:20},rules=createRules(P,()=>saved);
 const slots={Ring:'左戒',Ring2:'右戒',Belt:'腰带',Helm:'头盔',Amulet:'项链',Boots:'鞋子',Gloves:'手套',BodyArmour:'胸甲',Offhand:'副手'};
 const report={pick:'Ring',market:{slot:'Ring',values:{ice:20}}};
 const elements={},prepared={};
 const $=sel=>elements[sel]??=( {textContent:'',removeAttribute(k){delete this[k]},setAttribute(k,v){this[k]=v}} );
 const ctx=vm.createContext({...rules,P,saved,slots,marketCore,hash:'demo',basePlan:rules.upgradePlan,
  activeAdvice:()=>({report}),icon:()=>'',labels:()=>'',linkBuy:()=>'',draft:null,$,
  prepare:(el,q)=>{prepared[Object.keys(elements).find(k=>elements[k]===el)]=q}});
 vm.runInContext(script,ctx);
 ctx.upgradePlan=ctx.buildOffers;
 return {ctx,saved,$,prepared,ring:P.gear[0],other:P.gear[1]}
}
const max=q=>q.filters.trade_filters.filters.price.max;
test('锁定部位不接受模型或本地推荐，也不生成手动搜索链接',()=>{
 const {ctx,ring,other}=market({locked:['Ring','Ring','__proto__']});
 const offers=ctx.buildOffers().picks;
 assert.ok(offers.length);
 assert.ok(!offers.some(x=>x.g.slot==='Ring'));
 assert.equal(ctx.queryFor(ring,{ice:20}),null);
 assert.equal(max(ctx.queryFor(other,{ice:20})),20);
 assert.match(ctx.marketNotice(),/左戒/);
 assert.doesNotMatch(ctx.marketNotice(),/__proto__/)
});
test('总预算为零停用购买建议和搜索，仍保留比较提示',()=>{
 const {ctx,ring,$}=market({budget:0,locked:[]});
 assert.equal(ctx.buildOffers().picks.length,0);
 assert.equal(ctx.queryFor(ring,{ice:10},999),null);
 ctx.draft={slot:'Ring',price:30};
 $('#tradeSearch').href='stale';
 ctx.refreshOffers();
 assert.equal($('#tradeSearch').href,undefined);
 assert.equal($('#tradeSearch')['aria-disabled'],'true');
 assert.match($('#tradeSummary').textContent,/0 E.*对比/);
 assert.match(ctx.marketNotice(),/暂停购买/)
});
test('单件限价和总预算分别保存，首页、AI 筛选和放宽链接取较低值',()=>{
 const {ctx,ring,other,saved,prepared,$}=market({budget:8});
 assert.equal(ctx.buildOffers().picks[0].ai,true);
 assert.equal(max(ctx.queryFor(ring,{fire:18})),8);
 assert.equal(max(ctx.queryFor(other,{dex:18},4)),4);
 ctx.draft={slot:'Ring',price:20,lvl:68,on:['ice','light'],v:{ice:30,light:25}};
 $('#tradeSummary').textContent='标签 · ≤ 20 E · ≤ 68 级';
 ctx.refreshOffers();
 assert.match($('#tradeSummary').textContent,/单件搜索上限 8 E/);
 assert.ok(prepared['#quickBuy']&&prepared['#plan0']&&prepared['#option0-0']);
 assert.ok(Object.values(prepared).every(q=>max(q)===8));
 assert.equal(saved.price,20);
 assert.equal(saved.strategy.budget,8);
 saved.strategy.budget=null;
 assert.equal(max(ctx.queryFor(ring,{fire:18})),20)
});

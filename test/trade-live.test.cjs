'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const rules=require('../rules.js'),demo=require('../demo.js'),market=require('../market-core.js');
const {live,context,buildQueries,candidates,verify}=require('../trade-live.cjs');
const input={hash:'demo',phase:'plan',count:2,wallet:{exalted:10,chaos:3,divine:1},league:'瓦尔克拉斯征服者',strategy:{locked:['BodyArmour'],budget:8},targets:{price:6},settingsRevision:'test'};
const plan={why:'分摊抗性',searches:[{slot:'Ring',key:'totalEle',min:80},{slot:'Belt',key:'light',min:20}]};
const card={archive:{profile:demo(),hash:input.hash}};
const ctx=context(card.archive.profile,input),queries=buildQueries(ctx,plan);
const batches=queries.map((q,i)=>({queryId:'demo'+i,items:[{id:'listed'+i,price:1,currency:q.currency,mods:['所有元素抗性 +10%','冰霜和闪电抗性 +12%','+5 全属性'],seller:'must-not-pass'}]}));
const pool=candidates(ctx,queries,batches);
const reply={decision:'选左戒和腰带',risks:'核对需求',choices:[{id:2,why:'抗性'},{id:4,why:'补余量'}]};
test('官方三币种独立筛选，支持总元素抗性，不混用崇高石单件上限',()=>{
 assert.equal(queries.length,6);
 assert.deepEqual(queries.slice(0,3).map(x=>x.query.filters.trade_filters.filters.price),[{option:'exalted',max:6},{option:'chaos',max:3},{option:'divine',max:1}]);
 assert.deepEqual(queries[0].query.stats[0].filters,[{id:'pseudo.pseudo_total_elemental_resistance',value:{min:55}}]);
 assert.throws(()=>market.tradeQuery({slot:'Ring',currency:'usd',values:{}}));
 assert.throws(()=>context(demo(),{...input,wallet:{chaos:0}}));
 assert.throws(()=>context(demo(),{...input,strategy:{budget:0}}))
});
test('实际挂单独立扣旧件，准确合并多抗、全属性，分别记账',()=>{
 const result=verify(ctx,queries,pool,reply);
 assert.deepEqual(result.paid,{divine:1,chaos:1});
 const old=demo().gear.filter(g=>['Ring','Belt'].includes(g.slot)).map(ctx.r.itemValues);
 assert.equal(result.after.light,demo().res[2]+44-old[0].light-old[1].light);
 assert.equal(result.after.int,demo().int+10-old[0].int-old[1].int);
 assert.equal(result.after.fire,demo().res[0]+20-old[0].fire-old[1].fire);
 assert.equal(result.items.some(i=>'seller' in i),false)
});
test('不接受虚构、重复、超支、币种错误及锁定部位',()=>{
 for(const pair of [[1,1],[2,5],[0,10],[0,1]])assert.throws(()=>verify(ctx,queries,pool,{...reply,choices:pair.map(id=>({id}))}));
 assert.throws(()=>buildQueries(ctx,{searches:[plan.searches[0],{slot:'BodyArmour',key:'life',min:10}]}));
 assert.equal(candidates(ctx,queries,batches.map(b=>({...b,items:b.items.map(i=>({...i,currency:'abc'}))}))).length,0);
 const p=demo();p.gear[0].mods.push('在场的友军获得等同于25%伤害的额外混沌伤害');
 assert.ok(!context(p,input).facts.可换部位.includes('Ring'));
 assert.ok(!rules(p,()=>({})).upgradePlan().picks.some(o=>o.g.slot==='Ring'))
});
test('只有 API 能选组合，查无可用挂单不再调模型，不使用过期或重放的搜索',async()=>{
 let calls=0;
 const invoke=async prompt=>{
  assert.ok(!prompt.includes('must-not-pass')&&!prompt.includes(card.archive.profile.hero));
  return ++calls===3?reply:plan
 };
 const start=await live(card,input,invoke);
 const choose={...input,phase:'choose',id:start.id,batches:batches.map(b=>({...b,items:[]}))};
 const none=await live(card,choose,invoke);
 assert.equal(calls,1);assert.deepEqual(none.items,[]);
 await assert.rejects(live(card,choose,invoke),/过期/);
 const run=await live(card,input,invoke);
 const pick=await live(card,{...choose,id:run.id,batches},invoke);
 assert.deepEqual(pick.paid,{divine:1,chaos:1});
 await assert.rejects(live(card,{...input,hash:'old'},invoke),/角色/);
 assert.equal(calls,3)
});
test('只读市集连接使用腾讯域名和原价，过滤卖家身份及空挂单，拒绝未登录',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 let handle,mode=200;
 const urls=[];
 const sandbox={chrome:{runtime:{id:'id',onMessage:{addListener:fn=>{handle=fn}}}},crypto:require('node:crypto').webcrypto,TextEncoder,AbortSignal,setTimeout:fn=>fn(),
 fetch:async(url,opts)=>{
  assert.equal(opts.credentials,'same-origin');urls.push(url);
  return {status:mode,ok:mode===200,json:async()=>opts.method?{id:'demo',result:['listed0'],total:1}:{result:[null,{id:'listed0',item:{explicitMods:[{description:'智慧 +10'}]},listing:{account:{name:'secret'},price:{currency:'exalted',amount:1}}}]}}
 }};
 vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/weapon-panel.js'),'utf8'),sandbox);
 vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/official.js'),'utf8'),sandbox);
 const go=()=>new Promise(res=>handle({type:'atlas-search-only',league:input.league,queries:[queries[0]]},{id:'id'},res));
 const res=await go();assert.equal(res.batches[0].items[0].mods[0],'智慧 +10');
 assert.doesNotMatch(JSON.stringify(res),/secret/);
 assert.ok(urls[0].startsWith('https://poe.game.qq.com/api/trade2/search/poe2/'));
 assert.equal(urls[1],'https://poe.game.qq.com/api/trade2/fetch/listed0?query=demo');
 await new Promise(resolve=>setImmediate(resolve));mode=401;assert.match((await go()).error,/登录/)
})

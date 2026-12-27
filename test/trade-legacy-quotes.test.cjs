'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,buildQueries,candidates,live,compareKits}=require('../trade-live.cjs');
const demo=require('../demo.js');
const plan={searches:['Ring','Ring2'].map(slot=>({slot,key:'life',min:35}))};
const row=(id,currency='chaos')=>({id,price:1,currency,mods:['+40 生命上限'],fingerprint:'a'.repeat(64)});
const batch=(queryId,items=[],missing=0)=>({queryId,items,total:items.length+missing,inspected:items.length+missing});
const ctx=context(demo(),{count:2,wallet:{chaos:3,divine:3}});
const queries=buildQueries(ctx,plan);

test('市集和手填单价采用同一千分位精度，不能把微量超支舍去',async()=>{
 const make=(price,currency)=>({wallet:{[currency]:1},items:['Ring','Ring2'].map((slot,i)=>
  ({slot,price:i?0.6:price,currency,mods:['+40 生命上限']}))});
 for(const currency of ['chaos','divine','exalted']){
  assert.deepEqual((await compareKits(demo(),make(0.4,currency))).samples[0].paid,{[currency]:1});
  await assert.rejects(compareKits(demo(),make(0.4000000005,currency)),/最多三位小数/);
 }
 const items=[0.4000000005,1.001,0.001,0.0000000001].map((price,i)=>({...row('listed'+i),price}));
 assert.deepEqual(candidates(ctx,[queries[0]],[batch('live',items)]).map(x=>x.price),[1.001,0.001]);
});

test('旧扩展漏报失效编号时，跨币种、左右戒都不能继续用可能改价的旧报价',()=>{
 const old=batch('old',[row('sharedRing')]);
 for(const q of queries.slice(1)){
  const ambiguous=batch('later',[row('otherRing',q.currency)],1);
  assert.throws(()=>candidates(ctx,[queries[0],q],[old,ambiguous]),/重新加载.*扩展/);
 }
});

test('未知编号的过滤不影响无关部位或随后明确复核的报价',()=>{
 const first=batch('old',[row('sharedRing')]);
 const ambiguous=batch('middle',[],1);
 const belt=buildQueries(ctx,{searches:[plan.searches[0],{slot:'Belt',key:'life',min:35}]})[2];
 assert.deepEqual(candidates(ctx,[queries[0],belt],[first,ambiguous]).map(x=>x.listing),['sharedRing']);
 const last=batch('last',[row('sharedRing')]);
 assert.deepEqual(candidates(ctx,queries.slice(0,3),[first,ambiguous,last]).map(x=>x.slot),['Ring','Ring2']);
});

test('新版按失效编号精确剔除，数量矛盾时停止',()=>{
 const first=batch('old',[row('sharedRing'),row('keptRing')]);
 const later={...batch('later',[row('otherRing','divine')],1),unconfirmed:['sharedRing']};
 assert.deepEqual(candidates(ctx,queries.slice(0,2),[first,later]).map(x=>x.listing),['keptRing','otherRing']);
 for(const inspected of [-1,0,1.5,17,'1'])
  assert.throws(()=>candidates(ctx,[queries[0]],[{...first,inspected}]),/未确认报价记录/);
});

test('空槽放宽补查时，旧扩展的另一戒过滤记录不能被当作未发生',async()=>{
 const hash='test',card={archive:{profile:demo(),hash}};
 const cfg={hash,league:'瓦尔克拉斯征服者',settingsRevision:'test',count:2,relax:true,wallet:{chaos:3}};
 const start=await live(card,{...cfg,phase:'plan'},()=>plan);
 const choose=(id,batches)=>live(card,{...cfg,phase:'choose',id,batches},()=>assert.fail('不能按未确认旧价请求 AI'));
 const {retry}=await choose(start.id,[batch('one',[row('sharedRing')]),batch('two')]);
 assert.deepEqual(retry.queries.map(q=>q.slot),['Ring2']);
 await assert.rejects(choose(retry.id,[batch('later',[row('otherRing')],1)]),/重新加载.*扩展/);
});

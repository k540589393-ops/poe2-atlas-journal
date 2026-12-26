'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),{live}=require('../trade-live.cjs'),market=require('../market-core.js');
const input={hash:'snapshot',settingsRevision:'rev',count:2,league:'瓦尔克拉斯征服者',wallet:{chaos:3,exalted:4,divine:1},strategy:{budget:3,locked:['Boots']}};
const plan={why:'组合',searches:[{slot:'Ring2',key:'light',min:10},{slot:'Belt',key:'ice',min:20}]};
const pair=(i,j)=>({tier:'长期',choices:[{id:i},{id:j}],decision:'组合测试',risks:'模拟'});
const row=(id,currency,price=1,int=25)=>({id,currency,price,mods:['+'+int+' 智慧','冰霜和闪电抗性 +20%'],fingerprint:'a'.repeat(64)});
const never=async()=>assert.fail('unexpected AI request');

async function start({reason='gone',shared=true,relax=false}={}){
 const profile=demo(),card={archive:{profile,hash:input.hash}};
 profile.skills[0].req='智慧 100';
 const begin=await live(card,{...input,phase:'plan',relax},async()=>plan);
 const batches=begin.queries.map((q,i)=>({queryId:'query'+i,total:1,items:[row('listed'+i,q.currency,1,q.slot==='Belt'?0:25)]}));
 if(relax)for(const b of batches.slice(3)){b.total=0;b.items=[]}
 const choose=(id,batches)=>live(card,{...input,id,phase:'choose',batches},async()=>({...pair(0,3),alternatives:[pair(1,shared?3:4)]}));
 let result=await choose(begin.id,batches);
 if(relax){
  assert.ok(result.retry);
  result=await choose(result.retry.id,result.retry.queries.map((q,i)=>({queryId:'again'+i,total:1,items:[row('listed'+(3+i),q.currency,1,0)]})))
 }
 const checks=[];
 await market.confirmStock(result,queries=>{
  const rows=queries.map(({queryId,listing})=>({queryId,listing,checked:true,available:listing!=='listed3',reason:listing==='listed3'?reason:null}));
  checks.push(rows);return rows
 },true);
 const request={...input,phase:'recover',id:result.recovery,batches:checks};
 return {card,request,recover:()=>live(card,request,never),begin}
}
function replace(card,plan,fn,items=[row('replace1','exalted',2,0)]){
 const batches=plan.queries.map((q,i)=>({queryId:'new'+i,items:items.filter(x=>x.currency===q.currency)}));
 return live(card,{...input,phase:'choose',id:plan.id,batches},fn)
}

test('共用挂单下架后，只补查原部位。保留已确认报价，排除失效编号和未复核候选',async()=>{
 const {card,recover,begin}=await start();
 const plan=await recover();
 assert.deepEqual(plan.queries,begin.queries.slice(3));
 const result=await replace(card,plan,async prompt=>{
  assert.doesNotMatch(prompt,/listed|replace1|fingerprint|queryId|listing/);
  const offers=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"'))).挂单;
  assert.equal(offers.length,2);
  return pair(0,1)
 },[row('listed3','exalted'),row('replace1','chaos',2,0)]);
 assert.deepEqual(result.items.map(x=>x.listing),['listed0','replace1']);
 assert.deepEqual(result.paid,{exalted:1,chaos:2});
 assert.equal(result.recovery,undefined);
 await assert.rejects(recover(),/过期/);
 await assert.rejects(replace(card,plan,never),/过期/)
});
test('补查保留已放宽的过滤条件、区服、币种上限，不能通过请求更改',async()=>{
 const {request,recover}=await start({reason:'price',relax:true});
 Object.assign(request,{league:'永久',wallet:{divine:90},strategy:{locked:[]},queries:[{slot:'Boots'}]});
 const next=await recover();
 assert.equal(next.league,input.league);
 assert.deepEqual(next.queries.map(x=>[x.slot,x.min,x.price]),[['Belt',14,3],['Belt',14,3],['Belt',14,1]])
});
test('部分组合可用、未确认失效、缺少记录或跨角色、过期时不重新组装',async t=>{
 for(const v of [{shared:false},{reason:'rate-limit'}])await assert.rejects((await start(v)).recover(),/仍有可用|未确认/);
 const a=await start();
 await assert.rejects(live({...a.card},a.request,never),/过期/);
 await assert.rejects(live(a.card,{...a.request,settingsRevision:'other'},never),/过期/);
 a.request.batches[0].pop();
 await assert.rejects(a.recover(),/不完整/);
 const b=await start(),now=Date.now();
 t.mock.method(Date,'now',()=>now+300001);
 await assert.rejects(b.recover(),/过期/)
});
test('补查无货、缺校验码、价格超限不请求模型。整套超支和技能失效仍被拦截',async()=>{
 for(const items of [[],[row('listed3','exalted')],[row(['listed3'],'exalted')],[row('replace1','divine',2)],[row('replace1','chaos',1e-11)],[{...row('replace1','chaos'),fingerprint:null}]]){
  const {card,recover}=await start({reason:'item'});
  const result=await replace(card,await recover(),never,items);
  assert.deepEqual(result.absent,['Belt'])
 }
 const a=await start();
 await assert.rejects(replace(a.card,await a.recover(),async()=>pair(0,1),[row('replace1','exalted',3)]),/超出/);
 const b=await start();
 b.request.batches[0].forEach(x=>Object.assign(x,x.listing==='listed0'?{available:false,reason:'gone'}:{available:true,reason:null}));
 b.request.batches.push([{listing:'listed1',queryId:'query1',available:false,checked:true,reason:'price'}]);
 await assert.rejects(replace(b.card,await b.recover(),async()=>pair(0,1),[row('replace1','chaos',1,0)]),/智慧/)
});

test('补查与重新组装共用五分钟时限，模型返回时角色变化或已超时也丢弃',async t=>{
 const time=Date.now();
 let now=time;
 t.mock.method(Date,'now',()=>now);
 const a=await start();
 now+=290000;
 const retry=await a.recover();
 now+=10000;
 await assert.rejects(replace(a.card,retry,never),/过期/);
 const b=await start();
 await assert.rejects(replace(b.card,await b.recover(),async()=>{now+=300001;return pair(0,1)}),/过期/);
 const c=await start();
 await assert.rejects(replace(c.card,await c.recover(),async()=>{c.card.archive.hash='changed';return pair(0,1)}),/角色已变化/)
});

async function prepare(slots,groups,selection,gone){
 const card={archive:{profile:demo(),hash:input.hash}};
 const options={...input,wallet:{chaos:3},count:slots.length};
 const run=await live(card,{...options,phase:'plan'},async()=>({why:'回归',searches:slots.map(slot=>({slot,key:'ice',min:12}))}));
 const batches=groups.map((items,i)=>({queryId:'query'+i,items}));
 const result=await live(card,{...options,phase:'choose',id:run.id,batches},async()=>selection);
 const checks=[];
 await market.confirmStock(result,queries=>{
  const rows=queries.map(({queryId,listing})=>({queryId,listing,checked:true,available:!gone.includes(listing),reason:gone.includes(listing)?'gone':null}));
  checks.push(rows);
  return rows
 },true);
 const retry=await live(card,{...options,phase:'recover',id:result.recovery,batches:checks},never);
 return {card,retry}
}

test('不同组合分别缺一件时可保留交叉复核通过的部位，并去重新搜到的同一挂单',async()=>{
 const {card,retry}=await prepare(['Ring2','Belt'],[
  [row('ringOK','chaos'),row('ringOld','chaos')],[row('beltOld','chaos'),row('beltOK','chaos')]
 ],{...pair(0,2),alternatives:[pair(1,3)]},['ringOld','beltOld']);
 assert.deepEqual(retry.queries.map(q=>q.slot),['Ring2','Belt']);
 const batches=[{queryId:'again1',items:[row('ringOK','chaos')]},{queryId:'again2',items:[]}];
 const result=await live(card,{...input,phase:'choose',id:retry.id,batches},async()=>pair(0,1));
 assert.equal(result.count,2);
 assert.deepEqual(result.items.map(x=>x.listing).sort(),['beltOK','ringOK']);
 assert.equal(result.items.find(it=>it.listing==='ringOK').queryId,'again1');
 assert.deepEqual(result.paid,{chaos:2})
});

test('左右戒搜索出现相同编号时，复核只保留实际验证的报价和部位',async()=>{
 const {card,retry}=await prepare(['Ring2','Ring','Belt'],[
  [row('ringOK','chaos')],[row('ringOK','chaos',2,95),row('second','chaos')],[row('beltOld','chaos')]
 ],{...pair(0,2),choices:[{id:0},{id:2},{id:3}]},['beltOld']);
 assert.deepEqual(retry.queries.map(q=>q.slot),['Belt']);
 const result=await replace(card,retry,async()=>({...pair(0,1),choices:[{id:0},{id:1},{id:2}]}),[row('newbelt','chaos')]);
 assert.equal(result.count,3);
 assert.deepEqual(result.items.map(it=>[it.slot,it.listing,it.queryId]),[['Ring2','ringOK','query0'],['Ring','second','query1'],['Belt','newbelt','new0']])
});

test('逐件换装优先补智慧，最终达标但中途必定失效的力智互换被拦截',async()=>{
 async function swap(cycle){
  const profile=demo(),card={archive:{profile,hash:input.hash}};
  profile.skills[0].req=cycle?'智慧 100 · 力量 40':'智慧 100';
  if(cycle){
   profile.gear.find(it=>it.slot==='Belt').mods.push('+20 力量');
   profile.str+=20
  }
  const opts={...input,wallet:{chaos:2}};
  const run=await live(card,{...opts,phase:'plan'},async()=>plan);
  const batches=[{queryId:'ring',items:[{...row('newring','chaos'),mods:['+20 力量','闪电抗性 +20%']}]},
   {queryId:'belt',items:[row('newbelt','chaos',1,23)]}];
  return live(card,{...opts,phase:'choose',id:run.id,batches},async()=>pair(0,1))
 }
 assert.deepEqual((await swap(false)).sequence.map(step=>[step.slot,step.int]),[['Belt',126],['Ring2',100]]);
 await assert.rejects(swap(true),/逐件替换.*保留技能/)
});

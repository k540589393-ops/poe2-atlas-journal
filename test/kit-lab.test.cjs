'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const t=require('../trade-live.cjs'),{callTool}=require('../mcp.cjs'),demo=require('../demo.js');
const input={hash:'seed',settingsRevision:'trial',league:'瓦尔克拉斯征服者',count:2,wallet:{chaos:4}};
const choose=ids=>({choices:ids.map(id=>({id})),decision:'假设试算'});
const offer=(slot,price=1,currency='chaos',mods=['+30 全属性'])=>({slot,currency,price,mods});
async function start(n=2,price=i=>i+1,slots=['Belt','Gloves']){
 const p=demo(),card={archive:{hash:input.hash,profile:p}},cfg={...input,count:slots.length};
 const {id,queries}=await t.live(card,{...cfg,phase:'plan'},async()=>({searches:slots.map(slot=>({slot,key:'life',min:12}))}));
 const batches=queries.map((q,j)=>({queryId:'privateQuery'+j,items:Array.from({length:n},(_,i)=>({
  id:'privateListing'+j+i,price:price(i),currency:'chaos',mods:['+30 全属性','+'+(30+i)+' 生命上限'],fingerprint:'a'.repeat(64)
 }))}));
 return {card,run:call=>t.live(card,{...cfg,id,batches,phase:'choose'},call)}
}
function parse(prompt){
 assert.doesNotMatch(prompt,/privateQuery|privateListing|queryId|fingerprint|material/);
 return JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')))
}
test('按样本枚举全部组合，预算逐套生效，AI 调用前已按原编号过滤，便宜标签也对照未选组合',async()=>{
 const {run}=await start(3,i=>[1,2,4][i]);
 const d=await run(async prompt=>{
  const {整套试算:r,挂单:pool}=parse(prompt);
  assert.equal(r.summary.total,9);assert.equal(r.summary.passed,4);
  assert.deepEqual(r.summary.rejected,{'混沌石预算':5});
  assert.deepEqual(pool.map(x=>x.id),[0,1,3,4]);
  assert.deepEqual(r.samples.map(x=>x.ids),[[0,3],[0,4],[1,3],[1,4]]);
  assert.deepEqual(r.samples.at(-1).paid,{chaos:4});
  assert.equal(r.samples.at(-1).coverage,null);
  return {...choose([4,1]),tier:'低预算'}
 });
 assert.equal(d.tier,'备选');assert.match(d.risks,/更省/);assert.equal(d.lab.shown,4);
 assert.deepEqual(d.items.map(it=>it.id),[4,1])
});
test('无可行组合时不调用第二次模型，明确不买时保留试算统计',async()=>{
 const a=await start(2,()=>3);
 await assert.rejects(a.run(()=>assert.fail()),/4 套均未通过.*超出/);
 const b=await start();
 const d=await b.run(()=>choose([]));assert.equal(d.items.length,0);assert.equal(d.lab.passed,4)
});
test('大样本只接收交给模型的整套 ID，未提交的方案即使可行也不能拼入，仍可回退',async()=>{
 const a=await start(8,()=>1);
 const d=await a.run(prompt=>{
  const {整套试算:r}=parse(prompt);
  assert.equal(r.summary.total,64);assert.ok(r.summary.shown<=18);assert.ok(!r.samples.some(x=>x.ids.join(',')==='0,8'));
  return {...choose([0,8]),alternatives:[choose(r.samples[0].ids)]}
 });
 assert.match(d.decision,/首选未通过.*整套试算/);assert.equal(d.loss.life,14)
});
test('枚举时角色已变更，必须在模型收到旧快照前退出',async()=>{
 const a=await start(8,()=>1,['Belt','Gloves','Boots']);
 setImmediate(()=>{a.card.archive.hash='new'});
 await assert.rejects(a.run(()=>assert.fail()),/角色已变化/)
});
test('MCP 手填整套只作假设。防范重复挂单、跨币种超支、锁定件和伪造数值',async()=>{
 const request={profile:'demo',wallet:{exalted:1,divine:1,chaos:1},
  items:[{...offer('Ring',1,'divine'),ref:1},offer('Ring',1,'chaos'),{...offer('Ring2',1,'exalted'),ref:1},offer('Ring2',1,'chaos')]};
 const a=await callTool('compare_kits',request);
 assert.equal(a.summary.passed,2);assert.match(a.source,/手填假设/);
 assert.deepEqual(a.summary.rejected,{'重复挂单':1,'混沌石预算':1});
 assert.deepEqual(a.samples.map(x=>x.ids),[[0,3],[1,2]]);
 assert.deepEqual(a.samples[0].paid,{divine:1,chaos:1});
 for(const override of [{strategy:{locked:['Ring']}},{strategy:{mode:'convert'}},{items:[{...offer('Ring'),values:{life:300}},offer('Belt')]},
  {items:[offer('Ring',0.0001),offer('Belt')]},{items:[offer('Ring'),offer('Belt',1,'chaos',['你没有火焰抗性'])]},
  {items:[offer('Ring'),offer('Belt',1,'chaos',['所有属性提高 10%'])]},
  {items:[offer('Ring'),offer('Belt',1,'chaos',['技能宝石属性需求降低 10%'])]}]){
  assert.ok((await callTool('compare_kits',{...request,...override})).error)
 }
 const p=demo();p.gear.find(g=>g.slot==='Belt').mods.push('所有属性提高 10%');
 assert.ok(!t.context(p,input).facts.可换部位.includes('Belt'))
});

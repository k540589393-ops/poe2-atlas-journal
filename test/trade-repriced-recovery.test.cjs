'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto;
const {live}=require('../trade-live.cjs'),{confirmStock}=require('../market-core.js');
const demo=require('../demo.js'),league='瓦尔克拉斯征服者';
// Run the extension listener against successive synthetic CN snapshots.
// This transport has no external fallback. A new search has a new query ID.
async function snapshot(queries,rows,prefix){
 let handler,index=0;
 const sandbox={chrome:{runtime:{id:'test',onMessage:{addListener:fn=>{handler=fn}}}},
  crypto,TextEncoder,AbortSignal,setTimeout:fn=>fn(),fetch:async(url,opts)=>{
   let data;
   if(opts.method){
    const q=queries[index++];
    assert.deepEqual(JSON.parse(opts.body),{query:q.query,sort:{price:'asc'}});
    const ids=rows.filter(r=>r.listing.price.currency===q.currency&&
     q.slot===(r.item.baseType==='皮革腰带'?'Belt':'Ring2')).map(r=>r.id);
    data={id:prefix+index,result:ids,total:ids.length}
   }else{
    const ids=url.split('/fetch/')[1].split('?')[0].split(',');
    data={result:rows.filter(r=>ids.includes(r.id))}
   }
   return {ok:true,status:200,json:async()=>data}
  }};
 for(const script of ['weapon-panel','official'])vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/'+script+'.js'),'utf8'),sandbox);
 const result=await new Promise(resolve=>handler({type:'atlas-search-only',league,queries},{id:'test'},resolve));
 assert.equal(result.error,undefined);
 assert.doesNotMatch(JSON.stringify(result),/privateSeller/);
 return JSON.parse(JSON.stringify(result.batches))
}
const row=(id,baseType,mods,amount,currency='chaos')=>({id,item:{baseType,frameType:2,ilvl:72,explicitMods:mods},
 listing:{price:{amount,currency},account:{name:'privateSeller'}}});
const ring=row('privateRing','红玉戒指',['+23 智慧','+45 生命上限'],1);
const belt=(price=3,currency='chaos',roll=45,id='privateBelt')=>row(id,'皮革腰带',['+'+roll+' 生命上限'],price,currency);
const noModel=()=>assert.fail('无有效替代时不能请求选案模型');
function select(prompt){
 assert.doesNotMatch(prompt,/privateRing|privateBelt|privateSeller|fingerprint|queryId/);
 const data=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')));
 return {decision:'选择最新核验的整套',choices:data.整套试算.samples[0].ids.map(id=>({id}))}
}
async function scenario(changed){
 const profile=demo(),hash='demo',card={archive:{profile,hash}};
 profile.skills[0].req='智慧 100';
 const cfg={hash,settingsRevision:'test',count:2,league,wallet:{chaos:4,divine:1},strategy:{locked:['Boots']}};
 const plan=await live(card,{...cfg,phase:'plan'},()=>({searches:['Ring2','Belt'].map(slot=>({slot,key:'life',min:30}))}));
 const initial=await snapshot(plan.queries,[ring,belt()],'first');
 const current=await live(card,{...cfg,phase:'choose',id:plan.id,batches:initial},select);
 assert.deepEqual(current.paid,{chaos:4});
 const checks=[];
 const stock=await confirmStock(current,async qs=>{
  const rows=await snapshot(qs,changed?[ring,changed]:[ring],'check');
  checks.push(rows);return rows
 },true);
 assert.equal(stock.option,null);
 const retry=await live(card,{...cfg,phase:'recover',id:current.recovery,batches:checks,
  wallet:{chaos:99,divine:99,exalted:99},strategy:{locked:[]}},noModel);
 assert.deepEqual(retry.queries,plan.queries.filter(q=>q.slot==='Belt'));
 return async (rows,model=noModel)=>{
  const batches=await snapshot(retry.queries,rows,'replacement');
  return live(card,{...cfg,phase:'choose',id:retry.id,batches},model)
 }
}
test('同一挂单降价后从新快照取价，重新过整套校验，再按新报价复核',async()=>{
 const replace=await scenario(belt(2));
 const next=await replace([belt(1.375)],select);
 assert.deepEqual(next.paid,{chaos:2.375});
 const revised=next.items.find(it=>it.slot==='Belt');
 assert.equal(revised.listing,'privateBelt');
 assert.equal(revised.queryId,'replacement1');
 assert.equal(revised.price,1.375);
 assert.equal(next.recovery,undefined);
 const confirm=offer=>confirmStock(next,qs=>snapshot(qs,[ring,offer],'final'),true);
 assert.equal((await confirm(belt(1.375))).option,next);
 assert.equal((await confirm(belt(2))).option,null)
});
test('同号换币只用最初获准币种及封顶额，复验时采用最新单价和币种',async()=>{
 const replace=await scenario(belt(1,'divine'));
 const next=await replace([belt(1,'divine')],select);
 assert.deepEqual(next.paid,{chaos:1,divine:1});
 assert.equal(next.items.find(x=>x.slot==='Belt').queryId,'replacement2');
 for(const invalid of [belt(2,'divine'),belt(1,'exalted')]){
  const retry=await scenario(invalid);
  assert.deepEqual((await retry([invalid])).absent,['Belt'])
 }
});
test('重新报价不超单件上限但总价超支，仍在调用选案模型之前拦截',async()=>{
 const replace=await scenario(belt(3.001));
 await assert.rejects(replace([belt(3.001)]),/混沌石预算/)
});
test('同号重现不复用旧价，不复活撤单或属性变化，变价且换物也不接纳',async()=>{
 for(const [changed,observed] of [[belt(2),belt()],[null,belt(2)],[belt(3,'chaos',48),belt(2)],
  [belt(2,'chaos',48),belt(2,'chaos',48)]]){
  const replace=await scenario(changed);
  const rejected=await replace([observed]);
  assert.deepEqual(rejected.absent,['Belt'])
 }
 const replace=await scenario(null);
 const next=await replace([belt(1),belt(2,'chaos',52,'otherBelt')],select);
 assert.deepEqual(next.items.map(i=>i.listing),['privateRing','otherBelt']);
 assert.deepEqual(next.paid,{chaos:3})
});

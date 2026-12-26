'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto;
const {squireMarket}=require('../squire-market.cjs');
const {staffOffers}=require('../staff-offers.cjs');
const {live}=require('../trade-live.cjs');
const {panel}=require('../market-core.js');
const league='瓦尔克拉斯征服者';
// Simulate the two CN fetch pages using the real extension listener. The
// fixture may have more than 16 matches; no request can leave this sandbox.
async function read(spec,matches,fetchRows=rows=>rows){
 let handler,pages=0,searches=0;
 const sandbox={chrome:{runtime:{id:'test',onMessage:{addListener:fn=>{handler=fn}}}},
  crypto,TextEncoder,AbortSignal,setTimeout:fn=>fn(),
  fetch:async(url,opts)=>{
   let data;
   if(opts.method){
    searches++;
    assert.deepEqual(JSON.parse(opts.body),{query:spec.query,sort:{price:'asc'}});
    data={id:'privateSearch',result:matches.map(x=>x.id),total:matches.length}
   }else{
    const ids=url.split('/fetch/')[1].split('?')[0].split(',');
    assert.ok(url.endsWith('?query=privateSearch'));
    const page=matches.slice(8*pages,8*(pages+1));
    assert.deepEqual(ids,page.map(row=>row.id));
    pages++;
    data={result:fetchRows(page)}
   }
   return {ok:true,status:200,json:async()=>data}
  }};
 for(const script of ['weapon-panel','official'])vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/'+script+'.js'),'utf8'),sandbox);
 const result=await new Promise(resolve=>handler({type:'atlas-search-only',league,queries:[spec]},{id:'test'},resolve));
 assert.equal(result.error,undefined);
 assert.equal(searches,1);
 assert.ok(matches.length?pages>=1&&pages<=2:pages===0);
 assert.doesNotMatch(JSON.stringify(result),/privateSeller/);
 return JSON.parse(JSON.stringify(result.batches[0]))
}
const listing=(id,currency,item,amount=1)=>({id,listing:{price:{amount,currency},account:{name:'privateSeller'}},item});
const prop=(name,type,value,shade=0)=>({name,type,values:[[value,shade]]});
const staff=squireMarket({league,level:82,weaponSet:'1',limits:{divine:5}})
 .find(q=>q.slot==='SquireWeapon'&&q.variant==='primary');
function weapon(i,passed){
 // 700 physical DPS in either case. Official elemental DPS clears 110,
 // but only the second page has enough damage on the weapon as listed.
 return listing('staff'+String(i).padStart(2,'0'),'divine',{
  name:'示例 织术者',baseType:'月光节杖',ilvl:82,frameType:2,sockets:[{},{}],
  extended:{pdps:700,edps:120},
  properties:[prop('物理伤害',9,'300-500'),prop('元素伤害',10,passed?'10-120':'10-110',6),
   prop('暴击率',12,'10.0%'),prop('每秒攻击次数',13,'1.75')],
  requirements:[prop('等级',32,'72'),prop('敏捷',33,'115'),prop('智慧',34,'46')],
  explicitMods:['所有攻击技能等级 +3']
 },4)
}
test('节杖主搜首批八件物理秒伤够但元素面板不足，继续取第二批并保留同价第九件',async()=>{
 const batch=await read(staff,Array.from({length:19},(_,i)=>weapon(i,i===8||i===16)));
 assert.equal(batch.inspected,16);
 assert.deepEqual(batch.panel,{checked:16,passed:1});
 assert.equal(batch.items.length,8);
 const checked=staffOffers(batch,staff);
 assert.deepEqual(checked.offers.map(o=>[o.listing,o.currency,o.price]),[['staff08','divine',4]]);
 assert.equal(checked.rejected.length,7)
});
test('普通装备首批部分下架、超预算或换币，继续取样至八件，保留可用的整套方案',async()=>{
 const profile=require('../demo.js')(),hash='sample',card={archive:{profile,hash}};
 profile.skills[0].req='智慧 100';
 const cfg={hash,league,settingsRevision:'test',count:2,wallet:{chaos:3}};
 const start=await live(card,{...cfg,phase:'plan'},()=>({searches:['Ring2','Belt'].map(slot=>({slot,key:'life',min:35}))}));
 const rings=Array.from({length:18},(_,i)=>{
  const row=listing('ring00'+i,i===1?'divine':'chaos',{baseType:'红玉戒指',
   explicitMods:['+40 生命上限',...(i===8?['+23 智慧']:[])]},i===2?4:1);
  if(i>=3&&i<8)row.gone=true;
  return row
 });
 const ring=await read(start.queries[0],rings);
 assert.equal(ring.inspected,16);
 assert.deepEqual(ring.items.map(x=>x.id),[0,8,9,10,11,12,13,14].map(i=>'ring00'+i));
 const belt=await read(start.queries[1],[listing('belt001','chaos',{baseType:'皮革腰带',explicitMods:['+40 生命上限']},2)]);
 const result=await live(card,{...cfg,phase:'choose',id:start.id,batches:[ring,belt]},prompt=>{
  assert.doesNotMatch(prompt,/privateSearch|privateSeller/);
  const {整套试算:exam}=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')));
  return {decision:'符合需求',choices:exam.samples[0].ids.map(id=>({id}))}
 });
 assert.deepEqual(result.items.map(it=>it.listing),['ring008','belt001']);
 assert.equal(result.after.int,100);
 assert.deepEqual(result.paid,{chaos:3})
});
test('首批八件有效则停止，不把元素面板不足误诊为物理品质落差',async()=>{
 const full=await read(staff,Array.from({length:16},(_,i)=>weapon(i,true)));
 assert.equal(full.inspected,8);
 assert.equal(staffOffers(full,staff).offers.length,8);
 const failed=await read(staff,Array.from({length:19},(_,i)=>weapon(i,false)));
 const audit=panel.inspect(failed.items[0].weapon,panel.rule(staff.query));
 assert.equal(audit.key,'edps');
 assert.equal(audit.current,105);
 assert.match(audit.reason,/当前面板/);
 assert.equal(panel.refine(failed,staff.query),null)
});

async function retryQuote(changed,{spare=false,edit=()=>{},fetchRows}={}){
 const profile=require('../demo.js')(),hash='sample',card={archive:{profile,hash}};
 const cfg={hash,league,settingsRevision:'test',count:2,relax:true,wallet:{chaos:5}};
 const noAI=()=>assert.fail('不能把已经失效的旧价交给选案模型');
 const start=await live(card,{...cfg,phase:'plan'},()=>({searches:['Ring','Belt'].map(slot=>({slot,key:'life',min:35}))}));
 const row=(id,amount,currency='chaos')=>listing(id,currency,{name:id==='staleRing'?'失效旧戒':'普通装备',
  baseType:id.includes('Ring')?'红玉戒指':'皮革腰带',explicitMods:['+40 生命上限']},amount);
 const choose=(id,batches,fn=noAI)=>live(card,{...cfg,phase:'choose',id,batches},fn);
 const first=[row('staleRing',3),...(spare?[row('freshRing',3)]:[])];
 const {retry}=await choose(start.id,[await read(start.queries[0],first),await read(start.queries[1],[row('firstBelt',3)])]);
 assert.deepEqual(retry.queries.map(q=>q.price),[3,3]);
 // The extension discards invalid fetch results BEFORE the server sees them.
 // An unseen prior offer is still a candidate. A seen but unverified one isn't.
 const ring=await read(retry.queries[0],[changed(row('staleRing',3))],fetchRows);
 assert.equal(ring.items.length,0);
 edit(ring);
 const belt=await read(retry.queries[1],[row('newBelt',2)]);
 return choose(retry.id,[ring,belt],spare?prompt=>{
  assert.doesNotMatch(prompt,/失效旧戒|staleRing|freshRing|privateSearch|privateSeller/);
  const {整套试算:exam}=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')));
  return {decision:'保留可按原价复核的另一枚戒指',choices:exam.samples[0].ids.map(id=>({id}))}
 }:noAI)
}
test('通过真实扩展回放补查，涨价、换币、撤单、缺少报价均不得复用旧价',async()=>{
 for(const changed of [it=>{it.listing.price.amount=4;return it},it=>{it.listing.price.currency='divine';return it},
  it=>({...it,gone:true}),it=>({id:it.id,item:it.item})]){
  const result=await retryQuote(changed);
  assert.deepEqual(result.items,[]);
  assert.deepEqual(result.absent,['Ring'])
 }
});
test('补查失效只移除该编号，未被此次复查覆盖的另一枚戒指仍可参与组装',async()=>{
 const result=await retryQuote(it=>({...it,gone:true}),{spare:true});
 assert.deepEqual(result.paid,{chaos:5});
 assert.deepEqual(result.items.map(it=>it.listing),['freshRing','newBelt'])
});
test('补查同一批出现冲突，不依赖先后顺序选择低价或忽略撤单，缺失行也不沿用旧价',async()=>{
 for(const fetchRows of [([r])=>[r,{...r,gone:true}],([r])=>[{...r,gone:true},r],()=>[null],
  ([r])=>[r,{...r,listing:{price:{amount:2,currency:'chaos'}}}],
  ([r])=>[r,{...r,item:{...r.item,name:'另一件'}}]]){
  const result=await retryQuote(it=>it,{fetchRows});
  assert.deepEqual(result.absent,['Ring'])
 }
});
test('旧扩展补查有过滤但没有编号或编号个数矛盾时中止，不能猜测旧报价仍有效',async()=>{
 const changed=it=>({...it,gone:true});
 await assert.rejects(retryQuote(changed,{edit:b=>{delete b.unconfirmed}}),/重新加载.*扩展/);
 await assert.rejects(retryQuote(changed,{edit:b=>{b.unconfirmed.push('extraId')}}),/未确认报价记录/)
});
test('左右戒查询同一挂单，后续未确认则旧报价失效，后来重新确认时仅保留新报价',async()=>{
 const {context,buildQueries,candidates}=require('../trade-live.cjs');
 const ctx=context(require('../demo.js')(),{count:2,wallet:{chaos:3}});
 const qs=buildQueries(ctx,{searches:['Ring','Ring2'].map(slot=>({slot,key:'life',min:35}))});
 const row=listing('sharedRing','chaos',{baseType:'红玉戒指',explicitMods:['+40 生命上限']});
 const valid=await read(qs[0],[row]),invalid=await read(qs[1],[{...row,gone:true}]);
 assert.deepEqual(candidates(ctx,qs,[valid,invalid]),[]);
 assert.deepEqual(candidates(ctx,qs,[invalid,valid]).map(it=>it.slot),['Ring2'])
});
const ringOffer=(price,life=40,id='sharedRing',currency='chaos')=>
 listing(id,currency,{baseType:'红玉戒指',explicitMods:['+'+life+' 生命上限']},price);
const ringPlan={searches:['Ring','Ring2'].map(slot=>({slot,key:'life',min:35}))};
test('左右戒同编号原价可分别参选，变价或换物后只留下后一次查询的报价',async()=>{
 const {context,buildQueries,candidates}=require('../trade-live.cjs');
 const ctx=context(require('../demo.js')(),{count:2,wallet:{chaos:3}});
 const qs=buildQueries(ctx,ringPlan);
 const first=await read(qs[0],[ringOffer(1)]);
 const same=await read(qs[1],[ringOffer(1)]);
 const project=batch=>candidates(ctx,qs,[first,batch]).map(it=>[it.id,it.slot,it.price,it.values.life]);
 assert.deepEqual(project(same),[[0,'Ring',1,40],[1,'Ring2',1,40]]);
 assert.deepEqual(project(await read(qs[1],[ringOffer(2)])),[[0,'Ring2',2,40]]);
 assert.deepEqual(project(await read(qs[1],[ringOffer(1,50)])),[[0,'Ring2',1,50]])
});
test('同部位先后查到的同编号挂单改币种，不能沿用先返回的价格',async()=>{
 const {context,buildQueries,candidates}=require('../trade-live.cjs');
 const ctx=context(require('../demo.js')(),{count:2,wallet:{exalted:3,chaos:3}});
 const qs=buildQueries(ctx,ringPlan).filter(q=>q.slot==='Ring');
 const rows=await Promise.all(qs.map(q=>read(q,[ringOffer(2,40,'sharedRing',q.currency)])));
 assert.deepEqual(candidates(ctx,qs,rows).map(it=>it.currency),['chaos'])
});
test('只补查另一戒也应淘汰同号旧价和旧物，完全相同的报价仍可用于原部位',async()=>{
 for(const newer of [ringOffer(2),ringOffer(1,50),ringOffer(1)]){
  const profile=require('../demo.js')(),hash='sample',card={archive:{profile,hash}};
  const cfg={hash,league,settingsRevision:'test',count:2,relax:true,wallet:{chaos:3}};
  const start=await live(card,{...cfg,phase:'plan'},()=>ringPlan);
  const choose=(id,batches,fn)=>live(card,{...cfg,phase:'choose',id,batches},fn);
  const fail=()=>assert.fail('不应按同编号旧报价选案');
  const {retry}=await choose(start.id,[await read(start.queries[0],[ringOffer(1)]),await read(start.queries[1],[])],fail);
  assert.deepEqual(retry.queries.map(q=>q.slot),['Ring2']);
  const other=await read(retry.queries[0],[newer,ringOffer(1,40,'otherRing')]);
  if(newer.listing.price.amount===1&&newer.item.explicitMods[0]==='+40 生命上限'){
   const result=await choose(retry.id,[other],()=>({decision:'核对左右戒',choices:[{id:0},{id:2}]}));
   assert.deepEqual(result.items.map(it=>it.listing),['sharedRing','otherRing'])
  }else assert.deepEqual((await choose(retry.id,[other],fail)).absent,['Ring'])
 }
});
test('整套超预算补查，另一戒再次看见相同报价不应让原戒失去合法候选',async()=>{
 const profile=require('../demo.js')(),hash='sample',card={archive:{profile,hash}};
 const cfg={hash,league,settingsRevision:'test',count:2,relax:true,wallet:{chaos:5}};
 const start=await live(card,{...cfg,phase:'plan'},()=>ringPlan);
 const choose=(id,batches,fn)=>live(card,{...cfg,phase:'choose',id,batches},fn);
 const {retry}=await choose(start.id,[await read(start.queries[0],[ringOffer(3)]),
  await read(start.queries[1],[ringOffer(3,40,'otherRing')])],()=>assert.fail());
 const result=await choose(retry.id,[await read(retry.queries[0],[]),
  await read(retry.queries[1],[ringOffer(3),ringOffer(2,40,'otherRing')])],prompt=>{
  const {整套试算:exam}=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')));
  return {decision:'保留同价',choices:exam.samples[0].ids.map(id=>({id}))}
 });
 assert.deepEqual(result.paid,{chaos:5});
 assert.deepEqual(result.items.map(it=>it.slot),['Ring','Ring2'])
});

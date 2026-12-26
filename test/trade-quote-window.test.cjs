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
async function read(spec,matches){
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
    data={result:page}
   }
   return {ok:true,status:200,json:async()=>data}
  }};
 for(const script of ['weapon-panel','official'])vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/'+script+'.js'),'utf8'),sandbox);
 const result=await new Promise(resolve=>handler({type:'atlas-search-only',league,queries:[spec]},{id:'test'},resolve));
 assert.equal(result.error,undefined);
 assert.equal(searches,1);
 assert.ok(pages>=1&&pages<=2);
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

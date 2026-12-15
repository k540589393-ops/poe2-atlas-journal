'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto').webcrypto;
const {weaponAudit,tradeQuery,confirmStock}=require('../market-core.js');
const {live}=require('../trade-live.cjs');
const config={league:'瓦尔克拉斯征服者',wallet:{exalted:10},hash:'test',phase:'plan',count:2,relax:true,strategy:{weaponSet:'1'}};
const query=tradeQuery({slot:'Weapon',kind:'双手剑',price:10,lvl:81,values:{pdps:250}});
const plan={query,currency:'exalted',price:10};
const offer=(id,range='109-227')=>({id,listing:{price:{amount:1,currency:'exalted'},account:{name:'hidden-seller'}},
 item:{name:'样例',baseType:'双手剑',properties:[
  {name:'物理伤害',type:9,values:[[range,0]]},
  {name:'元素伤害',type:10,values:[['2-10',4],['5-25',5]]},
  {name:'每秒攻击次数',type:13,values:[['1.25',0]]}
 ],extended:{pdps:252,edps:26.25,hashes:{raw:'hidden-field'}},explicitMods:['智慧 +15']}});

function bridge(request){
 let handle;
 const env={chrome:{runtime:{id:'journal',onMessage:{addListener:fn=>{handle=fn}}}},crypto,TextEncoder,AbortSignal,
  setTimeout:fn=>fn(),fetch:async(url,options)=>{
   assert.equal(options.cache,'no-store');assert.equal(options.credentials,'same-origin');
   return {ok:true,status:200,json:async()=>request(url,options)}
  }};
 vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/weapon-panel.js'),'utf8'),env);
 vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/official.js'),'utf8'),env);
 return async query=>{
  const res=await new Promise(resolve=>handle({type:'atlas-search-only',league:config.league,queries:[query]},{id:'journal'},resolve));
  await new Promise(resolve=>setImmediate(resolve));
  return JSON.parse(JSON.stringify(res))
 }
}
test('市集秒伤与当前面板分开核验，多条元素伤害全计入，不二次乘品质或词缀',async()=>{
 const run=bridge((url,opt)=>opt.method?{id:'search1',total:1,result:['listed1']}:{result:[offer('listed1')]});
 const result=await run(plan),it=result.batches[0].items[0];
 assert.doesNotMatch(JSON.stringify(result),/hidden-/);
 assert.match(it.props,/2-10, 5-25/);
 assert.deepEqual(weaponAudit(it.weapon,'pdps',250),{current:210,official:252,min:250,key:'pdps',aps:1.25,reason:'当前面板低于下限'});
 assert.equal(weaponAudit(it.weapon,'edps',26).current,26.25);
 it.weapon.lines.chaos=['4 – 6'];
 assert.equal(weaponAudit(it.weapon,'dps',240).current,242.5);
 assert.equal(weaponAudit(it.weapon,'spell',50),null);
 it.weapon.listed.pdps=100;assert.match(weaponAudit(it.weapon,'pdps',190).reason,/官方/);
 for(const speed of [[],['1.5','1.2'],['1.25x'],['0']])assert.equal(weaponAudit({lines:{physical:['100-500'],speed}},'pdps',100).current,null);
 for(const range of ['500-100','未知','1-3·9-12'])assert.equal(weaponAudit({lines:{physical:[range],speed:['1.1']}},'pdps',1).current,null)
});
test('扩展仅提交试穿所需的分组数量与品质等字段，缺失和特殊物品禁用试穿',async()=>{
 const entry=offer('listed1');
 Object.assign(entry.item,{ilvl:72,rarity:'Rare',runeMods:['火焰抗性 +18%'],implicitMods:['+5 智慧'],note:'hidden-note'});
 entry.item.properties.push({type:6,name:'品质',values:[['+14%',1]]});
 const run=bridge((url,opt)=>opt.method?{id:'search1',total:1,result:['listed1']}:{result:[entry]});
 const batch=(await run(plan)).batches[0],it=batch.items[0];
 assert.doesNotMatch(JSON.stringify(batch),/hidden-/);
 assert.deepEqual(it.material,{counts:[0,1,1,0,1,0,0,0],ilvl:72,rarity:2,quality:14,corrupted:false});
 entry.item.grantedSkills=[{name:'测试'}];
 assert.equal((await run(plan)).batches[0].items[0].material,undefined)
});
test('首批过期后按同一查询补读下一批，不放宽条件，忽略 gone 和重复物品',async()=>{
 const ids=Array.from({length:25},(_,i)=>'listing'+i);
 let reads=0;
 const run=bridge((url,opts)=>{
  if(opts.method)return {id:'search1',result:ids,total:25};
  reads++;assert.ok(url.endsWith('?query=search1'));
  if(reads===1)return {result:[{...offer(ids[0]),gone:true},null]};
  assert.ok(url.includes('listing8,listing9,'));
  return {result:[offer(ids[8]),offer(ids[8]),offer(ids[17])]}
 });
 const b=(await run(plan)).batches[0];
 assert.equal(reads,2);assert.equal(b.inspected,16);assert.equal(b.total,25);assert.deepEqual(b.items.map(x=>x.id),[ids[8]])
});
test('复核同一挂单未变价但属性被换时失效，缺少库存证据不能报下架',async()=>{
 let record=offer('listed1');
 const run=bridge((url,opt)=>opt.method?{id:'search1',total:1,result:['listed1']}:{result:[record]});
 const it=(await run(plan)).batches[0].items[0];
 const args={recheck:true,listing:it.id,queryId:'search1',price:1,currency:'exalted',fingerprint:it.fingerprint};
 assert.match(it.fingerprint,/^[0-9a-f]{64}$/);
 const check=async()=> (await run(args)).batches[0];
 assert.equal((await check()).available,true);
 record.listing.account.name='other';assert.equal((await check()).available,true);
 record.item.explicitMods=['智慧 +10'];assert.equal((await check()).reason,'item');
 record=offer(it.id,'108-227');assert.equal((await check()).reason,'item');
 record.gone=true;assert.equal((await check()).reason,'gone');
 record=offer('wrongId');assert.match((await run(args)).error,/其他挂单/);
 record={id:it.id,item:{}};assert.match((await run(args)).error,/信息不完整/);
 await assert.rejects(confirmStock({items:[{...args,slot:'Weapon'}]},async()=>[{listing:it.id,queryId:'search1',available:true}]),/无法确认装备属性/)
});
test('服务端从多件候选中排除不达标、信息缺失的武器，校验码不发送模型',async()=>{
 const profile=require('../demo.js')();
 profile.gear=profile.gear.filter(g=>g.slot!=='Weapon');
 profile.gear.push({slot:'Weapon',name:'样例剑',kind:'双手剑',req:'',mods:[],props:''});
 const card={archive:{profile,hash:config.hash}};
 let calls=0;
 const call=async prompt=>{
  if(++calls===1)return {why:'两件',searches:[{slot:'Weapon',key:'pdps',min:250},{slot:'Belt',key:'fire',min:10}]};
  assert.doesNotMatch(prompt,/无面板|低面板|[a-f0-9]{64}/);
  assert.match(prompt,/"current":300/);
  return {decision:'测试',choices:[{id:0},{id:1}]}
 };
 const initial=await live(card,config,call);
 const run=bridge((url,opt)=>opt.method?{id:'search1',total:2,result:['lower1','higher1']}:{result:[offer('lower1'),offer('higher1','180-300')]});
 const batch=(await run(plan)).batches[0];
 batch.items[0].name='低面板';
 batch.items.push({...batch.items[0],name:'无面板',id:'missing1',weapon:undefined});
 const belt={queryId:'belt1',items:[{id:'belt123',price:1,currency:'exalted',mods:['火焰抗性 +20%']}]};
 const out=await live(card,{...config,id:initial.id,phase:'choose',batches:[batch,belt]},call);
 assert.equal(out.count,2);assert.equal(out.items[0].listing,'higher1');assert.equal(out.items[0].audit.current,300);
 assert.equal(out.items[0].fingerprint,batch.items[1].fingerprint)
});

// Anonymised values read from the CN site. Fixture IDs, JSON shape, character
// and model replies are simulated. The ten prices were 1E at observation time.
const cnRows=[
 ['104-215',1.36,259.76],['109-230',1.45,263.18,12],['111-225',1.25,251.88],
 ['117-196',1.49,280.12],['114-190',1.45,265.35],['142-230',1.25,279.38],
 ['139-288',1.25,280.63,14],['108-227',1.25,251.88],['120-222',1.30,266.5],['119-197',1.33,252.04]
];
function replaySword(i,row=cnRows[i]){
 const [range,aps,pdps,quality]=row,entry=offer('sample'+i,range);
 const item=entry.item;
 item.properties.splice(1,1);
 item.properties[1].values=[[String(aps),0]];
 if(quality)item.properties.push({name:'品质',type:6,values:[['+'+quality+'%',1]]});
 item.extended={pdps};item.explicitMods=[];
 if(range==='139-288')item.requirements=[{name:'等级',values:[['71']]},{name:'力量',values:[['87']]},{name:'敏捷',values:[['62']]}];
 return entry
}
function pages(rows,total=rows.length){
 const calls=[];
 const run=bridge((url,opts)=>{
  calls.push(url);
  if(opts.method)return {id:'samplequery',total,result:rows.map(r=>r.id)};
  const ids=url.split('/fetch/')[1].split('?')[0].split(',');
  return {result:rows.filter(r=>ids.includes(r.id))}
 });
 return {calls,run}
}
test('回放国服十条 1E 双手剑，当前面板仅一条达标，结合 1C 腰带在模拟角色上按原币种验算',async()=>{
 const rows=cnRows.map((v,i)=>replaySword(i,v)),{run,calls}=pages(rows,453);
 const batch=(await run(plan)).batches[0];
 assert.deepEqual(batch.panel,{checked:10,passed:1});assert.equal(calls.length,3);
 assert.equal(batch.inspected,10);assert.equal(batch.items.length,8);
 const card=mockCard(),cfg={...config,wallet:{exalted:10,chaos:3}};
 let count=0;
 const ai=async prompt=>{
  if(++count===1)return intent;
  assert.match(prompt,/"current":266.875/);assert.doesNotMatch(prompt,/216\.92|samplequery/);
  return {decision:'测试',choices:[{id:0},{id:1}]}
 };
 const initial=await live(card,cfg,ai);
 assert.deepEqual(initial.queries[0].query,query);
 const out=await live(card,{...cfg,phase:'choose',id:initial.id,batches:[batch,emptyQuote,emptyQuote,beltQuote]},ai);
 assert.deepEqual(out.paid,{exalted:1,chaos:1});
 assert.equal(out.items[0].listing,'sample6');assert.equal(out.items[0].audit.official,280.63);
 assert.equal(out.items[1].values.light,25);assert.equal(count,2)
});
const intent={why:'试算',searches:[{slot:'Weapon',key:'pdps',min:250},{slot:'Belt',key:'light',min:20}]};
const emptyQuote={queryId:'emptyquery',total:0,items:[]};
const beltQuote={queryId:'beltquery',total:1310,items:[{id:'samplebelt',base:'宽大腰带',price:1,currency:'chaos',req:'等级 43',mods:['+13 力量','闪电抗性 +25%']}]};
function mockCard(){
 const profile=require('../demo.js')();
 Object.assign(profile,{level:81,str:110,dex:90});
 profile.gear=profile.gear.filter(g=>g.slot!=='Weapon');
 profile.gear.push({slot:'Weapon',name:'样例剑',kind:'双手剑',req:'',mods:[],props:''});
 return {archive:{profile,hash:config.hash}}
}
test('首批全部在售但面板不达标，保留第二批合格样本，不扩大预算或超过两批',async()=>{
 const rows=Array.from({length:19},(_,i)=>replaySword(i,i===8||i===16?cnRows[6]:cnRows[0]));
 const {calls,run}=pages(rows);
 const b=(await run(plan)).batches[0];
 assert.equal(b.inspected,16);assert.deepEqual(b.panel,{checked:16,passed:1});
 assert.equal(calls.length,3);assert.ok(b.items.some(it=>it.id==='sample8'));assert.equal(b.items.length,8);
 const full=pages(Array.from({length:20},(_,i)=>replaySword(i,cnRows[6])));
 assert.equal((await full.run(plan)).batches[0].inspected,8);assert.equal(full.calls.length,2)
});
test('整批物理秒伤落差只提高官网过滤一次，保留当前下限和别的部位，拒绝官方也不合格的报价',async()=>{
 const {run}=pages(Array.from({length:16},(_,i)=>replaySword(i,cnRows[0])),85);
 const batch=(await run(plan)).batches[0];
 const card=mockCard(),belt={...beltQuote,items:[{...beltQuote.items[0],currency:'exalted'}]};
 let calls=0;
 const ai=async prompt=>{
  if(++calls===1)return intent;
  assert.match(prompt,/"current":266.875/);assert.doesNotMatch(prompt,/280\.63/);
  return {decision:'试算',choices:[{id:0},{id:1}]}
 };
 const initial=await live(card,config,ai);
 const {retry}=await live(card,{...config,phase:'choose',id:initial.id,batches:[batch,belt]},ai);
 assert.equal(retry.queries.length,1);
 const q=retry.queries[0],expected=structuredClone(query);
 expected.filters.equipment_filters.filters.pdps.min=300;
 assert.deepEqual(q.query,expected);assert.equal(q.panelMin,250);
 const b=(await pages([replaySword(0,cnRows[6]),replaySword(1,['139-288',1.25,320])]).run(q)).batches[0];
 assert.deepEqual(b.panel,{checked:2,passed:1});
 const out=await live(card,{...config,phase:'choose',id:retry.id,batches:[b]},ai);
 assert.equal(out.items[1].listing,'sample1');assert.equal(out.items[1].audit.min,250);
 assert.equal(calls,2)
});
test('面板残缺、已读完、禁用重查或物品被换币时不能推断需要按品质补查',async()=>{
 const {run}=pages(Array.from({length:16},(_,i)=>replaySword(i,cnRows[0])),150);
 const batch=(await run(plan)).batches[0],{panel}=require('../market-core.js');
 for(const edit of [x=>x.total=16,x=>x.items[0].weapon.listed={},x=>x.items[0].currency='divine',x=>x.items[0].weapon.lines.speed=[],x=>x.items[0].price=11,x=>x.items[0].id=x.items[1].id]){
  const b=structuredClone(batch);edit(b);assert.equal(panel.refine(b,query),null)
 }
 const card=mockCard(),cfg={...config,relax:false};
 const initial=await live(card,cfg,async()=>intent);
 const out=await live(card,{...cfg,id:initial.id,phase:'choose',batches:[batch,emptyQuote]},()=>assert.fail());
 assert.equal(out.retry,undefined);assert.deepEqual(out.items,[])
});

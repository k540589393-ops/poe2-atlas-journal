'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sample=require('../demo.js'),market=require('../market-core.js');
const {live,context,buildQueries}=require('../trade-live.cjs');
const cfg={phase:'plan',count:2,hash:'example',league:'瓦尔克拉斯征服者',settingsRevision:'mock',wallet:{chaos:3,divine:1},relax:true};
const pair={why:'两件互补',searches:[{slot:'Weapon2',key:'pdps',min:300},{slot:'Belt',key:'light',min:20}]};
function dual(){
 const p=sample();
 p.gear.push({slot:'Weapon2',kind:'双手剑',name:'练习剑',base:'练习剑',mods:[],props:'双手剑',req:'等级 59'});
 return p
}
test('主手搜索尊重武器组、装备类型、技能机制和锁定状态',()=>{
 const p=dual(),ctx=(s={})=>context(p,{...cfg,strategy:{weaponSet:'2',...s}});
 const q=buildQueries(ctx(),pair)[0].query;
 assert.equal(q.filters.type_filters.filters.category.option,'weapon.twosword');
 assert.deepEqual(q.filters.equipment_filters.filters,{pdps:{min:300}});
 assert.equal(q.filters.req_filters.filters.lvl.max,p.level);
 for(const opt of [{weaponSet:'1'},{weaponSet:'auto'},{locked:['Weapon2']}]){
  assert.equal(ctx(opt).facts.武器条件,null);assert.throws(()=>buildQueries(ctx(opt),pair))
 }
 const g=p.gear.at(-1);
 g.kind='法杖';assert.throws(()=>buildQueries(ctx(),pair),/类别|不符/);
 assert.equal(market.tradeQuery({slot:'Weapon2',kind:g.kind,values:{spell:35},price:1,lvl:70}).stats[0].filters[0].id,'explicit.stat_2974417149');
 g.kind='陌生类别';assert.equal(ctx().facts.武器条件,null);
 g.kind='短杖';g.props='精魂 100';assert.equal(ctx().facts.武器条件,null);
 g.props='';g.mods=['所有法术技能等级 +3'];assert.equal(ctx().facts.武器条件,null);
 assert.throws(()=>market.tradeQuery({slot:'Boots',values:{dps:20}}));
});
test('模型收到脱敏攻略、问答与实测值，丢弃已失效 DPS',()=>{
 const input={...cfg,guide:{title:'示例',text:'保留右戒 api_key=privatevalue'},dialog:[{question:'目标',answer:'首领'}],dps:{skillIndex:0,current:800,currentUnits:1,currentUptime:80},points:{int:1}};
 const facts=context(dual(),input).facts;
 assert.equal(facts.DPS试算.current,800);assert.equal(facts.天赋试算.int.假设节点变化,1);
 assert.match(facts.导入攻略.text,/保留右戒/);assert.doesNotMatch(JSON.stringify(facts),/privatevalue/);
 assert.equal(facts.已答记录[0].answer,'首领');
 input.dps.stale=true;assert.equal(context(dual(),input).facts.DPS试算,null)
});
const empty=(plan,total=0)=>plan.queries.map((q,i)=>({queryId:'q'+i,total,items:[]}));
test('缺货只放宽空部位一次，保留另一部位的挂单、原币、等级和限价，同一票据不可重放',async()=>{
 const card={archive:{profile:dual(),hash:cfg.hash}};
 let calls=0;
 const invoke=async s=>{
  if(++calls===1)return pair;
  assert.match(s,/练习腰带/);assert.match(s,/练习剑/);
  return {decision:'组装',choices:[{id:0},{id:1}]}
 };
 const input={...cfg,strategy:{weaponSet:'2'}};
 const a=await live(card,input,invoke),batches=empty(a);
 batches[2]={queryId:'beltstock',total:1,items:[{id:'belt123',name:'练习腰带',price:2,currency:'chaos',mods:['闪电抗性 +20%']}]};
 const selection={...cfg,phase:'choose',id:a.id,batches};
 const {retry}=await live(card,selection,invoke);
 await assert.rejects(live(card,selection,invoke),/过期/);
 assert.equal(retry.queries.length,2);
 for(const [i,q] of retry.queries.entries()){
  const original=a.queries[i];assert.equal(q.slot,'Weapon2');assert.equal(q.min,210);
  const expected=structuredClone(original.query);
  expected.filters.equipment_filters.filters.pdps.min=210;
  assert.deepEqual(q.query,expected)
 }
 const rows=empty(retry);
 rows[1]={queryId:'weaponstock',total:1,items:[{id:'sword123',name:'练习剑',price:1,currency:'divine',props:'双手剑 · 物理伤害 200 - 245 · 每秒攻击次数 1.20',weapon:{lines:{physical:['200 - 245'],speed:['1.20']}},mods:[]}]};
 const result=await live(card,{...selection,id:retry.id,batches:rows},invoke);
 assert.deepEqual(result.paid,{chaos:2,divine:1});assert.equal(calls,2);
 assert.deepEqual(result.items.map(x=>x.queryId),['beltstock','weaponstock'])
});
test('禁用或无法确认空结果时不重查，多次缺货最多一次放宽且不调用模型选购',async()=>{
 const card={archive:{profile:dual(),hash:cfg.hash}};
 for(const [relax,total,again] of [[false,0,false],[true,1,false],[true,0,true]]){
  const a=await live(card,{...cfg,relax,strategy:{weaponSet:'2'}},async()=>pair);
  const choose=state=>live(card,{...cfg,phase:'choose',id:state.id,batches:empty(state,total)},()=>assert.fail());
  const b=await choose(a);
  assert.equal(!!b.retry,again);assert.deepEqual((again?await choose(b.retry):b).items,[])
 }
});
test('扩展按原挂单及查询编号核对价格，屏蔽变价、缺货、换币和卖家数据',async()=>{
 let handle,n=0;
 const sandbox={chrome:{runtime:{id:'id',onMessage:{addListener:fn=>{handle=fn}}}},AbortSignal,setTimeout:fn=>fn(),fetch:async(url,opts)=>{
  assert.equal(opts.method,undefined);
  assert.match(url,/fetch\/item123\?query=abc$/);
  const i=n++;return {ok:true,status:200,json:async()=>({result:[i===3?null:{id:'item123',item:{},listing:{account:{name:'PRIVATE'},price:{currency:i===2?'divine':'chaos',amount:i===1?3:1}}}]})}
 }};
 vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/weapon-panel.js'),'utf8'),sandbox);
 vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/official.js'),'utf8'),sandbox);
 const check=listing=>new Promise(resolve=>handle({type:'atlas-search-only',league:cfg.league,queries:[{recheck:true,listing,queryId:'abc',price:1,currency:'chaos'}]},{id:'id'},resolve));
 for(const expected of [true,false,false,false]){
  const x=await check('item123');assert.equal(x.batches[0].available,expected);assert.doesNotMatch(JSON.stringify(x),/PRIVATE/);
  await new Promise(resolve=>setImmediate(resolve))
 }
 assert.match((await check('../wrong')).error,/参数/);assert.equal(n,4)
});

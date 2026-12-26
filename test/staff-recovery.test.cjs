'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {report}=require('../squire.cjs');
const marketCore=require('../market-core.js');
const script=fs.readFileSync(require.resolve('../staff-ui.js'),'utf8')+'\nstaffUI';
const copy=x=>JSON.parse(JSON.stringify(x));
const listing=(id='listed01',changes={})=>({id,currency:'divine',price:4,fingerprint:'a'.repeat(64),
 name:'样品 织术者',base:'月光节杖',req:'等级 72 · 敏捷 115 · 智慧 46',
 mods:['物理伤害提高 177%','攻击速度提高 25%','所有攻击技能等级 +3'],
 weapon:{rarity:2,ilvl:82,sockets:2,counts:[0,0,0,0,3,0,0,0],elementTypes:['lightning'],
  lines:{physical:['297-506'],elemental:['10-262'],crit:['10.00%'],speed:['1.75']},
  listed:{dps:940.63,pdps:702.63,edps:238}},...changes});
const batch=(queryId,...items)=>[{queryId,total:items.length,inspected:items.length,items}];
const check=(reason=null,changes={})=>({listing,queryId})=>[{listing,queryId,reason,checked:true,available:reason===null,...changes}];
// Minimal form and a read-only extension stub. Use the production report,
// offer parser, budget, query and stock checks. No saved or remote data.
function node(){
 return {children:[],append(x){this.children.push(x)},replaceChildren(...xs){this.children=xs;this.value=''},
  set textContent(x){this.value=x;this.children=[]},get textContent(){return this.value||''}}
}
function page(...responses){
 const profile={...require('../demo.js')(),role:'Knight',league:'瓦尔克拉斯征服者',level:80,
  skills:[{name:'召唤侍从',level:'18',count:1,req:'',supports:['旋风击']}],talents:{allocated:[]},jewels:[]};
 const elements={},el=new Proxy({}, {get:(a,k)=>a[k]??={value:''}});
 const $=id=>elements[id]??=node(),sources=$('#staffSources'),box=$('#staffMarket');
 for(const [k,v] of Object.entries({staffCoin:'divine',staffCap_divine:12,divine:7,staff_str:30,staff_dex:120,staff_int:65}))
  el[k].value=String(v);
 const events=[],calls=[],requests=[],saved={strategy:{weaponSet:'1'},price:10};
 const form={isConnected:true,elements:el,dispatchEvent:e=>events.push(e.type)};
 let time=100000;
 const ui=vm.runInNewContext(script,{$,crypto:require('node:crypto').webcrypto,marketCore,saved,Event,
  coinNames:{chaos:'C',divine:'D',exalted:'E'},cleanText:String,league:()=>profile.league,hash:'snapshot',
  identity:'synthetic',linkHeaders:{},Date:{now:()=>time},
  document:{createElement:node,createTextNode:String,documentElement:{dataset:{atlasCn:'1'}}},
  async officialQuery(p){
   calls.push(copy(p));
   const answer=responses.shift();
   if(answer instanceof Error)throw answer;
   if(!answer)throw Error('unexpected market call');
   return typeof answer==='function'?answer(p.queries[0]):answer
  },
  async fetch(_url,{body}){
   const input=JSON.parse(body);requests.push(input);
   let value;
   try{value=report(profile,input)}catch(e){value={error:e.publicMessage||e.message}}
   return {ok:true,json:async()=>value}
  }});
 const config=()=>({staff:ui.config(el,k=>el[k].value===''?undefined:Number(el[k].value))});
 const controls=ui.init(form,config,()=>profile.level);
 function buttons(id=1){
  const msg=node(),take={dataset:{take:id},disabled:true},verify={dataset:{check:id}};
  const zone={querySelector:k=>k==='span'?msg:take};
  const click=button=>box.onclick({target:{closest:()=>Object.assign(button,{closest:()=>zone})}});
  return {msg,take,verify,recheck:()=>click(verify),add:()=>click(take)}
 }
 return {calls,requests,el,events,saved,box,sources,buttons,config,profile,controls,
  advance:ms=>{time+=ms},run:()=>$('#staffRun').onclick(),find:()=>$('#staffFind').onclick(),
  recheck:()=>sources.children[0].children[0].onclick()}
}

test('节杖复核下架、变价或物品变化，原查询只补一次，排除旧编号并重新复核替代品',async()=>{
 for(const reason of ['gone','price','item']){
  const p=page(batch('first',listing()),check(reason),
   batch('next',listing('listed01',{price:2,fingerprint:'b'.repeat(64)}),listing('listed02',{price:5}),
    listing('listed03',{currency:'chaos'}),listing('listed04',{price:8}),
    listing('listed05',{req:'等级 72 · 敏捷 121 · 智慧 46'})),check(),check('gone'));
  await p.find();
  const old=p.buttons();
  await old.recheck();
  assert.equal(p.calls.length,3,old.msg.textContent);
  assert.equal(old.verify.disabled,true);
  assert.deepEqual(p.calls[0].queries,p.calls[2].queries);
  const q=p.calls[2].queries[0];
  assert.equal(q.price,7);assert.equal(q.currency,'divine');
  assert.equal(q.query.filters.req_filters.filters.dex.max,120);
  assert.equal(q.query.filters.equipment_filters.filters.pdps.min,690);
  assert.equal(p.calls[2].league,p.calls[0].league);
  assert.match(p.box.children[1].textContent,/已按原条件补查一次.*可复核 1/);
  assert.equal(p.el.staffItem0.value,'');
  const fresh=p.buttons();
  await fresh.add();
  assert.equal(p.el.staffItem0.value,'');
  await fresh.recheck();
  assert.equal(p.calls[3].queries[0].listing,'listed02');
  assert.equal(p.calls[3].queries[0].queryId,'next');
  assert.equal(fresh.take.disabled,false);
  await fresh.recheck();
  assert.equal(p.calls.length,5);
  assert.equal(fresh.take.disabled,true);
  assert.match(fresh.msg.textContent,/本轮已补查过/);
  assert.equal(p.events.length,0);
 }
});

test('手动加入后从本页复核原挂单。失效保留原文并清空报价，替代报价必须由玩家加入',async()=>{
 const p=page(batch('first',listing()),check(),check('price'),
  batch('new',listing('listed02',{price:6,fingerprint:'c'.repeat(64)})),check());
 await p.find();
 const first=p.buttons();
 await first.recheck();await first.add();
 const text=p.el.staffItem0.value;
 assert.match(text,/月光节杖/);
 assert.equal(Number(p.el.staffPrice0.value),4);
 assert.doesNotMatch(JSON.stringify(p.config()),/listed01|first|fingerprint|queryId|listing/);
 await p.run();
 await p.recheck();
 assert.deepEqual(p.calls[2].queries,p.calls[1].queries);
 assert.equal(p.el.staffItem0.value,text);
 assert.equal(p.el.staffPrice0.value,'');
 assert.deepEqual(copy(p.config().staff.candidates),[{text}]);
 assert.match(p.sources.children[0].textContent,/已失效/);
 assert.deepEqual(p.events,['staffCandidateChanged','staffCandidateChanged']);
 const next=p.buttons();
 await next.recheck();await next.add();
 assert.equal(Number(p.el.staffPrice0.value),6);
 assert.equal(p.el.staffItem1.value,'');
 assert.equal(p.calls[4].queries[0].listing,'listed02');
 assert.equal(p.calls[4].queries[0].fingerprint,'c'.repeat(64));
 assert.equal(p.events.length,3)
});

test('主搜零结果转放宽，补查沿用该条件。补查零匹配不再次放宽或重复查询',async()=>{
 for(const fallback of [true,false]){
  const p=page(...(fallback?[batch('empty')]:[]),batch('first',listing()),check('gone'),batch('none'));
  await p.find();
  await p.buttons().recheck();
  assert.equal(p.calls.length,fallback?4:3);
  const q=p.calls.at(-1).queries[0];
  assert.deepEqual(q,p.calls.at(-3).queries[0]);
  assert.equal(q.query.filters.equipment_filters.filters.pdps.min,fallback?600:690);
  assert.match(p.box.children[1].textContent,/匹配 0/);
  assert.equal(p.box.onclick,null)
 }
});

test('未确认失效或连接错误时禁用加入，不消耗唯一补查机会',async()=>{
 for(const reply of [check('gone',{listing:'another'}),check('price',{queryId:'other'}),
  check('item',{checked:false}),check('other'),check('gone',{available:true}),check(null,{available:false}),
  check('price',{checked:1}),[],new Error('市集限流'),new Error('需要登录')]){
  const p=page(batch('first',listing()),check(),reply,check('gone'),batch('second'));
  await p.find();
  const x=p.buttons();
  await x.recheck();assert.equal(x.take.disabled,false);
  await x.recheck();
  assert.equal(p.calls.length,3);assert.equal(x.take.disabled,true);
  assert.match(x.msg.textContent,/未确认|限流|登录/);
  await x.recheck();
  assert.equal(p.calls.length,5)
 }
});

test('下架后补查限流，旧报价即刻失效，手填候选不发送给查价接口',async()=>{
 const p=page(batch('first',listing()),check(),check('gone'),new Error('市集限流'));
 p.el.staffItem1.value='手填候选';
 p.el.staffPrice1.value='1';
 p.el.staffCoin1.value='divine';
 await p.find();
 const x=p.buttons();
 await x.recheck();await x.add();
 await p.recheck();
 assert.equal(p.calls.length,4);
 assert.match(p.box.textContent,/挂单已失效.*补查未完成.*限流/);
 assert.equal(p.el.staffPrice0.value,'');
 assert.equal(p.el.staffItem1.value,'手填候选');
 assert.equal(p.el.staffPrice1.value,'1');
 assert.ok(p.requests.every(a=>a.squire.staff.candidates.length===0));
});

test('过期、手动改价、锁定、属性或区服变动均不能沿用旧复核',async()=>{
 const p=page(batch('first',listing()),check(),check());
 await p.find();
 const x=p.buttons();await x.recheck();p.advance(60001);await x.add();
 assert.equal(p.el.staffItem0.value,'');
 await x.recheck();await x.add();
 p.el.staffPrice0.value='5';p.controls.reset();
 assert.equal(p.sources.children.length,0);
 assert.equal(p.config().staff.candidates[0].price,5);
 for(const change of [p=>p.saved.strategy.locked=['SquireWeapon'],p=>p.profile.league='永久',p=>p.el.staff_str.value='20',
  p=>p.el.staffCoin.value='exalted',p=>p.el.divine.value='6']){
  const f=page(batch('first',listing()),q=>{change(f);return check('gone')(q)});
  await f.find();await f.buttons().recheck();
  assert.equal(f.calls.length,2);assert.equal(f.requests.length,2)
 }
 const locked=page();
 locked.saved.strategy.locked=['SquireWeapon'];
 await locked.find();
 assert.equal(locked.calls.length,0)
});

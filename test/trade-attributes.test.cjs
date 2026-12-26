'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),t=require('../trade-live.cjs');
const input={count:2,wallet:{chaos:3},league:'瓦尔克拉斯征服者',hash:'sample'};
const search={searches:['Ring2','Gloves'].map(slot=>({slot,key:'life',min:30}))};
const slot=(p,key)=>p.gear.find(g=>g.slot===key);
function profile(){
 const p=demo();
 p.int=110;
 slot(p,'Belt').mods=['所有属性提高 10%'];
 slot(p,'Ring2').mods=['+20 智慧'];
 p.skills[0].req='智慧 90';
 return p
}
function batches(qs,options={}){
 return qs.map((q,i)=>({queryId:'test'+i,total:1,items:[{id:(options.prefix||'sample')+i,price:1,currency:q.currency,
  mods:['+40 生命上限',...(i?options.gloves:options.ring)||[]],req:i?options.req:''}]}))
}
function swap(p,options={}){
 const ctx=t.context(p,{...input,points:options.points,strategy:{weaponSet:options.set||'auto'}});
 const qs=t.buildQueries(ctx,search);
 const pool=t.candidates(ctx,qs,batches(qs,options));
 return t.verify(ctx,qs,pool,{decision:'比较已确认属性',choices:[{id:0},{id:1}]})
}
test('受保护腰带上的属性提高仍作用于净损失，保留技能和保留装备在 1 点临界值被拦截',()=>{
 const p=profile();
 assert.ok(!t.context(p,input).allowed.some(g=>g.slot==='Belt'));
 assert.throws(()=>swap(p),/保留技能.*需要 90 智慧.*可用 88.*还缺 2 智慧/);
 assert.throws(()=>swap(p,{gloves:['+1 智慧']}),/还缺 1 智慧/);
 p.skills[0].req='';
 slot(p,'Boots').req='等级 50 · 智慧 89';
 assert.throws(()=>swap(p),/保留装备.*可用 88.*还缺 1 智慧/);
 slot(p,'Boots').req='智慧 88';
 assert.equal(swap(p).after.int,88)
});
test('不能先换戒导致中途掉技能，候选自身属性不得供养自己，最终只对净变化取整一次',()=>{
 const p=profile();
 const result=swap(p,{gloves:['+2 智慧'],req:'智慧 88'});
 assert.deepEqual(result.sequence.map(x=>[x.slot,x.int]),[['Gloves',112],['Ring2',90]]);
 assert.equal(result.after.int,90);
 assert.throws(()=>swap(p,{gloves:['+20 智慧'],req:'智慧 89'}),/候选装备.*可用 88.*还缺 1 智慧/);
 const unchanged=swap(p,{gloves:['+7 智慧'],ring:['+13 智慧']});
 assert.equal(unchanged.after.int,p.int);
 assert.equal(unchanged.sequence.at(-1).int,p.int)
});
test('按属性分别计算减幅，新增属性与回退点数合算。临时效果和咒符不折入',()=>{
 const p=profile();
 slot(p,'Belt').mods=['智慧降低 10% (implicit)','力量提高 10%','附近友军的智慧提高 100%'];
 p.gear.push({slot:'Flask',mods:['智慧提高 100%']});
 const r=swap(p,{ring:['+25 智慧','+20 力量','+20 敏捷'],points:{int:1}});
 assert.equal(r.after.int,119); // +5 gear, +5 passives. Floor once.
 assert.equal(r.after.str,p.str+22);
 assert.equal(r.after.dex,p.dex+20);
 assert.equal(r.sequence.at(-1).int,r.after.int);
 assert.equal(swap(p,{ring:['+10 智慧'],points:{int:-2}}).after.int,92)
});
test('非骑士使用已证实的博闻广记，自动组取两组保守值且不叠加另一组装备与天赋',()=>{
 const p=profile();
 slot(p,'Belt').mods=[];
 p.skills[0].req='';
 p.talents={allocated:[57047],set2:[57047]};
 p.gear.push({slot:'Weapon2',kind:'法杖',mods:['+3% 智慧'],req:''});
 for(const [set,expected] of [['1',90],['2',88],['auto',88]]){
  assert.equal(swap(p,{set}).after.int,expected)
 }
 assert.equal(swap(p,{ring:['+40 智慧']}).after.int,130);
 p.talents.stale=true;
 assert.equal(swap(p,{set:'2'}).after.int,89);
 p.talents={allocated:[57047]};
 assert.equal(swap(p,{set:'1'}).after.int,88)
});
test('卡兰德复制另一戒固定增幅，不能把倍率重复加到角色原面板',()=>{
 const p=profile();
 slot(p,'Belt').mods=['+20 智慧'];
 slot(p,'Ring').mods=['所有属性提高 5%'];
 Object.assign(slot(p,'Ring2'),{name:'卡兰德之触',mods:['映射另一枚戒指']});
 const ctx=t.context(p,input);
 const qs=t.buildQueries(ctx,{searches:[{slot:'Belt',key:'life',min:40},search.searches[1]]});
 assert.equal(ctx.stats.int,p.int);
 assert.throws(()=>t.verify(ctx,qs,t.candidates(ctx,qs,batches(qs)),{decision:'试算',choices:[{id:0},{id:1}]}),/还缺 2 智慧/)
});
test('骑士已有天赋增幅与保留装备按加法合算，正负抵消后不再套用原倍率',()=>{
 const p=profile();
 p.role='Knight';p.talents={allocated:[57047]};
 p.skills=[{name:'召唤侍从',level:'18',supports:['旋风击','风雷钟'],req:'',
  linked:['旋风击','风雷钟'].map(name=>({name,support:false,req:'',level:17}))}];
 slot(p,'Gloves').mods=[];
 function run(){
  const ctx=t.context(p,{...input,squire:{map:[80,80,80]}});
  assert.ok(ctx.c);
  const qs=t.buildQueries(ctx,search),pool=t.candidates(ctx,qs,batches(qs));
  const d=t.verify(ctx,qs,pool,{decision:'复核倍率',choices:[{id:0},{id:1}]});
  assert.equal(d.after.int,d.sequence.at(-1).int);
  assert.equal(ctx.facts.旋风击侍从.固定属性净变化增幅百分比.int,ctx.facts.净属性变化.各组固定增幅百分比['1'].int);
  return d.after.int
 }
 slot(p,'Belt').mods=['智慧提高 8%'];
 assert.equal(run(),87); // -20 × 1.15
 slot(p,'Belt').mods=['智慧降低 7%'];
 assert.equal(run(),90)
});
test('属性涂油来源不丢失，已从天赋树取到时不重复算，能力需求保守向下取整',()=>{
 const p=profile();
 p.talents={allocated:[]};
 slot(p,'Belt').mods=[];
 slot(p,'Amulet').mods=['配置 博闻广记'];
 const ctx=t.context(p,{...input,points:{int:-1}});
 assert.ok(!ctx.allowed.some(g=>g.slot==='Amulet'));
 assert.equal(ctx.stats.int,104);
 const points=ctx.facts.天赋试算.int;
 assert.equal(points.试算值,104);
 assert.throws(()=>swap(p),/还缺 2 智慧/);
 p.talents.allocated.push(57047);
 const withNode=t.context(p,input);
 assert.ok(withNode.allowed.some(g=>g.slot==='Amulet'));
 assert.equal(withNode.facts.净属性变化.各组固定增幅百分比['1'].int,7)
});
test('同一门槛用于联查和补查，首批不得用虚高的智慧交给 AI',async()=>{
 const p=profile(),card={archive:{profile:p,hash:input.hash}};
 const plan=await t.live(card,{...input,phase:'plan',relax:true},()=>search);
 const {retry}=await t.live(card,{...input,phase:'choose',id:plan.id,batches:batches(plan.queries)},()=>assert.fail('首批技能失效'));
 assert.deepEqual(retry.queries.map(q=>[q.key,q.min]),[['int',1],['int',1]]);
 const result=await t.live(card,{...input,phase:'choose',id:retry.id,
  batches:batches(retry.queries,{prefix:'later_',gloves:['+1 智慧'],ring:['+1 智慧']})},prompt=>{
   const f=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')));
   assert.equal(f.整套试算.samples[0].after.int,90);
   return {decision:'补齐两点智慧',choices:f.整套试算.samples[0].ids.map(id=>({id}))}
  });
 assert.equal(result.after.int,90);
 assert.equal(result.sequence[0].slot,'Gloves')
});

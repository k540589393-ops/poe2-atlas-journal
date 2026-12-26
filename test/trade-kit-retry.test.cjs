'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const demo=require('../demo.js');
const {live}=require('../trade-live.cjs');

// Only hand-written characters, quotes and model replies. No real market.
function knight(){
 const p=demo();
 p.role='Knight';p.talents={allocated:[]};
 p.skills=[{name:'召唤侍从',level:'18',req:'',supports:['旋风击','风雷钟'],
  linked:['旋风击','风雷钟'].map(name=>({name,req:'',level:17,support:false}))}];
 for(const g of p.gear)if(['Ring','Belt'].includes(g.slot))g.mods=[];
 Object.assign(p.gear.find(g=>g.slot==='Ring2'),{name:'卡兰德之触',mods:['映射另一枚戒指']});
 return p
}
const noAI=()=>assert.fail('整套通过前不能调用选案模型');
const select=prompt=>{
 assert.doesNotMatch(prompt,/privateListing|privateSearch|fingerprint|queryId/);
 const data=JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')));
 return {decision:'只选通过试穿的整套',choices:data.整套试算.samples[0].ids.map(id=>({id}))}
};
const offer=(price,mods=['+80 生命上限'])=>({price,mods});
function batches(plan,tag,items){
 return plan.queries.map((q,i)=>{
  const rows=items(q,i);
  return {queryId:'privateSearch'+tag+i,total:rows.length,items:rows.map((row,j)=>({
   id:'privateListing'+tag+i+'_'+j,currency:q.currency,fingerprint:'a'.repeat(64),...row
  }))}
 })
}
async function start({p=demo(),slots=['Ring','Belt'],...args}={}){
 const input={hash:'sample',settingsRevision:'v1',league:p.league,count:slots.length,relax:true,
  wallet:{chaos:5},strategy:{locked:['Boots']},...args};
 const card={archive:{profile:p,hash:input.hash}};
 const plan=await live(card,{...input,phase:'plan'},async()=>({searches:slots.map(slot=>({slot,key:'life',min:50}))}));
 const choose=(state,rows,call=noAI)=>live(card,{hash:input.hash,settingsRevision:'v1',phase:'choose',id:state.id,batches:rows,
  league:'永久',wallet:{divine:999},relax:true,queries:[{slot:'Boots'}]},call);
 return {plan,choose,card}
}

test('都有报价却整套超支，只补查超支币种一次，保留首轮与新报价并重新验证整套',async()=>{
 const {plan,choose}=await start({wallet:{exalted:6,chaos:5,divine:1}});
 const first=batches(plan,'a',q=>q.currency==='chaos'?[offer(3)]:[]);
 const {retry}=await choose(plan,first);
 assert.match(retry.reason,/预算/);assert.equal(retry.league,plan.league);
 assert.deepEqual(retry.queries.map(q=>[q.slot,q.currency,q.min,q.price]),[['Ring','chaos',35,3],['Belt','chaos',35,3]]);
 for(const q of retry.queries){
  const f=q.query.filters;
  assert.equal(f.req_filters.filters.lvl.max,demo().level);
  assert.deepEqual(f.trade_filters.filters.price,{option:'chaos',max:3})
 }
 await assert.rejects(choose(plan,first),/过期/);
 const result=await choose(retry,batches(retry,'b',q=>q.slot==='Belt'?[offer(2.001),offer(2)]:[]),select);
 assert.deepEqual(result.paid,{chaos:5});assert.equal(result.lab.passed,1);
 assert.deepEqual(result.items.map(x=>x.queryId),['privateSearcha1','privateSearchb1']);
 assert.ok(result.recovery);
 await assert.rejects(choose(retry,first),/过期/)
});

test('整套缺保留技能属性，按换下的旧件净缺口查找，单件不能直接抵自己的穿戴要求',async()=>{
 const p=demo();p.skills[0].req='智慧 103';
 const {plan,choose}=await start({p,slots:['Ring2','Belt']});
 const {retry}=await choose(plan,batches(plan,'c',()=>[offer(1)]));
 assert.match(retry.reason,/保留技能需求.*智慧/);
 assert.deepEqual(retry.queries.map(q=>[q.slot,q.key,q.min]),[['Ring2','int',13],['Belt','int',13]]);
 assert.equal(retry.queries[0].query.stats[0].filters[0].id,'pseudo.pseudo_total_intelligence');
 const result=await choose(retry,batches(retry,'d',()=>[offer(1,['+13 智慧'])]),select);
 assert.equal(result.after.int,103);
 const second=await start();
 const next=await second.choose(second.plan,batches(second.plan,'e',()=>[{...offer(1,['+30 力量']),req:'力量 70'}]));
 assert.match(next.retry.reason,/候选装备需求.*力量/);
 await assert.rejects(second.choose(next.retry,batches(next.retry,'f',()=>[{...offer(1,['+35 力量']),req:'力量 70'}])),/均未通过.*候选装备需求/)
});

test('骑士的复制戒按两份均摊缺口，保留召唤暴击和速度，补查后仍需满抗',async()=>{
 for(const ice of [7,6]){
  const {plan,choose}=await start({p:knight(),squire:{map:[78,54,77]}});
  const {retry}=await choose(plan,batches(plan,'g',()=>[offer(1)]));
  assert.match(retry.reason,/元素抗性.*总冰抗/);
  assert.deepEqual(retry.queries.map(q=>[q.slot,q.key,q.min]),[['Ring','ice',7],['Belt','ice',7]]);
  const ring=retry.queries[0].query;
  assert.deepEqual(ring.stats.slice(0,2),plan.queries[0].backup.query.stats.slice(0,2));
  assert.deepEqual(ring.stats.flatMap(s=>s.filters).filter(f=>f.id==='pseudo.pseudo_total_cold_resistance'),[{id:'pseudo.pseudo_total_cold_resistance',value:{min:7}}]);
  const fresh=batches(retry,'h',q=>[offer(1,['冰霜抗性 +'+ice+'%',...(q.slot==='Ring'?
   ['召唤生物的暴击率提高 25%','召唤生物的攻击和施法速度提高 8%']:['+80 生命上限'])])]);
  if(ice===7){
   const result=await choose(retry,fresh,select);
   assert.equal(result.after.ice,75);assert.equal(result.lab.passed,1)
  }else await assert.rejects(choose(retry,fresh),/均未通过.*元素抗性/)
 }
});

test('两轮三币大样本保持试算上限，超支和属性不足不能被新结果掩盖',async()=>{
 const p=demo();p.skills[0].req='智慧 103';
 const {plan,choose}=await start({p,slots:['Ring2','Belt'],wallet:{exalted:10,divine:10,chaos:10}});
 const {retry}=await choose(plan,batches(plan,'i',()=>Array.from({length:8},()=>offer(2))));
 const result=await choose(retry,batches(retry,'j',()=>Array.from({length:8},()=>offer(2,['+13 智慧']))),select);
 assert.equal(result.count,54);assert.equal(result.lab.total,27**2);assert.equal(result.lab.passed,24**2)
});

test('关闭补查、限流、失败或总数未确认都不会触发补查，成功样本不会额外放宽',async()=>{
 for(const [relax,problem,expected] of [[false,{},/均未通过/],[true,{status:429},/限流/],
  [true,{error:'unavailable'},/查询失败/],[true,{total:null},/均未通过/]]){
  const {plan,choose}=await start({relax});
  const first=batches(plan,'k',()=>[offer(3)]);
  Object.assign(first[0],problem);
  await assert.rejects(choose(plan,first),expected)
 }
 const {plan,choose}=await start();
 const result=await choose(plan,batches(plan,'l',()=>[offer(1)]),select);
 assert.equal(result.retry,undefined);assert.deepEqual(result.paid,{chaos:2})
});

test('混抗按原有保护值补查，损失抗性上限不能当成普通抗性解决',async()=>{
 const p=knight(),squire={map:[80,79,78]};
 p.res[3]=16;
 const ring=p.gear.find(g=>g.slot==='Ring');
 ring.mods=['混沌抗性 +6%'];
 const {plan,choose}=await start({p,squire});
 const {retry}=await choose(plan,batches(plan,'m',()=>[offer(1)]));
 assert.deepEqual(retry.queries.map(q=>[q.key,q.min]),[['chaos',4],['chaos',4]]);
 const result=await choose(retry,batches(retry,'n',()=>[offer(1,['混沌抗性 +4%'])]),select);
 assert.equal(result.after.chaos,16);
 ring.mods=['冰霜抗性上限 +1%'];
 const blocked=await start({p,squire});
 await assert.rejects(blocked.choose(blocked.plan,batches(blocked.plan,'o',()=>[offer(1)])),/均未通过.*抗性上限/)
});

test('超支补查沿用原武器面板门槛，补查后若库存变化只重查失效槽，不能重启自动放宽',async()=>{
 const p=demo();
 p.gear.push({slot:'Weapon2',kind:'双手剑',name:'练习剑',base:'练习剑',mods:[],props:'双手剑',req:'等级 59'});
 const card={archive:{profile:p,hash:'trial'}},config={league:p.league,count:2,strategy:{weaponSet:'2'},wallet:{chaos:5},hash:'trial',relax:true};
 const plan=await live(card,{...config,phase:'plan'},async()=>({searches:[{slot:'Weapon2',key:'pdps',min:300},{slot:'Belt',key:'life',min:50}]}));
 const choose=(state,rows,call=noAI)=>live(card,{...config,id:state.id,phase:'choose',batches:rows},call);
 const {retry}=await choose(plan,batches(plan,'p',q=>q.slot==='Weapon2'?[{price:4,props:'双手剑',weapon:{lines:{physical:['200-240'],speed:['1.50']}}}]:[offer(4)]));
 assert.deepEqual(retry.queries.map(x=>x.slot),['Belt']);
 const result=await choose(retry,batches(retry,'q',()=>[offer(1)]),select);
 assert.equal(result.items.find(it=>it.slot==='Weapon2').audit.min,300);
 const checks=result.items.map(({listing,queryId,slot})=>({listing,queryId,checked:true,available:slot==='Weapon2',reason:slot==='Weapon2'?null:'gone'}));
 const recover=await live(card,{...config,id:result.recovery,phase:'recover',batches:[checks]},noAI);
 assert.deepEqual(recover.queries,retry.queries);
 await assert.rejects(choose(recover,batches(recover,'r',()=>[offer(2)])),/均未通过.*混沌石预算/)
});

test('旧挂单被重新报价后不能沿用旧价，补查票据跟随原角色快照',async()=>{
 const {plan,choose}=await start();
 const rows=batches(plan,'s',()=>[offer(3)]);
 const {retry}=await choose(plan,rows);
 const second=batches(retry,'t',q=>q.slot==='Belt'?[offer(2)]:[{...offer(4),id:rows[0].items[0].id}]);
 const result=await choose(retry,second);
 assert.deepEqual(result.items,[]);assert.deepEqual(result.absent,['Ring']);
 const other=await start(),secondPlan=await other.choose(other.plan,rows);
 other.card.archive.hash='replaced';
 await assert.rejects(other.choose(secondPlan.retry,second),/角色已变化/)
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),{live}=require('../trade-live.cjs'),{confirmStock}=require('../market-core.js');
const input={hash:'example',settingsRevision:'test',count:2,league:'瓦尔克拉斯征服者',wallet:{chaos:3}};
function pair(a,b){return {decision:'选 '+a+' 和 '+b,risks:'模拟',choices:[{id:a,why:'首饰'},{id:b,why:'腰带'}]}}
async function setup(alternatives=[pair(1,3),pair(1,4)],primary=pair(0,3)){
 const p=demo(),card={archive:{profile:p,hash:input.hash}};
 p.skills[0].req='智慧 100';
 const plan=await live(card,{...input,phase:'plan'},async()=>({why:'分摊',searches:[{slot:'Ring2',key:'light',min:10},{slot:'Belt',key:'light',min:10}]}));
 const batches=plan.queries.map((q,i)=>({queryId:'query'+i,items:[0,1,2].map(j=>({id:'itemid'+i+j,name:'示例',price:j===2&&i===1?3:1,currency:'chaos',mods:['闪电抗性 +20%',i===0&&j!==2?'+25 智慧':'+1 力量']}))}));
 return live(card,{...input,phase:'choose',id:plan.id,batches},async(prompt,schema)=>{
  assert.ok(schema.required.includes('alternatives'));
  return {...primary,alternatives}
 })
}
test('首选无法维持技能或超支时独立核验整套备选，明确不购买时尊重判断',async()=>{
 for(const invalid of [pair(2,3),pair(0,5),pair(4,4)]){
  const pick=await setup([pair(2,4),pair(1,4)],invalid);
  assert.deepEqual(pick.items.map(x=>x.id),[1,4]);assert.match(pick.decision,/首选未通过核验/);
  assert.equal(pick.alternatives.length,0);
  await assert.rejects(setup([pair(2,4)],invalid),/还缺|超出|重复/)
 }
 const skip=await setup([pair(1,4)],{decision:'暂不购买',choices:[]});
 assert.deepEqual(skip.items,[]);assert.deepEqual(skip.alternatives,[])
});
const rows=(q,lost=[])=>q.map(({listing,queryId})=>({listing,queryId,available:!lost.includes(listing)}));
test('按档位复核时同一报价只取一次，缺货去掉整套，重复标签不补造档位',async()=>{
 const result=await setup([{tier:'低预算',...pair(1,3)},{tier:'长期',...pair(1,4)}],{tier:'性价比',...pair(0,3)});
 const calls=[];
 const ok=await confirmStock(result,q=>{calls.push(...q.map(x=>x.listing));return rows(q)},true);
 assert.deepEqual(ok.confirmed.map(x=>x.tier),['性价比','低预算','长期']);
 assert.equal(calls.length,4);assert.equal(new Set(calls).size,4);
 const sale=await confirmStock(result,q=>rows(q,['itemid10']),true);
 assert.deepEqual(sale.confirmed.map(x=>x.tier),['长期']);assert.equal(sale.option.tier,'长期');
 const changed=await confirmStock(result,q=>rows(q,['itemid11']),true);
 assert.equal(changed.option,result);assert.equal(changed.confirmed.length,2);
 await assert.rejects(confirmStock(result,(q,i)=>{if(i)throw Error('限流');return rows(q)},true),/限流/);
 const dup=await setup([{tier:'长期',...pair(1,3)},{tier:'未知',...pair(1,4)}],{tier:'长期',...pair(0,3)});
 assert.deepEqual(dup.alternatives.map(x=>x.tier),['备选','备选'])
});
test('每套独立验算预算、挂单和保留技能门槛，拒绝伪造、超支、无效与重复替代',async()=>{
 for(const alt of [[pair(2,3),pair(2,4)],[pair(0,5),pair(0,89)],[pair(3,0),pair(1,1)],[null,{choices:[null]}]]){
  const result=await setup(alt);assert.equal(result.alternatives.length,0);
 }
 const valid=await setup();assert.deepEqual(valid.alternatives.map(x=>x.paid),[{chaos:2},{chaos:2}])
});
test('下架后跳过含同挂单的整套，按模型顺序复核可用备选，首选正常时不额外查询',async()=>{
 const result=await setup(),attempts=[];
 const sale=await confirmStock(result,(q,i)=>{attempts.push(i);return rows(q,['itemid10'])});
 assert.deepEqual(attempts,[0,2]);assert.deepEqual(sale.changed,['Belt']);assert.equal(sale.option.decision,'选 1 和 4');
 assert.equal((await confirmStock(result,(q,i)=>{assert.equal(i,0);return rows(q)})).option.decision,'选 0 和 3');
 assert.equal((await confirmStock(result,q=>rows(q,['itemid00','itemid01']))).option,null);
});
test('没有库存证据、限流和登录错误不能触发替换',async()=>{
 const result=await setup();
 for(const check of [()=>[],q=>q.map(()=>({})),()=>{throw Error('限流')},()=>{throw Error('登录')}])
  await assert.rejects(confirmStock(result,(q,i)=>{assert.equal(i,0);return check(q)}),/限流|登录|复核|库存/);
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const gear=require('../pob-gear.cjs'),t=require('../pob-tiers.cjs'),p=require('../pob.cjs'),w=require('../wegame-pob.cjs');
const live=require('../trade-live.cjs');
function setup(){
 const card={archive:{hash:'test',profile:{life:1000,mana:300,es:0}}};
 function basket(tier,n,paid){
  return {tier,paid,items:[{slot:'Ring',fingerprint:'b'.repeat(64),base:'珠玉戒指',name:'测试 样例',
   mods:['施法速度提高 8%','+31 智慧','法术伤害提高 '+n+'%'],
   material:{counts:[0,0,1,0,2,0,0,0],ilvl:75,rarity:2,quality:0,corrupted:false}}]}
 }
 const first=basket('性价比',20,{chaos:3}),alt=[basket('低预算',10,{chaos:1}),basket('长期',28,{divine:1,exalted:2})];
 gear.remember(card,Object.assign(first,{alternatives:alt}),'test');
 return {card,keys:[first,...alt].map(x=>x.gearKey)}
}
test('低预算标记不可比另一套逐币种更贵，不推测通货汇率',()=>{
 const profile=require('../demo.js')(),ctx=live.context(profile,{count:2,wallet:{chaos:10,divine:1}});
 const queries=live.buildQueries(ctx,{searches:['Ring','Belt'].map(slot=>({slot,key:'ice',min:15}))});
 const pool=live.candidates(ctx,queries,queries.map((q,i)=>({queryId:'q'+i,items:[{id:'listing'+i,currency:q.currency,price:1,mods:['冰霜抗性 +20%','+30 全属性']}]})));
 const low={tier:'低预算',choices:[{id:0},{id:2}],decision:'模拟'};
 const reply={decision:'模拟',tier:'长期',choices:[{id:1},{id:2}],alternatives:[low]};
 assert.equal(live.checkedOptions(ctx,queries,pool,reply).alternatives[0].tier,'低预算');
 pool.push({...pool[0],id:4,listing:'expensive',price:2});low.choices[0].id=4;reply.choices[0].id=0;
 assert.equal(live.checkedOptions(ctx,queries,pool,reply).alternatives[0].tier,'备选')
});
const run=async(args,_dir,_profile,_groups,ticket)=>{
 const scene=dps=>({pools:{Life:1000,TotalEHP:5000},group:1,skillId:'test',dps,sheet:{Int:130},requirements:{Int:130},freeSpirit:0});
 const state=n=>({map:scene(n),boss:scene(n)});
 return {before:state(100),after:state(ticket?180:150),steps:[],delta:{boss:{dpsPct:ticket?80:50},map:{dpsPct:ticket?80:50}}}
};
test('顾问引用只在所有挂单票据仍属于本轮且未过期时有效',ctx=>{
 let now=Date.now();ctx.mock.method(Date,'now',()=>now);
 const {card,keys}=setup();
 card.lastPob={data:{quote:true},key:'ref',hash:'test',tickets:keys};
 assert.ok(w.checkedEvidence(card,'ref').quote);
 now+=900001;assert.throws(()=>w.checkedEvidence(card,'ref'),/过期/);
 now-=900001;gear.remember(card,{items:[]},'test');
 assert.throws(()=>w.checkedEvidence(card,'ref'),/过期/)
});
test('同一天赋升级的现装对照与相对原构筑的提升分开，单档失败不丢弃其他对照',async()=>{
 const {card,keys}=setup();
 const a=await t.compare(card,keys,{},()=>true,async(...args)=>{
  if(args[4]?.tier==='性价比')throw Object.assign(Error('private'),{publicMessage:'转换失败'});
  return run(...args)
 });
 assert.equal(a.tiers.selected,2);
 const [base,bad,low,end]=a.tiers.rows;
 assert.equal(base.index,0);assert.deepEqual(base.paid,{});
 assert.equal(bad.error,'转换失败');assert.ok(!bad.boss);
 assert.equal(low.boss.fromOriginal.dpsPct,80);assert.ok(Math.abs(low.boss.fromRetained.dpsPct-20)<.001);
 assert.deepEqual(end.paid,{divine:1,exalted:2});
 for(const token of [...keys,'private','测试 样例'])assert.ok(!JSON.stringify(a.tiers).includes(token))
});
test('错误票据、重复、过期、计算途中换档案或更改基准都不能产生跨构筑收益',async()=>{
 const {card,keys}=setup();
 for(const set of [null,[],[keys[0],keys[0]],['fake'],[...keys,'fourth']])await assert.rejects(t.compare(card,set,{},()=>true,run));
 const changed=await t.compare(card,keys,{},()=>true,async(...args)=>{
  const r=await run(...args);if(args[4])r.before.boss.weaponSet=2;return r
 });
 assert.equal(changed.tiers.selected,0);assert.match(changed.tiers.rows[2].error,/基准/);
 let valid=true;
 await assert.rejects(t.compare(card,keys,{},()=>valid,async(...args)=>{valid=false;return run(...args)}),/已变化/);
 await assert.rejects(t.compare(card,keys,{},()=>true,async(...args)=>{gear.remember(card,{items:[]},'test');return run(...args)}),/过期/)
});
const installed=process.platform==='win32'&&w.ready()&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 CLI 和 PoB2 用相同构筑、天赋和宝石对照三档，不向 AI 附带报价键或导出码',{skip:!installed,timeout:120000},async()=>{
 const {card,keys}=setup();
 const code=p.example.replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><Item id="1">\nRarity: RARE\nTest\nPearl Ring\nImplicits: 0\n+10 to Intelligence\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Ring 1" itemId="1"/></ItemSet></Items></PathOfBuilding2>');
 const result=await t.compare(card,keys,{code,upgrade:true,passives:{available:1,nodes:[{id:56651}]}},()=>true);
 const proof=w.evidence(result,card.archive.profile);
 assert.equal(proof.各档对照.rows.length,4);assert.equal(result.tiers.selected,1,result.tiers.rows[1].error);
 const [old,value,low,end]=result.tiers.rows;
 for(const row of result.tiers.rows){assert.ok(!row.error,row.error);assert.ok(row.gaps.length);assert.ok(row.boss.dps>0)}
 assert.ok(old.boss.dps<low.boss.dps&&low.boss.dps<value.boss.dps&&value.boss.dps<end.boss.dps);
 assert.ok(value.boss.fromRetained.dpsPct<value.boss.fromOriginal.dpsPct);
 for(const token of [...keys,'PathOfBuilding2'])assert.ok(!JSON.stringify(proof).includes(token))
});

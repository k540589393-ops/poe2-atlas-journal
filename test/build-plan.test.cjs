'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const kit=require('../build-kit.js'),planner=require('../build-plan.cjs'),ai=require('../ai.cjs');
const graph=require('../passive-core.js'),demo=require('../demo.js');
function player(){
 return {...demo(),role:'Knight',talents:{allocated:[59915],set1:[],set2:[],overrides:{}}}
}
function legacy(){
 return {summary:'优先复测现状',gear:'保留装备',skills:'先比辅助',passives:'检查路径',combat:'测试首领',road:'推进异界',season:'核对进度',question:'',pick:'none',
  steps:['检查属性','复测伤害','检查抗性'].map(title=>({title,reason:'确认过渡条件',verify:'核对面板',page:'skills'}))}
}
test('三种构筑模式共用装备和天赋证据，目标技能无需已经装备',()=>{
 const p=player();
 assert.ok(!p.skills.some(s=>s.name==='充能挥砍'));
 for(const [mode,label] of [['improve','优化现有 BD'],['idea','按想法配装'],['convert','用现装转型']]){
  const input={mode,target:'充能挥砍',budget:0,available:0,weaponSet:'1',goalNode:44605,locked:['Weapon','Weapon','不存在的部位']};
  const data=ai.payload(p,{strategy:input});
  assert.equal(data.构筑任务.模式,label);
  assert.equal(data.构筑任务.mode,mode);
  assert.equal(data.构筑任务.weaponSet,'1');
  assert.equal(data.构筑任务.budget,0);
  assert.deepEqual(data.构筑任务.locked,['Weapon']);
  assert.deepEqual(data.可搜索部位,[]);
  assert.deepEqual(data.备选,[]);
  assert.equal(data.目标技能.name,'充能挥砍');
  assert.equal(data.天赋证据.available,0);
  assert.equal(data.天赋证据.candidates[0].id,44605);
  assert.equal(data.天赋证据.candidates[0].selected,true);
  assert.equal(data.天赋证据.candidates[0].points,4)
 }
 const fallback=kit.strategy(p,{mode:'constructor',budget:-1,available:151,goalNode:65536,weaponSet:'2'});
 assert.equal(fallback.mode,'improve');
 assert.equal(fallback.weaponSet,'auto');
 for(const k of ['budget','available','goalNode'])assert.equal(fallback[k],null);
 const unknown=planner.context(p,{strategy:{mode:'idea',target:'寒霜爆与充能挥砍'}},{},s=>s);
 assert.equal(unknown.目标技能,null)
});
test('切换武器只统计对应专精，重复节点只算一次，未识别 ID 不贡献属性',()=>{
 const p=player();
 p.talents={allocated:[59915,59779,7741,7741,1],set1:[59915,7741],set2:[59779,7741],
  overrides:{1:{str:5},7741:{int:5},59915:{dex:5},59779:{str:5}}};
 assert.deepEqual(kit.allocated(p.talents).sort((a,b)=>a-b),[1,7741]);
 assert.deepEqual(kit.summary(p,'1').points,{str:0,dex:5,int:5});
 assert.deepEqual(kit.summary(p,'2').points,{str:5,dex:0,int:5});
 assert.deepEqual(kit.summary(p,'auto').unknown,[1]);
 assert.deepEqual(kit.summary(p,'auto').points,{str:0,dex:0,int:5});
 p.talents={allocated:[44605],names:{44605:'已选变体'}};
 const variant=kit.summary(p,'auto').notables[0];
 assert.equal(variant.name,'已选变体');
 assert.deepEqual(variant.stats,[])
});
test('连续目标复用前一段路径，按实际连线累计可用点数',()=>{
 const p=player(),strategy=kit.strategy(p,{available:5});
 const routes=kit.chain(p,strategy,[59915,44605,44605,44836].map(id=>({id,reason:'验证路径'})));
 assert.deepEqual(routes.map(r=>[r.id,r.points,r.total,r.left]),[[44605,4,4,1],[44836,2,6,-1]]);
 assert.equal(routes[1].from.id,44605);
 for(const r of routes){
  let last=r.from.id;
  for(const n of r.path){
   assert.ok(graph.neighbors(last,p.role).some(v=>v.id===n.id));
   last=n.id
  }
  assert.equal(last,r.id)
 }
 assert.deepEqual(p.talents.allocated,[59915]);
 assert.equal(kit.chain(p,kit.strategy(p),[{id:44605}])[0].left,null)
});
test('同步失败和缺失天赋均禁止推荐连线，旧数据保留过期标记',()=>{
 for(const talents of [null,{allocated:[59915],stale:true}]){
  const p={...player(),talents},sel=kit.strategy(p,{goalNode:44605});
  const facts=kit.treeFacts(p,sel,'攻击');
  assert.deepEqual(facts.candidates,[]);
  assert.equal(facts.stale,!!talents);
  assert.deepEqual(kit.chain(p,sel,[{id:44605}]),[])
 }
});
test('AI 方案只保留候选节点、可操作的装备和安全文本',()=>{
 const data=ai.payload(player(),{strategy:{mode:'convert',locked:['Ring'],goalNode:44605}});
 assert.ok(!data.可搜索部位.includes('Ring'));
 const item=(slot,action)=>({slot,action,reason:'核对词缀',requirement:'保留属性'});
 const plan={title:'攻击过渡',verdict:'准备后切换',decision:'先补足抗性',weakness:'<script>',rotation:'https://example.org',
  nodes:[{id:44605,reason:'下个目标'},{id:1,reason:'虚构节点'},{id:44605,reason:'重复'}],
  items:[item('Ring','更换'),item('Ring2','保留'),item('fake','更换')],private:'ignore'};
 const expected=planner.sanitize(plan,data);
 assert.deepEqual(expected.nodes,[{id:44605,reason:'下个目标'}]);
 assert.deepEqual(expected.items,[item('Ring2','保留')]);
 assert.equal(expected.weakness,'');
 assert.equal(expected.rotation,'');
 assert.equal(Object.hasOwn(expected,'private'),false);
 assert.deepEqual(ai.finalize({...legacy(),plan},data).plan,expected);
 assert.deepEqual(planner.sanitize({...plan,nodes:[{id:'44605',reason:'无效类型'}]},data).nodes,[]);
 assert.equal(planner.sanitize({...plan,verdict:'绝对最优'},data),null)
});
test('没有 plan 的旧报告可以继续读取，不能误造新方案',()=>{
 const raw=legacy(),normalized=ai.validate(raw);
 assert.equal(normalized.summary,raw.summary);
 assert.equal(normalized.plan,null);
 assert.deepEqual(ai.validate(normalized),normalized);
 assert.equal(ai.finalize(raw,ai.payload(player())).plan,null)
});

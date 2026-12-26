'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {replay}=require('../bell-replay.cjs');
const bell=require('../bell-data.cjs').bellData(21,20);
const damage={strike:10,impact:25,wave:18};
const run=(log,durationMs=2000)=>replay(bell,{durationMs,log,damage});
const original='100 击\n250 击\n400 击\n550 击\n650 钟 1 中\n700 敲 1 中';
const labelled='0 挥 #71\n100 击 #71\n250 击 #71\n400 击 #71\n550 击 #71\n650 钟 1 中\n700 挥 #76 空\n700 敲 1 中';

test('每次出手可以多段命中或明确空挥。只有击中计连击，敲钟仍由独立事件给出',()=>{
 const raw=run(original),r=run(labelled);
 assert.deepEqual(r.actions,{marked:2,unresolved:0,confirmedMisses:1,recordedHits:4,unassignedHits:0,hitsPerUse:2,hitsPerSecond:2});
 assert.equal(run(labelled,8000).actions.hitsPerSecond,.5);
 for(const [i,c] of r.cases.entries()){
  assert.deepEqual(c.totals,raw.cases[i].totals);
  assert.deepEqual(c.hit,{strike:4,impact:1,wave:1});
  assert.deepEqual(c.bySource,raw.cases[i].bySource);
  assert.equal(c.windowDps,83/2);
  assert.deepEqual(c.timeline.filter(x=>x.reason==='use').map(x=>[x.actionId,x.actionHits]),[[71,4],[76,0]]);
  assert.deepEqual(c.timeline.map(x=>x.combo),[0,1,2,3,4,0,0,0])
 }
});
test('旧日志和部分编号兼容，不把未标记的击中分配给附近的出手',()=>{
 const old=run(original);
 assert.equal(old.actions.marked,null);assert.equal(old.actions.confirmedMisses,null);
 assert.equal(old.actions.hitsPerUse,null);assert.equal(old.actions.hitsPerSecond,2);
 const mixed=run('0 挥 #1\n100 击 #1\n300 击');
 assert.equal(mixed.actions.unassignedHits,1);
 assert.equal(mixed.cases[0].timeline[0].actionHits,1);
 assert.equal(mixed.actions.hitsPerUse,null);
 assert.equal(mixed.actions.hitsPerSecond,1);
 assert.equal(mixed.cases[0].windowDps,10);
 assert.equal(run('0 换组').actions.hitsPerSecond,null);
 assert.equal(run('0 换组').cases[0].windowDps,null)
});
test('待核出手不自动变成空挥，空挥不会建立连击或推导伤害',()=>{
 const pending=run('0 挥 #1\n200 挥 #2');
 assert.equal(pending.actions.unresolved,2);assert.equal(pending.actions.confirmedMisses,null);
 assert.equal(pending.actions.hitsPerUse,null);assert.equal(pending.actions.hitsPerSecond,null);
 assert.equal(pending.cases[0].timeline[0].actionHits,null);
 const empty=run('0 挥 #1 空\n200 挥 #2 空');
 assert.equal(empty.actions.confirmedMisses,2);
 assert.equal(empty.actions.hitsPerUse,0);assert.equal(empty.actions.hitsPerSecond,0);
 for(const sample of [pending,empty])for(const c of sample.cases){
  assert.equal(c.windowDps,null);assert.equal(c.bySource,null);
  assert.equal(c.totals.strike,0);assert.equal(c.totals.touch,0);assert.equal(c.totals.wave,0);
  assert.ok(c.timeline.every(t=>t.combo===0))
 }
 const partial=run(labelled+'\n750 挥 #79');
 assert.equal(partial.cases[0].windowDps,null);
 assert.equal(partial.actions.hitsPerSecond,null);assert.equal(partial.actions.recordedHits,4);
 assert.equal(run('0 挥 #1\n100 击 #1\n150 挥 #2 空\n160 钟 1 中').cases[0].timeline.at(-1).reason,'combo')
});
test('拒绝编号冲突、无来源命中、跨武器组、非法编号和非事件文本',()=>{
 for(const log of ['0 挥 #1\n5 挥 #1 空','0 击 #1','0 挥 #1 空\n5 击 #1','0 挥 #1\n5 换组\n6 击 #1',
  '0 挥 #0','0 挥 #01','0 挥 #1000','0 挥 #1 中','0 击 #1 空','0 换组 #1','0 挥 #1\n1 击 1','0 挥 #1 <img>'])
  assert.throws(()=>run(log),error=>!!error.publicMessage)
});
test('合成示例和界面区分出手、命中与待核。AI 和 MCP 上下文只带汇总',async()=>{
 const ui=vm.runInNewContext(fs.readFileSync(require.resolve('../squire-combat-ui.js'),'utf8')+'\nsquireCombatUI',{cleanText:String});
 const example=replay(bell,{log:ui.example,durationMs:8000});
 assert.equal(example.actions.hitsPerUse,2);assert.equal(example.actions.confirmedMisses,1);
 assert.equal(example.cases[0].totals.invalid,0);assert.equal(example.cases[0].windowDps,null);
 const html=r=>ui.view({notes:[],replay:r});
 assert.match(html(example),/4 次有效命中/);assert.match(html(example),/平均每次出手命中/);
 assert.match(html(example),/每秒有效命中/);assert.match(html(example),/空挥/);
 assert.match(html(run('0 挥 #1')),/命中待核/);
 const profile=require('../demo.js')();
 profile.role='Knight';profile.level=96;
 const linked=['旋风击','风雷钟'].map(name=>({name,level:21,quality:20,support:false}));
 profile.skills=[{name:'召唤侍从',level:'20',supports:linked.map(g=>g.name),linked,count:2}];
 const squire={combat:{replay:{log:labelled,durationMs:2000,damage}}};
 const ai=require('../ai.cjs').payload(profile,{squire});
 const context=await require('../mcp.cjs').callTool('build_context',{profile,squire});
 for(const tree of [ai,context]){
  const summary=tree.旋风击侍从.侍从战斗.replay;
  assert.deepEqual(summary.actions,run(labelled).actions);
  assert.equal(summary.cases[0].windowDps,41.5);
  assert.doesNotMatch(JSON.stringify(tree),/timeline|actionId|actionHits|挥 #71|击 #71|敲 1 中/)
 }
});

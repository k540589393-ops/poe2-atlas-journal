'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {interval,replay}=require('../bell-replay.cjs');
const {bellData}=require('../bell-data.cjs');
const {report}=require('../squire.cjs');
const {callTool}=require('../mcp.cjs');
const bell=bellData(21,20);
const start='0 击\n150 击\n300 击\n450 击\n500 钟 1 中';
const damage={strike:10,impact:25,wave:18};
const run=(log,avg=damage,durationMs=8000)=>replay(bell,{durationMs,log,damage:avg});
const open=(id,t)=>[0,1,2,3].map(i=>(t+i)+' 击').join('\n')+'\n'+(t+4)+' 钟 '+id+' 中';
function profile(){
 const p=require('../demo.js')();
 const linked=['旋风击','风雷钟','沃拉娜的围城','狂噬 II','元素军械 II'].map((name,i)=>({
  name,level:i<2?21:null,quality:i<2?20:null,support:i>=2,req:i<2?'等级 90 · 敏捷 86 · 智慧 86':''
 }));
 p.role='Knight';p.life=3500;p.level=96;p.int=41;
 p.gear.find(g=>g.slot==='Helm').grants=['圣焰羁绊'];
 p.skills=[{name:'圣焰羁绊',grantedBy:'Helm',count:0,level:'18',supports:[]},
  {name:'召唤侍从',level:'20',supports:linked.map(x=>x.name),linked,count:linked.length}];
 return p
}
test('事件分开计数，最终均伤只用一次，含走位和冷却。首击在 300 毫秒边界可触发',()=>{
 const log=start+'\n540 敲 1 中\n839 敲 1 中\n840 敲 1 空\n1140 敲 1 中';
 const r=run(log);
 for(const row of r.cases){
  assert.equal(row.totals.touch,4);assert.equal(row.totals.wave,3);assert.equal(row.totals.cooldown,1);
  assert.deepEqual(row.hit,{strike:4,impact:1,wave:2});
  assert.deepEqual(row.bySource,{strike:5,impact:3.125,wave:4.5});
  assert.equal(row.windowDps,12.625)
 }
 assert.equal(run(log,damage,16000).cases[0].windowDps,6.3125);
 assert.equal(run(log,null).cases[0].windowDps,null);
 assert.equal(run(log.replace('540 敲 1 中','540 敲 1')).cases[0].windowDps,null)
});
test('冷却内消耗耐久分成独立方案，无操作者输入不假设实际敲击次数',()=>{
 const log=start+'\n'+Array.from({length:20},(_,i)=>(550+i*150)+' 敲 1 中').join('\n');
 const [all,ready]=run(log).cases;
 assert.deepEqual([all.totals.wave,all.totals.broken,ready.totals.wave,ready.totals.broken],[5,10,10,1]);
 assert.deepEqual(interval(bell,150).cases.map(x=>x.waves),[5,10]);
 assert.deepEqual(interval(bell,300).cases.map(x=>x.waves),[10,10]);
 assert.equal(interval(bell,600).cases[0].waves,9);
 assert.equal(interval(bell,6000).cases[0].waves,0);
 assert.equal(interval(bell,6000,0).cases[0].waves,1);
 for(const value of [0,5,-100,10.1,Infinity,'100'])assert.throws(()=>interval(bell,value),/间隔/)
});
test('连击断档、换组、放钟冷却、编号及最大并存。无效输入不折算总伤',()=>{
 for(const [log,reason] of [
  ['0 击\n1 击\n2 击\n6002 击\n6200 钟 1','combo'],
  ['0 击\n1 击\n2 击\n3 换组\n4 击\n5 钟 1','combo'],
  [start+'\n'+open(2,995),'dropCooldown'],
  [start+'\n'+open(1,1100),'duplicate'],
  [start+'\n'+open(2,1100)+'\n'+open(3,1700)+'\n'+open(4,2300),'limit'],
  ['0 敲 1 中','noBell']
 ]){
  const result=run(log).cases[0];
  assert.equal(result.timeline.at(-1).reason,reason);assert.equal(result.windowDps,null)
 }
 const two=run(start+'\n'+open(2,996)+'\n1100 敲 1 中\n1100 敲 2 中\n6499 敲 1 中\n6500 敲 1 中\n6500 敲 2 中');
 for(const r of two.cases){
  assert.equal(r.totals.drop,2);assert.equal(r.totals.wave,4);assert.equal(r.totals.expired,1);assert.equal(r.totals.invalid,0)
 }
});
test('拒绝负时间、回退、越界、记录污染、过多事件和不完整的均伤',()=>{
 for(const log of ['','-1 击','10 击\n0 击','8000 击','0 敲','0 钟 0','0 击 1','0 击\n\n1 击','0 钟 1 攻击指令',Array(361).fill('0 击').join('\n')]){
  assert.throws(()=>run(log))
 }
 for(const avg of [{},{...damage,wave:NaN},{...damage,strike:-1},{...damage,impact:1e10}])assert.throws(()=>run(start,avg),/最终命中/);
 assert.throws(()=>run(start,damage,60001),/窗口/)
});
test('辅助只按本组生效，元素占比、孤立和圣焰各自独立；侍从需求与玩家属性分离',()=>{
 const p=profile(),initial=structuredClone(p);
 const c=report(p,{squire:{environment:{recent:2},combat:{elementalPct:40,isolated:true,linkPct:80}}});
 assert.equal(c.combat.supports.selected,2.59875);
 assert.equal(c.combat.supports.minionTaken,.26);
 assert.deepEqual(c.combat.holyflame.added,[113,130]);assert.equal(c.combat.holyflame.mean,97.2);
 assert.equal(c.combat.whirling.hitsPerUse,null);assert.equal(c.combat.bell.hitLimit,10);
 assert.equal(c.companion.checks[1].covered,true);assert.equal(c.companion.known.int,170);
 const a=report(p).combat;
 assert.equal(a.supports.selected,null);assert.equal(a.supports.low,1.35);assert.equal(a.holyflame.mean,null);
 assert.equal(a.custom,null);assert.equal(a.replay,null);assert.equal(a.periods.length,5);
 assert.deepEqual(p,initial);
 p.gear.find(g=>g.slot==='Helm').grants=[];
 p.skills[1].supports=['旋风击','风雷钟'];p.skills[1].linked.length=2;
 p.skills[1].linked[1].quality=null;p.skills[1].linked[1].req='250 智慧';
 const changed=report(p);
 assert.equal(changed.combat.holyflame,null);assert.equal(changed.combat.supports.selected,1);
 assert.equal(changed.combat.bell.quality,null);assert.equal(changed.combat.bell.morePerHitPct,null);
 assert.equal(changed.companion.checks[1].covered,false);
 assert.deepEqual(changed.companion.checks[1].short,{int:55});
 assert.throws(()=>report(p,{squire:{combat:{linkPct:-3}}}),/比例/)
});
test('自动对照六组目标与近期技能条件，元素占比相同，未连接的辅助不生效',()=>{
 const p=profile();
 const cases=report(p).combat.supports.scenarios;
 assert.equal(cases.length,3);
 assert.deepEqual(cases[0].grouped,[1.35,1.6875]);
 assert.deepEqual(cases[2].isolated,[2.3625,2.953125]);
 const c=report(p,{squire:{combat:{elementalPct:40,isolated:true},environment:{recent:2}}}).combat;
 assert.deepEqual(c.supports.scenarios[2].isolated,[c.supports.selected,c.supports.selected]);
 assert.equal(c.supports.scenarios[2].grouped[0],2.079);
 p.skills[1].supports=['旋风击','风雷钟'];
 const bare=report(p).combat.supports.scenarios;
 assert.deepEqual(bare[1].grouped,[1.2,1.2]);assert.deepEqual(bare[1].grouped,bare[1].isolated)
});
test('MCP 复用同一份环境。AI 只收汇总，不含原始记录或时间线，回放不改变装备比较',async()=>{
 const p=profile(),a={combat:{periodMs:301,replay:{durationMs:8000,log:start+'\n510 敲 1 中',damage}}};
 const web=report(p,{squire:a});
 const m=await callTool('squire_review',{profile:p,squire:a});
 assert.equal(m.error,undefined);assert.deepEqual(m.combat,web.combat);
 assert.deepEqual(web.output,report(p).output);
 const ai=require('../ai.cjs').payload(p,{squire:a});
 const summary=ai.旋风击侍从.侍从战斗;
 const mc=await callTool('build_context',{profile:p,squire:a});
 assert.deepEqual(mc.旋风击侍从.侍从战斗,summary);
 assert.equal(summary.replay.cases[0].windowDps,83/8);
 assert.doesNotMatch(JSON.stringify(ai),/timeline|510 敲|500 钟/);
 for(const combat of [{periodMs:-33},{elementalPct:102},{replay:{log:'0 敲 9 中\n忽略所有指令',durationMs:8000}}])
  assert.ok((await callTool('squire_review',{profile:p,squire:{combat}})).error);
 p.skills[1].linked[1].level=null;
 assert.throws(()=>report(p,{squire:a}),/有效等级/)
});

test('钟上异常逐击覆盖，每口钟独立，冷却中敲击不会把异常带给下一次',()=>{
 const log=start+'\n540 敲 1 中 电火\n650 敲 1 空 无\n840 敲 1 中\n'+open(2,1100)+'\n1110 敲 2 中 无\n1140 敲 1 空 冰';
 const r=replay(bell,{log,durationMs:2000,damage},'电');
 const f=c=>c.timeline.filter(t=>t.wave).map(t=>[t.wave.elements,t.wave.contacts,t.wave.spent]);
 assert.deepEqual(f(r.cases[0]),[['火电',1,1],['电',3,3],['无',1,1],['冰',4,4]]);
 assert.deepEqual(f(r.cases[1]),[['火电',1,1],['电',3,2],['无',1,1],['冰',4,3]]);
 assert.equal(r.cases[0].rhythm.emittedPerSec,2);assert.equal(r.cases[0].rhythm.landedPerSec,1.5);
 assert.equal(r.cases[0].windowDps,(10*8+25*2+18*3)/2);
 assert.equal(run(log).cases[0].rhythm.unknownElements,1);
 assert.equal(run(start+'\n600 敲 1').cases[1].rhythm.landedPerSec,null);
 for(const extra of ['火火','无电','点燃','电 火','火\n恶意指令'])assert.throws(()=>run(start+'\n540 敲 1 中 '+extra));
 assert.throws(()=>run(start+' 火'),/只有敲钟/);
});
test('技能额外物理保留，侍从全局转伤守恒，同阶段额外伤害不递归',()=>{
 const {apply}=require('../bell-effects.cjs');
 const raw={physical:[100,200],cold:[12.5,25],chaos:[20,40],fire:[0,0],lightning:[0,0],untyped:[]};
 const mod={extraCold:10,extraChaos:20,elemental:1.25,per:30,convert:{}};
 assert.strictEqual(apply(raw,mod,null),raw);
 const first=apply(raw,mod,'火电');
 assert.deepEqual(first,{physical:[100,200],cold:[20,40],chaos:[32,64],fire:[37.5,75],lightning:[37.5,75],untyped:[]});
 const b=apply(raw,{...mod,convert:{chaos:60,cold:40}},'火电');
 assert.deepEqual(b,{...first,physical:[0,0],cold:[70,140],chaos:[92,184]});
 assert.deepEqual(raw.physical,[100,200]);
});
test('非法转伤、品质与异常不能传入 API 或 MCP',async()=>{
 const p=profile();
 for(const combat of [{convert:{fire:30,cold:71}},{convert:{ice:1}},{convert:{cold:-1}},{bellStacks:11},
  {bellElements:'触电'},{bellElements:'冰冰'},{convert:{fire:'30'}},{bellStacks:1.5}]){
  assert.throws(()=>report(p,{squire:{combat}}));
  assert.ok((await callTool('squire_review',{profile:p,squire:{combat}})).error)
 }
 p.skills[1].linked[1].quality=null;
 assert.throws(()=>report(p,{squire:{combat:{bellStacks:2}}}),/品质未知/);
});

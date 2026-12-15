'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const p=require('../pob.cjs'),steps=require('../pob-steps.cjs'),w=require('../wegame-pob.cjs');
const {callTool}=require('../mcp.cjs');
const code=require('node:zlib').deflateSync(p.example).toString('base64url');
const nodes=[{id:56651},{id:38143,attribute:'dex'},{id:43746,attribute:'int'}];
const passives={nodes,available:4};
test('只接受玩家确认的点数、普通节点与逐点指定的属性',()=>{
 const {request,changes}=p.prepare({code,passives});
 assert.equal(request.passives.nodes[1].attribute,'Dexterity');
 assert.equal(request.passives.nodes[2].attribute,'Intelligence');
 assert.deepEqual(changes.passives,passives);
 const tree=require('../passive-tree.js');
 const special=['start','ascendancy'].map(t=>({id:tree.nodes.find(n=>n[4]===t)[0]}));
 for(const v of [null,{},[],{nodes},{nodes,available:2},{nodes,available:3.1},{nodes,available:151},{...passives,weaponSet:2},
  ...[[],[nodes[0],nodes[0]],[{id:38143}],[{id:38143,attribute:'__proto__'}],[{id:56651,attribute:'str'}],[{id:-1}],[{id:56651,count:5}],...special.map(x=>[x]),Array(31).fill(nodes[0])].map(nodes=>({nodes,available:40}))])
  assert.throws(()=>p.prepare({code,passives:v}));
 const out={nodes:request.passives.nodes,usedBefore:22,usedAfter:25};
 steps.validate(request,{ok:true,result:{passives:out}});assert.equal(out.left,1);
 for(const data of [{usedAfter:26},{nodes:out.nodes.slice().reverse()},{nodes}]){
  assert.throws(()=>steps.validate(request,{ok:true,result:{passives:{...out,...data}}}),/引擎未按/)
 }
});
test('拒绝跳步、顺序不符和跨武器组的中间结果',()=>{
 const {request,changes}=p.prepare({code,passives,upgrade:true});
 for(const checkpoints of [[],[{kind:'upgrade'}],[{kind:'passives'},{kind:'passives'}]])
  assert.throws(()=>steps.stages(request,{after:{kind:'upgrade'},checkpoints}),/分步/);
 const scene=enemy=>({enemy,skillId:'Spark',group:1,weaponSet:1,tree:'1_0',pools:{Life:1100}});
 const state=kind=>({kind,map:scene('None'),boss:scene('Boss')});
 const r={level:81,passives:{nodes:request.passives.nodes,usedBefore:0,usedAfter:3},upgrade:{from:17,to:18},before:state(),checkpoints:[state('passives')],after:state('upgrade')};
 r.checkpoints[0].boss.weaponSet=2;
 assert.throws(()=>p.report({ok:true,id:1,result:r},request,changes),/武器组/);
 assert.deepEqual(steps.deficits({sheet:{Dex:25},requirements:{Dex:33},freeSpirit:-4}),['敏捷还缺 8','精魂还缺 4'])
});
const installed=process.platform==='win32'&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('PoB2 验证实际连通性和天赋选择，分开验算过路点、升级与净变化',{skip:!installed,timeout:90000},async()=>{
 const r=await callTool('pob_compare',{code,passives,upgrade:true,life:30});
 assert.ok(!r.error,r.error);
 assert.equal(r.passives.left,1);
 assert.deepEqual(r.steps.map(s=>s.kind),['passives','upgrade','mods']);
 const [a,b,c]=r.steps;
 assert.equal(a.sheet.Dex,20);assert.equal(a.sheet.Int,12);
 assert.ok(Math.abs(a.boss.dps-96.465)<.01);assert.ok(Math.abs(b.boss.dps-108.455)<.01);
 assert.ok(Math.abs((1+a.boss.dpsPct/100)*(1+b.boss.dpsPct/100)*(1+c.boss.dpsPct/100)-1-r.delta.boss.dpsPct/100)<1e-8);
 assert.ok(a.gaps.some(s=>s.includes('智慧')));assert.ok(r.gaps.length);
 const proof=w.evidence(r,{life:1000,es:0,mana:500});
 assert.equal(proof.逐步试算.length,3);assert.equal(proof.天赋点结算.left,1);
 assert.ok(!JSON.stringify(proof).includes(code));
 await assert.rejects(p.compare({code,passives:{available:2,nodes:nodes.slice(1)}}),/38143.*连通/)
});
test('真实转换器和引擎同时验证装备、天赋与宝石，分步检查属性缺口',{skip:!installed||!w.ready(),timeout:90000},async()=>{
 const equipment=[{slot:'Ring',base:'珠玉戒指',ilvl:75,implicitMods:['施法速度提高 8%'],explicitMods:['+31 智慧','闪电抗性 +35%']}];
 const r=await callTool('pob_compare',{code,equipment,passives,upgrade:true});
 assert.ok(!r.error,r.error);assert.deepEqual(r.steps.map(x=>x.kind),['equipment','passives','upgrade']);
 assert.deepEqual(r.steps.map(x=>x.sheet.Int),[38,43,43]);assert.deepEqual(r.steps[2].gaps,r.gaps);
 assert.notDeepEqual(r.steps[0].gaps,r.steps[1].gaps)
});

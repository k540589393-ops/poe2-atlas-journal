'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const p=require('../pob.cjs'),w=require('../wegame-pob.cjs'),{callTool}=require('../mcp.cjs');
const xml=p.example.replace('Spark','Spectre: {0}').replace('SkillGemSpark','SkillGemSummonSpectre')
 .replace('variantId="Spark"','skillId="SummonSpectrePlayer" variantId="SummonSpectre"');
const code=require('node:zlib').deflateSync(xml).toString('base64url');
const id='Metadata/Monsters/VaalMonsters/Zealots/VaalFlayedSpearLightningUltimatium_',action='VaalZealotLightningSpark';
test('灵体配置拒绝假保留、非法数量、缺少动作或任意命令',()=>{
 for(const v of [null,[],{},...[{count:0},{count:1.5},{count:101},{nextCount:2},{count:1,nextCount:-1},{uptime:100.1},{uptime:'50'},{id:'http://test'},{action:'\n'},{reserve:39},{cmd:'load'}].map(x=>({id,action,...x}))])
  assert.throws(()=>p.prepare({code,minion:v}));
 assert.equal(p.prepare({code,minion:{id,action}}).request.minion.count,1);
 assert.match(callTool('pob_minions',{query:'https://example.org'}).error,/移除/)
});
test('只有唯一灵体和单项保留才读取国服值，不从辅助或混合文本推测',()=>{
 const prop={type:104,name:'保留',values:[['42 [Spirit|精魂]',0]]};
 function value(properties,duplicate=false){
  const skill={baseType:'灵体：样例',properties};
  const src={role:{level:81},skills:duplicate?[skill,skill]:[skill],equipments:[],talent_tree:{hashes:[]}};
  return w.validateOutput({ok:true,xml:xml.replace('</PathOfBuilding2>','<Spec treeVersion="1_0"/></PathOfBuilding2>')},src).groups[0].reserve
 }
 assert.equal(value([prop]),42);
 for(const x of [[],[prop,prop],[{...prop,type:24}],[{...prop,values:[['2 x 42 精魂',0]]}]])assert.equal(value(x),undefined);
 assert.equal(value([prop],true),undefined)
});
function trial(fields={},override={},reserve=40){
 const {request,changes}=p.prepare({code,minion:{id,action,...fields}});
 const row=(enemy,count)=>({enemy,group:1,skillId:'SummonSpectrePlayer',weaponSet:1,pools:{Life:500},dps:9999,
  unit:{id,action,count,free:500-40*count,spiritCost:40*count,hitDps:120,quantity:1,triggered:false,...override}});
 const side=n=>({map:row('None',n),boss:row('Boss',n)});
 const raw={ok:true,id:1,result:{level:81,singleCost:40,before:side(fields.count??1),after:{...side(fields.nextCount??fields.count??1),kind:'quantity'}}};
 return p.report(raw,request,changes,null,[{index:1,spectre:true,reserve}])
}
test('灵体只估算选中动作，计入覆盖率一次，保持角色总伤未知',()=>{
 const t=trial({count:3,nextCount:4,uptime:50});
 assert.equal(t.before.map.dps,null);assert.equal(t.delta.boss.dpsPct,null);
 assert.equal(t.before.boss.unit.scenario.total,180);assert.equal(t.after.map.unit.scenario.total,240);
 assert.equal(t.delta.boss.unitPct,0);assert.ok(Math.abs(t.delta.boss.sustainedPct-100/3)<1e-6);
 assert.equal(trial({count:1,uptime:0}).before.map.unit.scenario.total,0);
 for(const x of [{},{count:2},{uptime:100}])assert.equal(trial(x).before.map.unit.scenario,null)
});
test('精魂不足、保留冲突、触发、重复倍率均不外推，动作错配直接报错',()=>{
 const m={count:3,uptime:80};
 for(const x of [{triggered:true},{quantity:2},{hitDps:0},{hitDps:null},{free:-1},{free:null},{spiritCost:null}])
  assert.equal(trial(m,x).after.boss.unit.scenario,null);
 for(const x of [{action:'different'},{id:'wrong'},{count:4}])assert.throws(()=>trial(m,x),/动作/);
 const t=trial(m,{},35);
 assert.equal(t.reservation.conflict,true);
 const data=w.evidence(t,{life:500,es:0,mana:0},{spectre:true,name:'灵体：测试'});
 assert.equal(data.标准首领.改前.灵体动作假设.整组动作估算,null);
 assert.equal(data.标准首领.改前.灵体动作假设.单只命中DPS,120);
 assert.match(data.标准首领.改前.灵体动作假设.未估算原因,/未对齐/);
 assert.ok(!JSON.stringify(data).includes(code))
});
const installed=process.platform==='win32'&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 PoB2 与 MCP · 合成无装备样本验证同名灵体、单只伤害和精魂不足', {skip:!installed,timeout:60000},async()=>{
 const list=await callTool('pob_minions',{query:'混沌狂热者'});
 assert.equal(list.total,10);assert.equal(list.units.filter(u=>u.actions.some(a=>a.id===action)).length,1);
 const r=await callTool('pob_compare',{code,minion:{id,action,count:1,nextCount:2,uptime:65}});
 assert.ok(!r.error,r.error);
 const a=r.before.map.unit,b=r.after.map.unit;
 assert.equal(a.spiritCost,55);assert.equal(b.spiritCost,110);
 assert.equal(a.hitDps,b.hitDps);assert.ok(Math.abs(a.scenario.total-120.26354)<.001);
 assert.equal(b.free,-10);assert.equal(b.scenario,null);assert.match(b.reason,/精魂不足/);
 await assert.rejects(p.compare({code,minion:{id,action:'UnknownSkill'}}),/灵体/);
 await assert.rejects(p.compare({code:p.example,minion:{id,action}}),/灵体/)
});

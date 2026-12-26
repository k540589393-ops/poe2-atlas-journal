'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {deflateSync}=require('node:zlib'),fs=require('node:fs'),path=require('node:path');
const {decode,prepare,report,example,compare}=require('../pob.cjs');
const code=deflateSync(example).toString('base64url');
test('不灭传承从中文档案、装备分组或技能识别，屏蔽未校准保留和整组伤害，不隐藏上限',()=>{
 for(const trigger of ['EnduringLegacyReservation','The Fallen Formation','Enduring Legacy','溃灭之阵','profile','War Banner']){
  const {request,changes}=prepare({code,fire:1,minion:{id:'Sample',action:'Hit',count:3,uptime:100}});
  const profile=trigger==='profile'?{gear:[{slot:'BodyArmour',name:'溃灭之阵'}]}:undefined;
  if(!profile)request.xml=request.xml.replace('Spark',trigger);
  const row=enemy=>({enemy,skillId:'SummonSpectrePlayer',group:1,weaponSet:1,tree:'1_0',
   pools:{Life:500},sheet:{Spirit:400},freeSpirit:317,
   unit:{id:'Sample',action:'Hit',count:3,hitDps:100,quantity:1,triggered:false,free:317,spiritCost:83}});
  const side=()=>({map:row('None'),boss:row('Boss')});
  const raw={id:1,ok:true,result:{level:81,before:side(),after:{...side(),kind:'mods'},singleCost:27}};
  const r=report(raw,request,changes,profile),ordinary=trigger==='War Banner';
  for(const state of [r.before.map,r.before.boss,r.after.map,r.after.boss]){
   assert.equal(state.sheet.Spirit,400);
   assert.equal(state.freeSpirit,ordinary?317:null);
   assert.equal(state.unit.free,ordinary?317:null);
   assert.equal(!!state.unit.scenario,ordinary)
  }
  assert.equal(JSON.stringify(r).includes('317'),ordinary);
  assert.equal(r.steps[0].gaps.some(x=>x.includes('不灭传承')),!ordinary)
 }
});
test('PoB2 只接受导出码与限定参数，不接受路径、外部声明、非法版本、超限解压或任意命令',()=>{
 assert.equal(decode(code).xml,example);
 assert.equal(decode('<?xml version="1.0"?>\n'+example).level,81);
 for(const v of ['',null,'https://example.org/share/abc','C:/test.xml',example.replace('0_1','0_0'),example.replace('<Skills>','<!ENTITY abc SYSTEM "test"><Skills>'),deflateSync('a'.repeat(1300000)).toString('base64url')])assert.throws(()=>decode(v));
 for(const v of [{cmd:'export_xml'},{upgrade:1},{life:2001},{cold:-151},{light:'3'},{mods:'anything'},{}])assert.throws(()=>prepare({code,...v}));
 const {request}=prepare({code,life:-10,cold:25});
 assert.equal(request.mods,'-10 to maximum Life\n+25% to Cold Resistance');
 assert.equal(request.cmd,'atlas_compare')
});
test('PoB2 不把无法识别的输出写成零，不跨武器组计算增幅，不回传构筑正文',()=>{
 const {request,changes}=prepare({code,fire:1});
 const row={skillId:'SparkPlayer',group:1,weaponSet:1,tree:'1_0',pools:{Life:500},unsupported:true,dps:41};
 const side=()=>({map:{...row,enemy:'None'},boss:{...row,enemy:'Boss'}});
 const raw={id:1,ok:true,result:{level:81,before:side(),after:{...side(),kind:'mods'}}};
 const out=report(raw,request,changes);
 assert.equal(out.delta.map.dpsPct,null);assert.equal(out.before.boss.dps,null);
 assert.ok(!JSON.stringify(out).includes('PathOfBuilding2'));
 raw.result.after.map.weaponSet=2;assert.throws(()=>report(raw,request,changes),/武器组/)
});
test('MCP 拒绝上传链接、凭据与伪造的 PoB2 码',async()=>{
 for(const input of ['https://example.org','sk-private12345678901234567890','A'.repeat(60)]){
  const r=await require('../mcp.cjs').callTool('pob_compare',{code:input,upgrade:true});
  assert.match(r.error,/PoB2/);assert.ok(!r.error.includes(input))
 }
});
const installed=process.platform==='win32'&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 PoB2 引擎 · 同一示例普通怪和首领独立比较，生命抗性仅改变防御', {skip:!installed,timeout:45000},async()=>{
 const trial=compare({code,upgrade:true,life:100,fire:35});
 await assert.rejects(compare({code,life:1}),/正在使用/);
 const r=await trial;
 assert.equal(r.before.map.dps,125.35);
 assert.equal(r.after.boss.dps,98.645);
 assert.equal(r.before.boss.maximumHit.Fire,715);assert.equal(r.after.boss.maximumHit.Fire,1024);
 assert.equal(r.before.boss.pools.Life,1073);assert.equal(r.after.map.pools.Life,1178);
 assert.equal(r.before.map.tree,'1_0');assert.ok(Math.abs(r.delta.boss.dpsPct-12.42)<0.01);
 assert.deepEqual(r.upgrade,{from:17,to:18});
 assert.equal(JSON.stringify(r).includes(code),false)
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Readable}=require('node:stream');
const snap=require('../tools/pob28-snapshot.cjs');
const setup=require('../tools/setup-pob28.cjs');
const home=require('../home.cjs');
const legacy=path.join(home,'engines','pob26'),local=path.join(home,'engines','pob28');
function temporary(t){
 const parent=path.resolve(os.tmpdir()),dir=fs.mkdtempSync(path.join(parent,'atlas-pob28-test-'));
 t.after(()=>{
  if(path.dirname(dir)===parent&&path.basename(dir).startsWith('atlas-pob28-test-'))
   fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
 });
 return dir
}

test('v0.28.0 固定提交、文件集及标记不包含系统路径或凭据',()=>{
 assert.deepEqual(snap.snapshot,{schema:1,version:'0.28.0',commit:'e149e23ace8f0af29a50b385d0703c28b3b74701',
  files:1283,sourceSha256:'37c90ab5715d5c95ea979429af94c020d60eb635c4b4dbcd497e2f01721a713c',runtime:'0.26.0'});
 assert.equal(snap.marker,'atlas-engine.json');
 assert.ok(Object.isFrozen(snap.snapshot));
});

test('下载体长度或校验不符时不能解包，显式本地路径不回退到联网',async t=>{
 const dir=temporary(t);
 await assert.rejects(setup.archive(Readable.from([Buffer.from('invalid')]),dir),/校验失败/);
 assert.deepEqual(fs.readdirSync(dir),['source.tar.gz']);
 await assert.rejects(setup.sourceTree(path.join(dir,'source.tar.gz'),dir),/校验失败/);
 await assert.rejects(setup.sourceTree(path.join(dir,'missing'),dir),/校验失败/);
 assert.equal(await setup.sourceTree(dir,dir),dir);
});

test('缺旧运行时、伪造标记或损坏副本不能启用，旧目录保持原样',async t=>{
 const dir=temporary(t),old=path.join(dir,'engines','pob26'),next=path.join(dir,'engines','pob28');
 fs.mkdirSync(next,{recursive:true});
 fs.mkdirSync(old);
 fs.writeFileSync(path.join(old,'sentinel'),'keep');
 assert.throws(()=>snap.ready(old),/v0.26.0/);
 assert.equal(snap.status(next),false);
 for(const data of ['not JSON',JSON.stringify({...snap.snapshot,driverSha256:'0'.repeat(64),verified:true})]){
  fs.writeFileSync(path.join(next,snap.marker),data);
  assert.equal(snap.status(next),false);
  assert.equal(snap.verified(next),false)
 }
 await assert.rejects(setup.install('--refresh',dir),/v0.26.0|Windows x64/);
 assert.deepEqual(fs.readdirSync(old),['sentinel']);
 assert.equal(fs.readFileSync(path.join(old,'sentinel'),'utf8'),'keep');
});

test('合成试算必须使用临时目录，旧版结果或不完整输出不能通过',async()=>{
 const input={example:'synthetic',async compare28(data,dir){
  assert.equal(dir,'draft');
  assert.deepEqual(data,{code:'synthetic',upgrade:true,fire:35,life:100});
  return {before:{map:{dps:125.35,pools:{Life:1002}}},after:{boss:{pools:{Life:1102},maximumHit:{Fire:882}}}}
 }};
 await setup.smoke('draft',input);
 for(const outcome of [null,{}, {before:{map:{dps:125.35,pools:{Life:1073}}},
  after:{boss:{pools:{Life:1178},maximumHit:{Fire:1024}}}}]){
  await assert.rejects(setup.smoke('draft',{...input,compare28:async()=>outcome}),/合成构筑校验失败/)
 }
});

// Optional integration. Only copy the pinned local sources and host into
// the test's own directory. No network, command-line installer or live engine.
test('真实本地双版本副本校验会识别脚本、适配器、运行时与标记变动',{
 skip:!fs.existsSync(path.join(local,snap.marker))||!fs.existsSync(path.join(legacy,'runtime','AtlasEngine.exe'))
},t=>{
 const copy=temporary(t);
 const marker=snap.prepare(local,copy,legacy,true);
 assert.equal(snap.status(copy,legacy),false);
 assert.deepEqual(Object.keys(marker).sort(),[...Object.keys(snap.snapshot),'driverSha256','verified'].sort());
 assert.match(marker.driverSha256,/^[\da-f]{64}$/);
 fs.writeFileSync(path.join(copy,snap.marker),JSON.stringify(marker));
 assert.ok(snap.status(copy,legacy));
 assert.ok(snap.verified(copy,legacy));
 for(const file of [snap.marker,'src/mcp_entry.lua','src/Atlas.lua','runtime/AtlasEngine.exe',
  'src/TreeData/1_0/tree.json','src/Modules/CalcDefence.lua','runtime/lua51.dll','LICENSE.md']){
  const target=path.join(copy,file),before=fs.readFileSync(target);
  fs.appendFileSync(target,'!');
  if([snap.marker,'src/mcp_entry.lua','src/Atlas.lua','runtime/AtlasEngine.exe'].includes(file))
   assert.equal(snap.status(copy,legacy),false,file);
  assert.equal(snap.verified(copy,legacy),false,file);
  fs.writeFileSync(target,before)
 }
 assert.ok(snap.verified(copy,legacy));
});

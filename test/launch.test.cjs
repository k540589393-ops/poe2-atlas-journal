'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {locate,ports,probe}=require('../tools/launch.cjs');
test('便携启动避开旧版和其他程序，记住可用端口，复用当前目录实例',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-run-'));
 t.after(()=>{for(const name of ['.instance','.port'])fs.unlinkSync(path.join(dir,'profiles',name));fs.rmdirSync(path.join(dir,'profiles'));fs.rmdirSync(dir)});
 const a=await locate(dir,p=>p===18645?'free':'busy');
 assert.equal(a.active,false);assert.equal(a.port,18645);
 assert.equal((await locate(dir,()=> 'free')).port,18645);
 const b=await locate(dir,(p,k)=>k&&p===18645?'same':'free');
 assert.equal(b.key,a.key);assert.equal(b.active,true);assert.equal(b.port,18645);
 await assert.rejects(locate(dir,()=> 'busy'),/ports/);
 assert.equal(new Set(ports).size,10)
});
test('端口探测只认同一实例的响应，不跟随其他程序重定向',async t=>{
 const server=http.createServer((req,res)=>{
  assert.equal(req.url,'/health');res.setHeader('X-Atlas-Instance','current');res.end('atlas-journal-v2')
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const p=server.address().port;
 assert.equal(await probe(p,'current'),'same');assert.equal(await probe(p,'other'),'busy');
 await new Promise(ok=>server.close(ok));assert.equal(await probe(p,'current'),'free')
});

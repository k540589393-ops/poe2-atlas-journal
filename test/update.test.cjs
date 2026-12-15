'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs'),crypto=require('node:crypto');
const {choose,order,verified,upgrade,rollback,active,download}=require('../tools/update.cjs');
const name='poe2-atlas-journal-windows.zip',body=Buffer.from('fixture only');
const release=(tag,data=body)=>({tag_name:tag,prerelease:tag.includes('-'),assets:[{name,digest:'sha256:'+crypto.createHash('sha256').update(data).digest('hex'),size:data.length,browser_download_url:'https://github.com/k540589393-ops/poe2-atlas-journal/releases/download/'+tag+'/'+name}]});
test('更新只读取项目的官方发布资产，稳定版不会跳到预发布，元数据、下载地址和内容都要匹配',async()=>{
 const list=['v1.6.0-alpha.9','v1.6.0-alpha.10','v1.5.0'].map(tag=>release(tag));
 assert.ok(order('v1.6.0','v1.6.0-rc.2')>0);
 assert.equal(choose(list,'v1.6.0-alpha.8').tag,'v1.6.0-alpha.10');
 assert.equal(choose(list,'v1.4.1').tag,'v1.5.0');
 assert.equal(choose(list,'v1.6.0'),null);
 assert.equal(choose([release('v2.0.0/../')],'v1.4.1'),null);
 const asset=choose(list,'v1.4.1');
 assert.throws(()=>verified(asset,Buffer.alloc(body.length)),/checksum/);
 verified(asset,body);
 list[2].assets[0].browser_download_url='https://example.org/fake.zip';
 assert.throws(()=>choose(list,'v1.4.1'),/checksum/);
 await assert.rejects(download('https://example.org/file',1),/Untrusted/)
});
test('新版本切换失败保持原应用，成功后共用原数据，支持回退且不覆盖程序和档案',async t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-update-'));
 t.after(()=>{if(path.dirname(home)===os.tmpdir()&&path.basename(home).startsWith('atlas-update-'))fs.rmSync(home,{recursive:true,force:true})});
 fs.writeFileSync(path.join(home,'version.json'),'{"version":"1.6.0-alpha.8","layout":1}');
 fs.mkdirSync(path.join(home,'profiles'));
 const sentinel=path.join(home,'profiles','sample.json');fs.writeFileSync(sentinel,'preserve');
 let tag='v1.6.0-alpha.9';
 const get=async url=>url.startsWith('https://api.github.com/')?Buffer.from(JSON.stringify([release(tag)])):body;
 const extract=(zip,dir)=>{
  assert.deepEqual(fs.readFileSync(zip),body);
  fs.mkdirSync(path.join(dir,'trade-export'));fs.mkdirSync(path.join(dir,'tools'));
  for(const file of ['index.html','server.cjs','mcp.cjs','tools/setup-pob.cjs','trade-export/manifest.json','pob-ui.js','trade-live.js'])fs.writeFileSync(path.join(dir,file),'');
  fs.copyFileSync(path.resolve(__dirname,'../home.cjs'),path.join(dir,'home.cjs'));
  fs.writeFileSync(path.join(dir,'version.json'),JSON.stringify({layout:1,version:tag.slice(1)}))
 };
 assert.equal(await upgrade(home,get,extract),tag);
 const installed=active(home);
 assert.notEqual(installed,home);
 assert.equal(require(path.join(installed,'home.cjs')),home);
 assert.equal(await upgrade(home,get,extract),null);
 tag='v1.6.0-alpha.10';
 await assert.rejects(upgrade(home,get,()=>{throw Error('fixture')}),/fixture/);
 assert.equal(active(home),installed);
 await upgrade(home,get,extract);
 assert.equal(rollback(home),installed);
 assert.equal(rollback(home),home);
 assert.equal(fs.readFileSync(sentinel,'utf8'),'preserve')
});

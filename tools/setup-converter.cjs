'use strict';
// Optional, separate GPL-3.0-only program. No upstream install scripts are run.
// Release and third-party notices are kept in the independent CLI directory.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process'),{pipeline}=require('node:stream/promises');
const base='https://github.com/Path-of-Agents/pob4agents/releases/download/poe2-v0.2.9/';
const packages=[
 ['pob4agents2-windows-x64.zip','027e9a6628f5ebdcae28e0e32f9f28f8b262d400ed45b3f11e648db97ac59162'],
 ['pob2-engine.zip','590781cd21175ea905f75e8d6bdef23352ff596425ae00938f8eda0bb39273d6'],
 ['pob2-zh-pack.zip','d0182c997bf99d824b0c44600209aab4597f9416c3d2e94e07ac09028be5534d']
];
async function install(){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('需要 Windows x64。');
 const parent=path.resolve(require('../home.cjs'),'engines'),target=path.join(parent,'converter029');
 if(fs.existsSync(target))throw Error('engines/converter029 已存在。重新安装前请将原目录改名保留。');
 fs.mkdirSync(parent,{recursive:true});
 const stage=fs.mkdtempSync(path.join(parent,'setup-import-'));
 const runtime=path.join(stage,'runtime');fs.mkdirSync(runtime);
 try{
  for(const [i,[name,sha]] of packages.entries()){
   console.log('校验 '+name);
   const zip=path.join(stage,name);
   if(process.argv[2])fs.copyFileSync(path.join(process.argv[2],name),zip);
   else{
    const r=await fetch(base+name,{signal:AbortSignal.timeout(1800000)});
    if(!r.ok)throw Error('下载失败 '+r.status);
    await pipeline(r.body,fs.createWriteStream(zip,{flags:'wx'}))
   }
   const h=crypto.createHash('sha256');
   for await(const b of fs.createReadStream(zip))h.update(b);
   if(h.digest('hex')!==sha)throw Error(name+' 校验失败。');
   execFileSync(path.join(process.env.SystemRoot,'System32/tar.exe'),['-xf',zip],{cwd:i?runtime:stage,windowsHide:true});
   fs.unlinkSync(zip)
  }
  const pin=JSON.parse(fs.readFileSync(path.join(runtime,'PoE2','.pob2_upstream_pin.json'),'utf8'));
  if(pin.upstreamRef!=='3d6df1a6600976d50131baa5698e606f31e51db5'||pin.latestTreeVersion!=='1_0')throw Error('PoB2 数据版本不匹配。');
  const {bundle,convert}=require('../wegame-pob.cjs');
  const source=bundle({class_name:'Ranger',level:81},[],[{baseType:'Spark',typeLine:'Spark',properties:[{name:'等级',values:[['17',0]]}]}],{hashes:[]},'[]');
  const converted=await convert(source,stage);
  if(converted.groups[0]?.name!=='Spark')throw Error('离线转换测试失败。');
  fs.renameSync(stage,target);
  console.log('pob4agents2 0.2.9 转换器就绪，数据与 PoB2 v0.26.0 相符。')
 }catch(e){console.error('安装未完成，临时目录 '+stage);throw e}
}
install().catch(e=>{console.error(e.message);process.exitCode=1})

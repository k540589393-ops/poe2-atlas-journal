'use strict';
// Optional side-by-side component. No installer or compiler from the
// download is run. The only executable is the existing local 0.26 host.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {execFileSync}=require('node:child_process');
const engine=require('./pob28-snapshot.cjs');
const {commit}=engine.snapshot;
const url='https://codeload.github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tar.gz/'+commit;
const archiveSize=502204734;
const archiveSha='01e43d887d7ae8c45c2a62749a71e408ada325cd28656a102f4d6550551d3bc1';
const archiveError='源码包校验失败。请使用固定提交的 tar.gz，或提供该提交的 LF 源码目录。';
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
async function archive(input,dir){
 const dest=path.join(dir,'source.tar.gz');
 const checksum=crypto.createHash('sha256');
 let size=0;
 await pipeline(input,async function*(chunks){
  for await(const b of chunks){
   size+=b.length;
   if(size>archiveSize)throw Error(archiveError);
   checksum.update(b);yield b
  }
 },fs.createWriteStream(dest,{flags:'wx'}));
 if(size!==archiveSize||checksum.digest('hex')!==archiveSha)throw Error(archiveError);
 return dest
}
async function sourceTree(arg,tmp){
 let input;
 if(arg){
  const src=path.resolve(arg),info=stat(src);
  if(info?.isDirectory())return src;
  if(!info?.isFile()||info.size!==archiveSize)throw Error(archiveError);
  input=fs.createReadStream(src)
 }else{
  console.log('正在下载 PoB2 v0.28.0 固定版本源码包，约 502 MB。');
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(900000)});
  if(!r.ok||!r.body)throw Error('PoB2 源码下载失败，HTTP '+r.status);
  input=r.body
 }
 const file=await archive(input,tmp);
 const src=path.join(tmp,'snapshot'),prefix='PathOfBuilding-PoE2-'+commit+'/';
 fs.mkdirSync(src);
 // After the whole archive hash matches, only extract the Lua set,
 // manifest, 1.0 tree and license. prepare() verifies the file set again.
 execFileSync(path.join(process.env.SystemRoot,'System32','tar.exe'),[
  '-xzf',file,'--strip-components','1','--exclude=*/src/Assets/*','--exclude=*/src/TreeData/0_*/*',
  '--exclude=*/src/Export/*',prefix+'LICENSE.md',prefix+'manifest.xml',prefix+'src/TreeData/1_0/tree.json',prefix+'src/*.lua'
 ],{cwd:src,windowsHide:true,stdio:'pipe',timeout:180000});
 return src
}
async function smoke(dir,pob=require('../pob.cjs')){
 const result=await pob.compare28({code:pob.example,life:100,fire:35,upgrade:true},dir);
 // Version-sensitive values: the same v0.26 fixture gives 1073, 1178, 1024.
 if(result?.before?.map?.dps!==125.35||result.before.map.pools?.Life!==1002||
    result.after?.boss?.pools?.Life!==1102||result.after.boss.maximumHit?.Fire!==882)
  throw Error('PoB2 v0.28.0 合成构筑校验失败，原有组件保持不变。')
}
function publish(candidate,target,refresh){
 if(!refresh)return fs.renameSync(candidate,target);
 // Keep the previous tree available for rollback. Never recursively
 // delete an existing component or any user-created file inside it.
 const parent=path.dirname(target);
 if(path.basename(target)!=='pob28'||!stat(target)?.isDirectory()||
    !stat(path.join(target,engine.marker))?.isFile())throw Error('当前组件目录无法安全刷新。');
 const backup=path.join(parent,'pob28-previous-'+crypto.randomUUID());
 fs.renameSync(target,backup);
 try{fs.renameSync(candidate,target)}
 catch(e){fs.renameSync(backup,target);throw e}
 console.log('旧版备份保留在 engines/'+path.basename(backup)+'。')
}
async function install(arg='',home=require('../home.cjs')){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('目前需要 Windows x64 和 64 位 Node.js。');
 const parent=path.resolve(home,'engines'),old=path.join(parent,'pob26'),target=path.join(parent,'pob28');
 if(!stat(parent)?.isDirectory())throw Error('请先安装本机 v0.26.0 组件。');
 engine.ready(old);
 if(arg==='--auto')arg=stat(target)?'--refresh':'';
 const refresh=arg==='--refresh',existing=stat(target);
 if(refresh){
  if(!existing?.isDirectory()||!stat(path.join(target,engine.marker))?.isFile())
   throw Error('没有可离线刷新的 v0.28.0 组件。请先安装。')
  if(engine.verified(target,old)){
   await smoke(target);
   console.log('本机 PoB2 v0.28.0 已是当前适配器，离线校验通过。');
   return
  }
 }else if(existing)throw Error('engines/pob28 已存在。可使用 --refresh 从本机重新校验并更新适配器。');
 const tmp=fs.mkdtempSync(path.join(parent,'pob28-setup-'));
 try{
  const source=refresh?target:await sourceTree(arg,tmp);
  const candidate=path.join(tmp,'candidate');
  fs.mkdirSync(candidate);
  console.log('正在校验 1283 个源码文件、许可和本机运行时。');
  const receipt=engine.prepare(source,candidate,old,true);
  await smoke(candidate);
  fs.writeFileSync(path.join(candidate,engine.marker),JSON.stringify(receipt)+'\n',{flag:'wx'});
  if(!engine.verified(candidate,old))throw Error('v0.28.0 安装前复核失败。');
  publish(candidate,target,refresh);
  console.log('PoB2 v0.28.0 已独立安装并通过合成构筑校验。v0.26.0 仍保留。')
 }finally{
  if(path.dirname(tmp)===parent&&path.basename(tmp).startsWith('pob28-setup-'))
   fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})
 }
}
async function main(){
 if(process.argv.length>3)throw Error('只接受一个 LF 源码目录、tar.gz 文件路径或 --refresh。');
 // A launcher at the original install root follows the active app version.
 const active=require('./update.cjs').active();
 const setup=active===path.resolve(__dirname,'..')?install:require(path.join(active,'tools','setup-pob28.cjs')).install;
 return setup(process.argv[2]||'')
}
if(require.main===module)main().catch(e=>{console.error(e.publicMessage||e.message);process.exitCode=1});
module.exports={install,smoke,archive,sourceTree};

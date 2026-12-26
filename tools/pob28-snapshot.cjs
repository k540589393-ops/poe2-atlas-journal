'use strict';
// Both the isolated grant probe and optional installation use this same
// verified LF snapshot. No DLL, host, bootstrap or driver from the supplied
// checkout is ever installed. Keep the existing v0.26.0 installation read-only.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const crypto=require('node:crypto');
const snapshot=Object.freeze({schema:1,version:'0.28.0',commit:'e149e23ace8f0af29a50b385d0703c28b3b74701',
 files:1283,sourceSha256:'37c90ab5715d5c95ea979429af94c020d60eb635c4b4dbcd497e2f01721a713c',runtime:'0.26.0'});
const marker='atlas-engine.json',host='runtime/AtlasEngine.exe',driver='src/mcp_entry.lua';
const installed=path.join(require('../home.cjs'),'engines','pob26');
const target=path.join(path.dirname(installed),'pob28');
const pinned={
 'LICENSE.md':'b61f62cf2b8e301ef2a4a3c5f7de9460fea53327edf9f260b7c746502fc6bf97',
 'LICENSE.original':'0fb9d4cc895fc903ff37a6ee662937e6f6d1e989eb4963ee7824b25e6a470ebe',
 'mcp_entry.lua.original':'d637ae5ba9d67acf54da8dac4a02998ff618ffe13fdadedacbe8fb78b6a3e36c',
 'src/Atlas.lua':'2ac49d39840ae2ee86aff2fc305818205dffc71ddf0e0f6dfdb891dbcea3a0ba'
};
// AtlasEngine.exe is compiled locally. The other 46 files are unchanged
// runtime files from the pinned 0.26.0 archive used by setup-pob.cjs.
const runtimeSha='d7b243450e3157c9c04c5a70f3f5eb838246416f0652a45583e1cc72165800e8';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const mismatch='v0.28.0 源码摘要不匹配，请核对固定提交及 LF 换行。';
const refresh='请先运行「安装构筑计算组件.cmd」安装或刷新 v0.26.0 组件。';
function directory(dir){
 if(!fs.lstatSync(dir).isDirectory())throw Error('组件目录不能是链接。')
}
function read(dir,file,max=16*1024*1024){
 const full=path.join(dir,file),stat=fs.lstatSync(full);
 if(!stat.isFile()||stat.size>max)throw Error('组件文件类型或大小不符。');
 return fs.readFileSync(full)
}
function write(dir,file,b){
 const full=path.join(dir,file);
 fs.mkdirSync(path.dirname(full),{recursive:true});
 fs.writeFileSync(full,b,{flag:'wx'})
}
function files(root,sub,visit,skip){
 directory(root);
 function walk(rel){
  const dir=path.join(root,rel);
  directory(dir);
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
   const file=rel+'/'+ent.name;
   if(skip?.(file))continue;
   if(ent.isDirectory())walk(file);
   else if(ent.isFile())visit(file);
   else throw Error('组件内不能含链接或特殊文件。')
  }
 }
 walk(sub)
}
function checkFiles(root,names,expected,error,out){
 const hash=crypto.createHash('sha256');
 for(const file of names.sort()){
  const b=read(root,file);
  hash.update(file+'\0'+b.length+'\0').update(b);
  if(out)write(out,file,b)
 }
 if(hash.digest('hex')!==expected)throw Error(error)
}
function checkSource(source,out){
 if(!source||!path.isAbsolute(source))throw Error('请指定 PoB2 v0.28.0 源码的绝对目录。');
 const names=['manifest.xml'],tree='src/TreeData/1_0/tree.json';
 files(source,'src',file=>{
  if(file===driver||file==='src/Atlas.lua')return;
  if(file===tree||file.endsWith('.lua'))names.push(file);
  else if(!out)throw Error(mismatch)
 },out?file=>/^src\/(?:Export|TreeData\/0_\d+|Assets)$/.test(file):null);
 if(names.length!==snapshot.files)throw Error(mismatch);
 checkFiles(source,names,snapshot.sourceSha256,mismatch,out)
}
function checkRuntime(root,out){
 const names=[];
 files(root,'runtime',file=>{if(file!==host)names.push(file)});
 if(names.length!==46)throw Error(refresh);
 checkFiles(root,names,runtimeSha,refresh,out)
}
function companion(root,out){
 for(const [file,digest] of Object.entries(pinned)){
  const b=read(root,file);
  if(sha(b)!==digest)throw Error(refresh);
  if(out)write(out,file,b)
 }
}
function oldDriver(root){
 directory(root);directory(path.join(root,'src'));directory(path.join(root,'runtime'));
 const original=read(root,'mcp_entry.lua.original');
 if(sha(original)!==pinned['mcp_entry.lua.original'])throw Error(refresh);
 const extra=fs.readFileSync(path.join(__dirname,'pob','compare.lua'),'utf8');
 const expected=original.toString().replace('-- Main loop',()=>extra+'\n-- Main loop');
 const actual=read(root,driver).toString();
 if(actual.replaceAll('\r\n','\n')!==expected.replaceAll('\r\n','\n'))throw Error(refresh);
 return actual
}
function ready(root=installed){
 try{return oldDriver(root)}catch{throw Error(refresh)}
}
function prepare(source,out,root=installed,upgrade=false){
 const original=ready(root);
 checkSource(source,out);
 checkRuntime(root,out);
 companion(root,out);
 write(out,host,read(root,host));
 const code=upgrade?require('../pob28-driver.cjs').driver28(original,read(out,'src/Modules/CalcPerform.lua')):original;
 write(out,driver,code);
 return {...snapshot,driverSha256:sha(code),verified:true}
}
// Compare the receipt with the application's expected adapter, not just
// with the self-reported hash. Full source and runtime checks precede use.
function status(dir=target,root=path.join(path.dirname(dir),'pob26')){
 try{
  directory(dir);directory(path.join(dir,'src'));directory(path.join(dir,'runtime'));
  const m=JSON.parse(read(dir,marker,1024).toString());
  if(m.verified!==true||Object.entries(snapshot).some(([k,v])=>m[k]!==v))return false;
  const expected=require('../pob28-driver.cjs').driver28(oldDriver(root),read(dir,'src/Modules/CalcPerform.lua'));
  return m.driverSha256===sha(expected)&&sha(read(dir,driver))===m.driverSha256&&
   sha(read(dir,'src/Atlas.lua'))===pinned['src/Atlas.lua']&&read(dir,host).equals(read(root,host))
 }catch{return false}
}
function verified(dir=target,root){
 if(!status(dir,root))return false;
 try{checkSource(dir);checkRuntime(dir);companion(dir);return true}catch{return false}
}
function stage(source,run){
 const parent=path.resolve(os.tmpdir()),tmp=fs.mkdtempSync(path.join(parent,'atlas-banner-'));
 const cleanup=()=>{
  if(path.dirname(tmp)===parent&&path.basename(tmp).startsWith('atlas-banner-'))
   fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})
 };
 let result;
 try{prepare(source,tmp);result=run(tmp)}
 catch(e){cleanup();throw e}
 if(result&&typeof result.then==='function')return Promise.resolve(result).finally(cleanup);
 cleanup();return result
}
module.exports={stage,ready,prepare,verified,status,snapshot,marker};

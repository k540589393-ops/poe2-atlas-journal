'use strict';
// Developer-only, synthetic comparison. Stage an exact LF checkout of
// e149e23ace8f0af29a50b385d0703c28b3b74701 alongside the trusted local
// v0.26 host. Never load executables, DLLs or scripts from the supplied tree
// outside the verified source set. Not callable through HTTP or MCP.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const crypto=require('node:crypto');
const digest='37c90ab5715d5c95ea979429af94c020d60eb635c4b4dbcd497e2f01721a713c';
function stage(source,run){
 if(!source||!path.isAbsolute(source))throw Error('请指定 PoB2 v0.28.0 源码的绝对目录。');
 const installed=path.join(require('../home.cjs'),'engines','pob26');
 if(!fs.existsSync(path.join(installed,'runtime','AtlasEngine.exe')))throw Error('需要本机已安装的 v0.26.0 运行时。');
 const names=['manifest.xml','src/TreeData/1_0/tree.json'];
 function walk(dir){
  for(const ent of fs.readdirSync(path.join(source,dir),{withFileTypes:true})){
   const file=dir+'/'+ent.name;
   if(/^src\/(?:Export|TreeData\/0_\d+|Assets)$/.test(file))continue;
   if(ent.isDirectory())walk(file);
   else if(ent.isFile()&&file.endsWith('.lua')&&file!=='src/Atlas.lua'&&file!=='src/mcp_entry.lua')names.push(file)
  }
 }
 walk('src');
 const parent=path.resolve(os.tmpdir());
 const tmp=fs.mkdtempSync(path.join(parent,'atlas-banner-'));
 try{
  const hash=crypto.createHash('sha256');
  for(const file of names.sort()){
   const b=fs.readFileSync(path.join(source,file));
   hash.update(file+'\0'+b.length+'\0').update(b);
   fs.mkdirSync(path.dirname(path.join(tmp,file)),{recursive:true});
   fs.writeFileSync(path.join(tmp,file),b,{flag:'wx'})
  }
  if(names.length!==1283||hash.digest('hex')!==digest)throw Error('v0.28.0 源码摘要不匹配，请核对固定提交及 LF 换行。');
  fs.cpSync(path.join(installed,'runtime'),path.join(tmp,'runtime'),{recursive:true});
  for(const file of ['src/mcp_entry.lua','src/Atlas.lua'])
   fs.copyFileSync(path.join(installed,file),path.join(tmp,file));
  return run(tmp)
 }finally{
  if(path.dirname(tmp)===parent&&path.basename(tmp).startsWith('atlas-banner-'))
   fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})
 }
}
module.exports={stage};

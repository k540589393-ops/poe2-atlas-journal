'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const ports=[18643,18642,18641,18640,18644,18645,18646,18647,18648,18649];
const host='127.0.0.1';
function instance(dir){
 const folder=path.join(dir,'profiles'),file=path.join(folder,'.instance');
 fs.mkdirSync(folder,{recursive:true});
 try{fs.writeFileSync(file,crypto.randomBytes(16).toString('hex'),{flag:'wx'})}
 catch(e){if(e.code!=='EEXIST')throw e}
 const seed=fs.readFileSync(file,'utf8');
 if(!/^[0-9a-f]{32}$/.test(seed))throw Error('Invalid local instance identifier.');
 return crypto.createHash('sha256').update(seed).update(dir.toLowerCase()).digest('hex').slice(0,24)
}
async function probe(port,key){
 const free=await new Promise(resolve=>{
  const s=require('node:net').createServer();
  s.once('error',()=>resolve(false));
  s.listen({port,host,exclusive:true},()=>s.close(()=>resolve(true)))
 });
 if(free)return 'free';
 if(!key)return 'busy';
 try{
  const response=await fetch('http://'+host+':'+port+'/health',{redirect:'manual',signal:AbortSignal.timeout(1200)});
  const ours=response.ok&&response.headers.get('x-atlas-instance')===key;
  await response.body?.cancel();
  return ours?'same':'busy'
 }catch{return 'busy'}
}
async function locate(dir,check=probe){
 const key=instance(dir),file=path.join(dir,'profiles','.port');
 const last=fs.existsSync(file)?Number(fs.readFileSync(file,'utf8')):null;
 const ordered=ports.includes(last)?[last,...ports.filter(p=>p!==last)]:ports;
 const states=await Promise.all(ordered.map(p=>check(p,p===last?key:null)));
 const active=states.indexOf('same'),index=active>=0?active:states.indexOf('free');
 if(index<0)throw Error('All local ports are in use. Please close an older Journal window.');
 const port=ordered[index];
 fs.writeFileSync(file,String(port));
 return {port,key,active:active>=0}
}
function open(port){
 if(process.argv.includes('--open'))require('node:child_process').spawn('explorer.exe',['http://'+host+':'+port+'/'],{detached:true,stdio:'ignore',windowsHide:true}).unref()
}
async function main(){
 if(Number(process.versions.node.split('.')[0])<22)throw Error('Node.js 22+ required. Use the portable x64 package.');
 const info=await locate(path.resolve(__dirname,'..'));
 console.log('Atlas Journal   http://'+host+':'+info.port+'/');
 if(info.active){open(info.port);return}
 process.env.ATLAS_LOCAL_PORT=String(info.port);
 process.env.ATLAS_INSTANCE=info.key;
 const program=require('./update.cjs').active();
 console.log('Program',program);
 require(path.join(program,'server.cjs'))
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={locate,probe,ports};

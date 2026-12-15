'use strict';
// Double-click update explicitly to install the newest compatible GitHub package.
// No automatic network access on startup. Never unpack into a live program directory.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),repo='k540589393-ops/poe2-atlas-journal';
const filename='poe2-atlas-journal-windows.zip';
function parts(v){
 const m=/^v(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})(?:-(alpha|beta|rc)\.([1-9]\d{0,5}))?$/.exec(v);
 return m&&[+m[1],+m[2],+m[3],['alpha','beta','rc',undefined].indexOf(m[4]),+(m[5]||0)]
}
function order(a,b){
 const x=parts(a),y=parts(b);
 if(!x||!y)throw Error('Invalid release tag.');
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
 return 0
}
function choose(list,from){
 if(!Array.isArray(list)||!parts(from))throw Error('Invalid GitHub response.');
 const release=list.filter(r=>r&&parts(r.tag_name)&&!r.draft&&(!r.prerelease||from.includes('-'))&&(from.includes('-')||!r.tag_name.includes('-'))&&order(r.tag_name,from)>0).sort((a,b)=>order(b.tag_name,a.tag_name))[0];
 if(!release)return null;
 const tag=release.tag_name,asset=release.assets?.find(a=>a.name===filename);
 const url='https://github.com/'+repo+'/releases/download/'+tag+'/'+filename;
 if(!asset||asset.browser_download_url!==url||!/^sha256:[0-9a-f]{64}$/.test(asset.digest)||!Number.isInteger(asset.size)||asset.size<1||asset.size>16777216)throw Error('Release archive or GitHub checksum unavailable.');
 return {tag,url,size:asset.size,hash:asset.digest.slice(7)}
}
async function download(url,limit){
 const signal=AbortSignal.timeout(60000);
 for(let i=0;i<4;i++){
  const u=new URL(url);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!['api.github.com','github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname))throw Error('Untrusted release host.');
  const res=await fetch(u,{signal,redirect:'manual',headers:{'User-Agent':'atlas-journal-updater'}});
  if([301,302,303,307,308].includes(res.status)){
   await res.body?.cancel();url=new URL(res.headers.get('location'),u);continue
  }
  if(!res.ok)throw Error('GitHub returned '+res.status);
  let size=0;const chunks=[];
  for await(const buf of res.body){
   if((size+=buf.length)>limit)throw Error('Archive too large.');
   chunks.push(buf)
  }
  return Buffer.concat(chunks)
 }
 throw Error('Too many release redirects.')
}
function verified(asset,buf){
 if(buf.length!==asset.size||crypto.createHash('sha256').update(buf).digest('hex')!==asset.hash)throw Error('Release checksum mismatch.')
}
function unpack(zip,dir){
 if(process.platform!=='win32')throw Error('This updater requires Windows.');
 // ZipArchive only writes regular files to an isolated fresh directory. No user-supplied script.
 const ps=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
 const script=String.raw`
 $ErrorActionPreference='Stop'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $z=[IO.Compression.ZipFile]::OpenRead($env:ATLAS_ZIP)
 try{
  [long]$total=0
  if($z.Entries.Count -gt 512){throw 'Entry count invalid'}
  foreach($entry in $z.Entries){
   $name=$entry.FullName
   if($name -match '[\\:\x00-\x1f]' -or $name -match '(^/|(^|/)\.|[. ](/|$)|//)' -or $name -match '^(profiles|engines|runtime|archive\.json)(/|$)'){throw 'Forbidden path'}
   if($name.EndsWith('/')){continue}
   if($name -notmatch '^(?:(?:tools|trade-export|assets|docs)/(?:pob/)?)?[^/]+\.(?:html|js|cjs|css|json|md|txt|cmd|cs|lua|ps1|jpg|svg)$'){throw 'Unsupported release layout'}
   $total+=$entry.Length
   if($total -gt 67108864){throw 'Unpacked archive too large'}
   $out=[IO.Path]::GetFullPath([IO.Path]::Combine($env:ATLAS_STAGE,$name))
   if(!$out.StartsWith($env:ATLAS_STAGE+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe path'}
   [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($out))
   [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$out,$false)
  }
 }finally{$z.Dispose()}
 `;
 execFileSync(ps,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:45000,env:{...process.env,ATLAS_ZIP:zip,ATLAS_STAGE:dir}})
}
function folder(home){return path.join(home,'.atlas-updates')}
function state(home){
 const file=path.join(folder(home),'active.json');
 return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{current:null,previous:null}
}
function resolve(home,slot){
 if(slot===null)return home;
 if(!/^app-v[\d.a-z-]+-[0-9a-f]{12}$/.test(slot))throw Error('Invalid version folder.');
 const dir=path.join(folder(home),slot);
 if(fs.lstatSync(dir).isSymbolicLink()||fs.lstatSync(folder(home)).isSymbolicLink())throw Error('Invalid version path.');
 const info=JSON.parse(fs.readFileSync(path.join(dir,'version.json'),'utf8'));
 if(info.layout!==1||!parts('v'+info.version)||!slot.startsWith('app-v'+info.version+'-'))throw Error('Unsupported version.');
 return dir
}
function active(home=root){return resolve(home,state(home).current)}
function activate(home,current,previous){
 resolve(home,current);
 const file=path.join(folder(home),'active.json'),tmp=file+'.'+crypto.randomUUID()+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify({current,previous}),{flag:'wx'});
 fs.renameSync(tmp,file)
}
function rollback(home=root){
 const {current,previous}=state(home);
 if(!current)return home;
 activate(home,previous,null);
 return active(home)
}
async function upgrade(home=root,get=download,extract=unpack,localPackage){
 const current=active(home),from='v'+JSON.parse(fs.readFileSync(path.join(current,'version.json'),'utf8')).version;
 const chosen=choose(JSON.parse((await get('https://api.github.com/repos/'+repo+'/releases?per_page=30',4194304)).toString()),from);
 if(!chosen)return null;
 if(localPackage&&(!/\.zip$/i.test(localPackage)||fs.statSync(localPackage).size!==chosen.size))throw Error('Use the latest poe2-atlas-journal-windows.zip (not the portable package).');
 const body=localPackage?fs.readFileSync(localPackage):await get(chosen.url,chosen.size);
 verified(chosen,body);
 const dest=folder(home);
 fs.mkdirSync(dest,{recursive:true});
 if(fs.lstatSync(dest).isSymbolicLink())throw Error('Invalid versions directory.');
 const tmp=fs.mkdtempSync(path.join(dest,'incoming-')),zip=path.join(tmp,'release.zip');
 fs.writeFileSync(zip,body,{flag:'wx'});
 const slot='app-'+chosen.tag+'-'+crypto.randomBytes(6).toString('hex'),dir=path.join(dest,slot);
 fs.mkdirSync(dir);
 extract(zip,dir);
 resolve(home,slot);
 for(const file of ['index.html','server.cjs','home.cjs','mcp.cjs','tools/setup-pob.cjs','trade-export/manifest.json']){
  if(!fs.statSync(path.join(dir,file)).isFile())throw Error('Missing '+file)
 }
 for(const file of ['server.cjs','mcp.cjs','pob-ui.js','trade-live.js']){
  execFileSync(process.execPath,['--check',path.join(dir,file)],{windowsHide:true,timeout:12000})
 }
 if(active(home)!==current)throw Error('Another update has already finished.');
 activate(home,slot,current===home?null:path.basename(current));
 return chosen.tag
}
async function main(){
 if(process.argv[2]==='--rollback')console.log('Restored',rollback());
 else{
  const version=await upgrade(root,download,unpack,process.argv[2]);
  console.log(version?'Installed '+version+'. Close the previous server and restart the launcher.':'Already up to date.')
 }
 console.log('Active directory:',active());
 console.log('Reload the market extension from its trade-export folder after an update.')
}
if(require.main===module)main().catch(e=>{console.error('Update failed:',e.message.slice(0,200));console.error('You can also drop the latest poe2-atlas-journal-windows.zip on the update launcher. GitHub checksum verification requires a connection.');process.exitCode=1});
module.exports={active,parts,order,choose,download,verified,unpack,upgrade,rollback};

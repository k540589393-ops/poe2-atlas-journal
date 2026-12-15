'use strict';
// Optional Windows x64 setup. Download the two pinned projects directly,
// verify before extraction and compile only our own small local Lua host.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const commit='3d6df1a6600976d50131baa5698e606f31e51db5',mcp='3432c48c65cbd9351207c18a7d4d674da6478882';
const raw='https://raw.githubusercontent.com/FabricioCasali/path-of-building-2-mcp/'+mcp+'/';
const sources=[
 ['source.tar.gz','https://codeload.github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tar.gz/'+commit,'401f0895da3f179231afb3b1f0d5b7c028fcad3473a9d515ff2f2ced77e21a28'],
 ['mcp_entry.lua.original',raw+'engine/mcp_entry.lua','d637ae5ba9d67acf54da8dac4a02998ff618ffe13fdadedacbe8fb78b6a3e36c'],
 ['LICENSE.original',raw+'LICENSE','0fb9d4cc895fc903ff37a6ee662937e6f6d1e989eb4963ee7824b25e6a470ebe']
];
const target=path.resolve(require('../home.cjs'),'engines/pob26');
function driver(dir){
 const code=fs.readFileSync(path.join(dir,'mcp_entry.lua.original'),'utf8');
 const extra=fs.readFileSync(path.join(__dirname,'pob/compare.lua'),'utf8');
 if(crypto.createHash('sha256').update(code).digest('hex')!==sources[1][2]||code.split('-- Main loop').length!==2)throw Error('MCP 入口版本不符。');
 return code.replace('-- Main loop',()=>extra+'\n-- Main loop')
}
async function smoke(dir){
 const {compare,example,units}=require('../pob.cjs');
 const r=await compare({code:example,upgrade:true,life:100,fire:35},dir);
 if(r.before.map.dps!==125.35||r.after.boss.maximumHit.Fire!==1024)throw Error('基准构筑结果不符。');
 const code=example.replace('</Skill>','<Gem gemId="Metadata/Items/Gems/SupportGemControlledDestruction" variantId="ControlledDestructionSupport" nameSpec="Controlled Destruction" level="1" quality="0" enabled="true"/></Skill>').replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><Item id="1">\nRarity: RARE\nTest\nKamasan Tiara\nItem Level: 81\nSockets: S\nRune: Glacial Rune\nImplicits: 1\n{enchant}{rune}+14% to Cold Resistance\n+22 to maximum Life\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Helmet" itemId="1"/></ItemSet></Items></PathOfBuilding2>');
 const trial=await compare({code,passives:{nodes:[{id:56651},{id:38143,attribute:'dex'}],available:2},runes:[{slot:'Helm',index:1,from:'Glacial Rune',to:'Greater Resolve Rune'}],upgrade:true,supports:[{index:2,from:'Controlled Destruction',to:'Pierce II'}]},dir);
 if(trial.steps[3]?.kind!=='supports'||trial.supports?.[0]?.to!=='Pierce II')throw Error('辅助宝石替换校验失败。');
 if(trial.steps[0]?.sheet.Dex!==20||trial.steps[2]?.kind!=='upgrade'||trial.passives.left!==0)throw Error('天赋路线校验失败。');
 if(trial.steps[0].sheet.ColdResist-trial.steps[1].sheet.ColdResist!==14||trial.steps[1].sheet.Int-trial.steps[0].sheet.Int!==12)throw Error('符文试算校验失败。');
 if(!(await units(dir)).some(u=>u.name==='Chaos Zealot'&&u.actions.some(a=>a.id==='VaalZealotLightningSpark')))throw Error('未找到基准灵体动作。')
}
async function refresh(){
 const file=path.join(target,'src/mcp_entry.lua'),old=fs.readFileSync(file),next=driver(target);
 if(!old.toString().includes('function handlers.atlas_compare('))throw Error('无法识别原有驱动，保留现有文件。');
 try{
  fs.writeFileSync(file,next);
  await smoke(target)
 }catch(e){fs.writeFileSync(file,old);throw e}
 console.log('PoB2 本机适配器已更新并通过校验。')
}
async function setup(){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('目前需要 Windows x64 和 64 位 Node.js。');
 if(process.argv[2]==='--refresh')return refresh();
 if(fs.existsSync(target))throw Error('engines/pob26 已存在，请先将旧目录移走，再安装。');
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
 if(!fs.existsSync(compiler))throw Error('找不到 .NET Framework 4.x 64 位编译器。');
 const parent=path.dirname(target);
 fs.mkdirSync(parent,{recursive:true});
 const stage=fs.mkdtempSync(path.join(parent,'pob-setup-'));
 console.log('正在校验计算引擎，源包约 428 MB。');
 try{
  for(const [name,url,sha] of sources){
   const local=path.join(stage,name);
   if(process.argv[2])fs.copyFileSync(path.join(process.argv[2],name),local);
   else{
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(900000)});
    if(!r.ok)throw Error(name+' 下载失败 '+r.status);
    await pipeline(r.body,fs.createWriteStream(local,{flags:'wx'}));
   }
   const checksum=crypto.createHash('sha256');
   for await(const chunk of fs.createReadStream(local))checksum.update(chunk);
   if(checksum.digest('hex')!==sha)throw Error(name+' 校验不符，安装中止。');
  }
  execFileSync(path.join(process.env.SystemRoot,'System32/tar.exe'),['-xzf','source.tar.gz','--strip-components','1','--exclude=*/src/Assets/*','--exclude=*.dds.zst','--exclude=*.png','--exclude=*.tga','--exclude=*.exe'],{cwd:stage,windowsHide:true});
  fs.unlinkSync(path.join(stage,'source.tar.gz'));
  fs.writeFileSync(path.join(stage,'src/mcp_entry.lua'),driver(stage));
  fs.writeFileSync(path.join(stage,'src/Atlas.lua'),'arg={[0]="mcp_entry.lua"}\ndofile("mcp_entry.lua")\n');
  execFileSync(compiler,['/nologo','/platform:x64','/out:runtime/AtlasEngine.exe',path.join(__dirname,'pob/LuaHost.cs')],{cwd:stage,windowsHide:true,stdio:'inherit'});
  await smoke(stage);
  fs.renameSync(stage,target);
  console.log('PoB2 v0.26.0 已通过基准构筑校验。')
 }catch(err){console.error('安装未完成，临时文件位于 '+stage);throw err}
}
setup().catch(e=>{console.error(e.message);process.exitCode=1});

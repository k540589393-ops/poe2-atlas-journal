'use strict';
// Fixed public cn pages and exact skill slugs from a local PoE2DB index only.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const tables={
 Bind_Spectre:['束缚灵体',7],Skeletal_Cleric:['魔侍祭司',13],Elemental_Weakness:['元素要害',7],
 Pain_Offering:['苦痛奉献',5],Frost_Bomb:['寒霜爆',1],Discipline:['纪律',1],
 Summon_Infernal_Hound:['召唤炽焰猎犬',1],Demon_Magus:['恶魔术士',1],Charged_Slash:['充能挥砍',1]
};
const list=Object.freeze(['Skill_Gems','Support_Gems',...Object.keys(tables)]);
const stages=['基本','就绪回旋','投射物'];
const isSlug=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,139}$/.test(s);
const colors={gem_red:'str',gem_blue:'int',gem_green:'dex'};
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,16);
const text=x=>x.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
const cells=(row,tag)=>[...row.matchAll(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)</'+tag+'>','gi'))].map(m=>text(m[1]));
function numeric(x,low,high){
 if(!/^\d+$/.test(x)||Number(x)<low||Number(x)>high)throw Error('Invalid numeric cell');
 return Number(x)
}
function validChargedRows(rows){
 if(!rows||Object.keys(rows).length!==20)return false;
 for(let i=1;i<=20;i++){
  const row=rows[i],prev=rows[i-1];
  if(!row?.damagePct)return false;
  for(const key of ['lv','str','dex','mana']){
   const v=row[key];
   if(!Number.isInteger(v)||v<(key==='lv'&&i===1?0:1)||v>(key==='lv'?100:1000)||prev&&v<prev[key])return false
  }
  for(const key of stages){
   const v=row.damagePct[key];
   if(!Number.isInteger(v)||v<1||v>10000||prev&&v<prev.damagePct[key])return false
  }
 }
 return true
}
function validChargedFacts(facts){
 return facts?.name==='充能挥砍'&&facts.slug==='Charged_Slash'&&Array.isArray(facts.parts)&&facts.parts.length===stages.length
  &&stages.every((name,i)=>facts.parts[i]?.name===name&&Array.isArray(facts.parts[i].stats)&&facts.parts[i].stats.length>0)
}
function parseLevels(id,html){
 const [name,start]=tables[id];
 if(!html.includes('<title>'+name+' - '))throw Error('Unexpected title '+id);
 const section=html.match(/>\s*Level Effect\s*\/\d+\s*<\/h5>[\s\S]*?<table\b[^>]*>([\s\S]*?)<\/table>/i)?.[1]||'';
 const h=cells(section,'th');
 if(h[0]!=='等级'||h[1]!=='Requires 等级')throw Error('Unexpected level headers '+id);
 const keys=['等级','Requires 等级','力量','敏捷','智慧','魔力','Minion Level'];
 const fields=['tier','lv','str','dex','int','mana','minion'];
 const charged=id==='Charged_Slash';
 if(charged){
  if(new Set(h).size!==h.length||['力量','敏捷',...stages].some(key=>!h.includes(key)))throw Error('Missing or duplicate column '+id)
 }else if(!['Demon_Magus','Summon_Infernal_Hound'].includes(id)&&!h.includes('智慧'))throw Error('Missing attribute '+id);
 if(id==='Discipline'&&!h.includes('力量'))throw Error('Missing strength');
 if(['Bind_Spectre','Skeletal_Cleric','Demon_Magus','Summon_Infernal_Hound','Pain_Offering'].includes(id)&&!h.includes('Minion Level'))throw Error('Missing minion level');
 if(!['Demon_Magus','Summon_Infernal_Hound','Discipline'].includes(id)&&!h.includes('魔力'))throw Error('Missing mana');
 const data={};let expected=start;
 for(const [,row] of section.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const vals=cells(row,'td');if(!vals.length)continue;
  const n=numeric(vals[0],1,100);if(n>20)break;
  if(n!==expected++||h.length!==vals.length)throw Error('Incomplete table '+id);
  const record={};
  for(let k=1;k<keys.length;k++){
   const col=h.indexOf(keys[k]);if(col<0)continue;
   const val=numeric(vals[col],0,k===1?100:1000);
   if(k<5&&data[n-1]?.[fields[k]]>val)throw Error('Inconsistent requirements');
   record[fields[k]]=val
  }
  if(charged){
   record.damagePct={};
   for(const key of stages){
    const value=vals[h.indexOf(key)];
    if(!value.endsWith('%'))throw Error('Missing percentage '+key);
    record.damagePct[key]=numeric(value.slice(0,-1),1,10000)
   }
  }
  data[n]=record
 }
 if(!data[20]||!data[start])throw Error('Missing levels '+id);
 if(charged&&!validChargedRows(data))throw Error('Inconsistent level data '+id);
 return {name,slug:id,rows:data}
}
function parseIndex(id,html){
 if(!html.includes('<title>'+(id==='Support_Gems'?'辅助宝石':'技能宝石')+' - '))throw Error('Unexpected index '+id);
 const out={};
 const matches=html.matchAll(/<a class="(gemitem|gem_red|gem_blue|gem_green|gem_white)"[^>]*?\bhref="\/cn\/([a-zA-Z0-9_%-]+)">([^<>]+)<\/a>/g);
 for(const [,cl,slug,raw] of matches){
  const name=raw.trim();
  if(!/[\u3400-\u9fff]/.test(name)||!/^[\u3400-\u9fffA-Za-z0-9 ，·：-]{1,70}$/.test(name)||!isSlug(slug))continue;
  if(!out[name]||colors[cl])out[name]={slug,attr:colors[cl]||''}
 }
 if(Object.keys(out).length<(id==='Skill_Gems'?400:600))throw Error('Incomplete '+id);
 return Object.fromEntries(Object.entries(out).sort(([a],[b])=>a<b?-1:1))
}
function snapshot(pages){
 const {parseSkillFacts}=require('./skill-facts.cjs');
 const active=parseIndex('Skill_Gems',pages.Skill_Gems),supports=parseIndex('Support_Gems',pages.Support_Gems);
 if(supports['焚躯烈焰 III']?.slug!=='Searing_Flame_III'||supports['肉盾 II']?.attr!=='str'||active['束缚灵体']?.slug!=='Bind_Spectre'||active['充能挥砍']?.slug!=='Charged_Slash')throw Error('Unexpected gem identity');
 const skills=Object.fromEntries(Object.keys(tables).map(id=>{
  const skill=parseLevels(id,pages[id]);
  try{skill.facts=parseSkillFacts(pages[id],skill.name,id)}
  catch(err){
   if(id==='Charged_Slash')throw err;
   skill.facts=null
  }
  if(id==='Charged_Slash'&&!validChargedFacts(skill.facts))throw Error('Incomplete skill facts '+id);
  return [skill.name,skill]
 }));
 const content={active,supports,skills};
 return {...content,revision:hash(content),checked:Date.now()}
}
const maxBytes=10*1024*1024;
async function readPage(id){
 if(!list.includes(id))throw Error('Unknown page');
 return fetchPage(id)
}
async function readSkillPage(slug,db=require('./poe2db.js')){
 if(!isSlug(slug)||!Object.values(db?.active||{}).some(item=>item?.slug===slug))throw Error('Unknown skill');
 return fetchPage(slug)
}
async function fetchPage(id){
 if(!isSlug(id))throw Error('Invalid page');
 const url='https://poe2db.tw/cn/'+id;
 if(process.platform==='win32'){
  // Windows uses its configured network proxy. No page content is interpreted.
  const script="$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $w=Invoke-WebRequest -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 16 -Uri '"+url+"'; $s=[Console]::OpenStandardOutput(); $s.Write($w.RawContentStream.ToArray(),0,$w.RawContentStream.Length)";
  return await new Promise((resolve,reject)=>cp.execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:20000,maxBuffer:maxBytes,encoding:'utf8'},(err,out)=>err?reject(Error('Cannot fetch '+id)):resolve(out)))
 }
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(16000)});
 if(!res.ok)throw Error('Cannot fetch '+id);
 const chunks=[];let bytes=0;
 for await(const part of res.body){bytes+=part.byteLength;if(bytes>maxBytes)throw Error('Oversize');chunks.push(part)}
 return Buffer.concat(chunks).toString('utf8')
}
async function gather(read=readPage){
 const pages={},queue=list.slice();
 async function worker(){while(queue.length){const id=queue.shift();pages[id]=await read(id)}}
 await Promise.all([worker(),worker()]);
 return snapshot(pages)
}
function attach(dir,store,reader=readPage){
 const file=path.join(dir,'poe2db-cache.json');
 function valid(d){
  const charged=d?.skills?.['充能挥砍'];
  return d?.revision===hash({active:d?.active,supports:d?.supports,skills:d?.skills})&&Number.isFinite(d.checked)&&d.checked>store.checked
   &&d.active?.['充能挥砍']?.slug==='Charged_Slash'&&validChargedFacts(charged?.facts)&&validChargedRows(charged.rows)
   &&Object.entries(tables).every(([id,[k]])=>d.skills[k]?.slug===id&&d.skills[k]?.name===k&&d.skills[k]?.rows?.[20])
 }
 if(fs.existsSync(file))try{const d=JSON.parse(fs.readFileSync(file,'utf8'));if(valid(d))Object.assign(store,d)}catch{}
 let busy,last=0;
 async function update(){
  if(busy)return busy;
  if(Date.now()-last<60000)return {error:'刚刚已请求过编年史，请稍后再试。'};
  last=Date.now();
  busy=(async()=>{
   const next=await gather(reader);
   if(!valid(next))throw Error('Invalid snapshot');
   for(const name of ['active','supports'])if(Object.keys(next[name]).length<Object.keys(store[name]).length*.95)throw Error('Incomplete index');
   const tmp=file+'.'+process.pid+'.tmp';
   fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});
   fs.renameSync(tmp,file);
   Object.assign(store,next);
   return store
  })();
  try{return await busy}finally{busy=null}
 }
 return {update}
}
module.exports={tables,list,parseIndex,parseLevels,snapshot,attach,gather,readPage,readSkillPage};
if(require.main===module){
 gather().then(d=>{
  const dir=path.join(require('./home.cjs'),'profiles');fs.mkdirSync(dir,{recursive:true});
  const target=path.join(dir,'poe2db-cache.json');
  fs.writeFileSync(target+'.tmp',JSON.stringify(d));fs.renameSync(target+'.tmp',target);
  console.log('PoE2DB',d.revision,'重启本机服务后载入')
 }).catch(e=>{console.error(e.message);process.exitCode=1})
}

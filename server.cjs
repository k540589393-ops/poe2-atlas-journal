'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const host='127.0.0.1',port=Number(process.env.ATLAS_LOCAL_PORT)||18643,origin='http://'+host+':'+port;
const dir=__dirname;
const base='https://www.wegame.com.cn/api/v1/wegame.pallas.poe2.Profile/';
const str=v=>String(v??'').replace(/\[([^|\]]+\|)?([^\]]+)\]/g,'$2').replace(/[<>&"']/g,x=>'&#'+x.charCodeAt()+';');
const fmt=arr=>(arr||[]).map(p=>str(p.name)+' '+str(p.values?.[0]?.[0])).filter(x=>!x.includes('{')).join(' · ');
const digest=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,20);
function img(url){return /^https:\/\/poecdn\.game\.qq\.com\/gen\/image\/[a-zA-Z0-9_./%-]+$/.test(url)?url:''}
async function fetchProfile(ep,id,code){
 const body={share_code:code,area:0,from_src:'poe2_helper'};
 if(id)Object.assign(body,{role_id:id,openid:''});
 const res=await fetch(base+ep,{method:'POST',signal:AbortSignal.timeout(10000),redirect:'error',headers:{'Content-Type':'application/json',Referer:'https://www.wegame.com.cn/helper/poe2/'},body:JSON.stringify(body)});
 if(!res.ok)throw Error('WeGame '+res.status);
 const data=await res.json();if(data.result?.error_code!=0)throw Error('Unavailable share');
 return data;
}
async function read(code,expected,forEngine=false){
 const {role}=await fetchProfile('GetRoleInfo',null,code);
 if(!role?.role_id||!role.name||(expected&&str(role.name)!==expected)||!(+role.level>0))throw Error('Unknown character');
 const tree=fetchProfile('GetTalentTree',role.role_id,code).catch(()=>null);
 const [a,{equipments:gear},{skills},talents,jewels]=await Promise.all([...['GetPanelAttr','GetEquipments','GetSkills'].map(ep=>fetchProfile(ep,role.role_id,code)),
  require('./wegame-talents.cjs').readTalents(()=>tree,role,code),fetchProfile('GetJewels',role.role_id,code).catch(e=>{if(forEngine)throw e;return null})]);
 const p={talents,hero:str(role.name),role:str(role.class_name),league:str(gear?.[0]?.league||skills?.[0]?.league),level:+role.level,life:+a.life,es:+a.energy_shield,mana:+a.mana,spirit:+a.spirit,str:+a.strength,dex:+a.dexterity,int:+a.intelligence,res:['fire','cold','lightning','chaos'].map(x=>+a[x+'_resistance']),def:[a.estimated_physical_damage_reduction,a.estimated_evasion_chance,a.block_chance].map(Number)};
 if(!p.life||!Array.isArray(gear)||!Array.isArray(skills)||![p.level,p.life,p.es,p.mana,p.spirit,p.str,p.dex,p.int,...p.res,...p.def].every(Number.isFinite))throw Error('Incomplete profile');
 p.gear=gear.map(g=>({slot:str(g.inventoryId),kind:str(g.properties?.[0]?.name),name:str(g.name||g.typeLine),base:str(g.typeLine),req:fmt(g.requirements),props:fmt(g.properties),mods:Object.keys(g).sort().filter(k=>k.endsWith('Mods')).flatMap(k=>g[k].map(m=>str(m.description||m))).filter(m=>!m.includes('羁绊')),runes:g.socketedItems?.map(s=>str(s.typeLine))||[],src:img(g.icon)})).sort((a,b)=>(a.slot+a.name).localeCompare(b.slot+b.name));
 p.skills=skills.map(g=>({name:str(g.baseType),level:str(g.properties?.find(o=>o.name==='等级')?.values?.[0]?.[0]),req:fmt(g.requirements),count:g.sockets?.length||0,supports:g.socketedItems?.map(s=>str(s.baseType))||[],src:img(g.gemSkill||g.icon)})).sort((a,b)=>a.name.localeCompare(b.name));
 require('./loadout.cjs').attach(p,gear,skills,jewels?.jewel_data,str,fmt,(await tree)?.talent_tree?.jewel_data);
 const rev=(await tree)?.talent_tree?.tree_version;
 if(p.talents&&typeof rev==='string'&&/^[0-9._]{1,14}$/.test(rev))p.talents.version=rev;
 if(forEngine)return {profile:p,source:require('./wegame-pob.cjs').bundle(role,gear,skills,(await tree)?.talent_tree,jewels.jewel_data)};
 return p;
}
const storeDir=path.join(require('./home.cjs'),'profiles');
fs.mkdirSync(storeDir,{recursive:true});
const profiles=new Map();
function loadCard(id,key,db,expected){
 const archive=fs.existsSync(db)?JSON.parse(fs.readFileSync(db,'utf8')):{history:[]};
 return {id,key,db,expected:expected||archive.profile?.hero,archive,lastTry:0,failed:false,flight:null}
}

for(const file of fs.readdirSync(storeDir).filter(x=>/^[a-f0-9]{20}\.json$/.test(x))){
 const f=path.join(storeDir,file),id=file.slice(0,-5),key=JSON.parse(fs.readFileSync(f,'utf8')).share;
 if(key&&id===digest(key))profiles.set(id,loadCard(id,key,f))
}
async function sync(card){
 card.lastTry=Date.now();
 const {archive,db}=card;
 try{
  const p=await read(card.key,card.expected);
  if(!p.talents&&archive.profile?.talents)p.talents={...archive.profile.talents,stale:true};
  const hash=digest(p),now=Date.now();
  const next={...archive,checked:now};if(card.id!=='main')next.share=card.key;
  if(archive.hash!==hash){
   const {gear,skills,talents,jewels,...summary}=p,prev=archive.profile;
   let changes=[];
   if(prev){
    if(digest(prev.jewels??null)!==digest(jewels??null))changes.push('珠宝资料已变化');
    if(digest(prev.talents||null)!==digest(talents))changes.push(talents?.stale?'天赋暂未同步':'天赋已更新');
    if(p.level!==prev.level)changes.push('升到 '+p.level+' 级');
    const diff=(a,b)=>a.filter(g=>!b.some(o=>digest(o)===digest(g))).map(o=>o.name);
    const eq=diff(gear,prev.gear),sk=diff(skills,prev.skills);
    if(eq.length)changes.push('装备变更 · '+eq.join('、'));
    if(sk.length)changes.push('技能变更 · '+sk.join('、'));
   }
   Object.assign(next,{hash,profile:p,changed:now,history:[...archive.history,{...summary,when:now,note:prev?(changes.join('。')||'角色面板有变动。'):'首次从 WeGame 同步。'}]});
  }
  fs.writeFileSync(db+'.tmp',JSON.stringify(next));fs.renameSync(db+'.tmp',db);card.archive=next;card.expected=p.hero;card.failed=false;
 }catch(e){card.failed=true;console.warn('Profile not refreshed:',e.message)}
}
async function poll(card,force){
 if(!card.flight&&Date.now()-card.lastTry>(force?5000:13500))card.flight=sync(card).finally(()=>{card.flight=null});
 if(card.flight)await card.flight;
}
function visible(card){const {share,...data}=card.archive;return {...data,failed:card.failed,id:card.id,dbRevision:dbStore.revision}}
let registering=false;
const dbStore=require('./poe2db.js');
const dbUpdate=require('./update-poe2db.cjs').attach(storeDir,dbStore);
const aiConfig=require('./ai-settings.cjs');
const files=new Set(['/witch-ui.js','/pob-ui.js','/trade-live.js','/passive-tree.js','/passive-core.js','/transition-core.js','/build-kit.js','/build-ui.js','/talents-ui.js','/build.css','/trade-export/weapon-panel.js','/market-core.js','/market-ui.js','/dps.js','/guide-import.js','/market-ui.css','/dps.css','/guide-import.css','/poe2db.js','/db-ui.js','/db-ui.css','/api-url.js','/ai-settings.js','/ai-settings.css','/','/index.html','/live.js','/rules.js','/demo.js','/assets/atlas.svg','/app.js','/site.css']);
files.add('/squire-ui.js');
files.add('/squire-joint-ui.js');
files.add('/squire-combat-ui.js');
files.add('/staff-ui.js');
files.add('/squire.css');
files.add('/campaign.js');
const mime={'.svg':'image/svg+xml','.css':'text/css','.js':'text/javascript','.html':'text/html','.jpg':'image/jpeg','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Atlas-Version',require('./version.json').version);res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' https://poecdn.game.qq.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
 const reject=n=>{res.writeHead(n);res.end()};
 if(req.headers.host!==host+':'+port||(req.headers.origin&&req.headers.origin!==origin))return reject(403);
 const u=req.url==='/index.html?demo=1'?'/':/^\/\?(?:bd=[a-f0-9]{20}|demo=1)$/.test(req.url)?'/':req.url;
 const json=data=>{res.setHeader('Content-Type','application/json;charset=utf-8');res.end(JSON.stringify(data))};
 const fromWeGame=u.match(/^\/api\/pob\/wegame\/(main|[a-f0-9]{20})$/);
 if(fromWeGame){
  if(req.method!=='POST')return reject(405);
  if(req.headers.origin!==origin||req.headers['x-journal']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  const card=profiles.get(fromWeGame[1]);if(!card)return reject(404);
  try{
   let body='';for await(const chunk of req){body+=chunk;if(body.length>256)return reject(413)}
   const input=JSON.parse(body);
   const result=await require('./wegame-pob.cjs').fromCard(card,input.hash,read,digest);
   card.importedCode=digest([result.code,result.hash]);
   card.pobGroups=result.groups;
   card.pobRunes=result.runeMenu;
   card.pobSupports=null;
   card.lastPob=null;
   return json(result)
  }catch(e){return json({error:e.publicMessage||'读取 WeGame 角色或珠宝失败，请确认分享可用，再同步角色。'})}
 }
 if(u==='/api/pob/engines'||u==='/api/pob/units'||u.startsWith('/api/pob/units?engineVersion=')){
  if(req.method!=='GET')return reject(405);
  if(req.headers['x-journal']!=='1')return reject(403);
  if(u==='/api/pob/engines')return json(require('./pob28.cjs').available());
  try{return json({units:await require('./pob.cjs').units(undefined,u.split('?engineVersion=')[1])})}
  catch(e){return json({error:e.publicMessage||'引擎目录暂不可用。'})}
 }
 const witchRoute=u.match(/^\/api\/pob\/witch\/(main|[a-f0-9]{20})$/);
 if(witchRoute){
  if(req.headers['x-journal']!=='1')return reject(403);
  const card=profiles.get(witchRoute[1]);if(!card)return reject(404);
  const lab=require('./witch-lab.cjs'),log=lab.journal(storeDir,card.id);
  try{
   const list=()=>log.list(card.archive.hash);
   if(req.method==='GET')return json({reports:list()});
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
   let body='';req.setEncoding('utf8');
   for await(const chunk of req){body+=chunk;if(body.length>700000)return reject(413)}
   const input=JSON.parse(body);
   if(input.op==='sample'){
    log.sample(input.id,input.rowId,input.duration,input.casts,input.triggers);
   }else if(input.op==='timing'){
    log.record(input.id,input.rowId,input.boss,input.baseline,input.trial);
   }else{
    if(input.op!=='study')return reject(400);
    const active=()=>!res.destroyed&&profiles.get(card.id)===card&&input.settingsRevision===aiConfig.getSettings().revision;
    const previous=list().filter(r=>r.current&&(input.kind==='trigger'?r.kind==='trigger':r.group===input.group)&&r.weaponSet===input.weaponSet&&r.unit?.action===input.minion?.action&&r.unit?.id===input.minion?.id);
    const report=await lab.study(card,input,digest,{active,previous});
    if(!active()||card.archive.hash!==input.hash)return json({error:'角色或接口已经变化，结果已丢弃。'});
    log.add({...report,provider:aiConfig.getSettings().mode},input.hash)
   }
   return json({reports:list()})
  }catch(e){return json({error:e.publicMessage||'研究未完成。请核对 AI 接口、计算组件和本地记录。'})}
 }
 const suggest=u.match(/^\/api\/pob\/plan\/(main|[a-f0-9]{20})$/);
 if(suggest){
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-journal']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  const card=profiles.get(suggest[1]);if(!card)return reject(404);
  try{
   let body='';req.setEncoding('utf8');
   for await(const chunk of req){body+=chunk;if(body.length>700000)return reject(413)}
   const input=JSON.parse(body);
   if(input.experiment!==undefined){
    const active=()=>!res.destroyed&&input.settingsRevision===aiConfig.getSettings().revision;
    return json(await require('./pob-research.cjs').research(card,input,digest,{active}))
   }
   if(body.length>64000)return reject(413);
   return json(await require('./pob-plan.cjs').suggest(card,input))
  }catch(e){return json({error:e.publicMessage||'联合规划未完成，请检查模型接口或手动试算。'})}
 }
 if(u==='/api/pob/compare'||u==='/api/pob/supports'){
  if(req.method!=='POST')return reject(405);
  if(req.headers.origin!==origin||req.headers['x-journal']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  try{
   let body='';req.setEncoding('utf8');
   for await(const chunk of req){body+=chunk;if(body.length>700000)return reject(413)}
   const {source,gearKey,gearKeys,autoRunes,...args}=JSON.parse(body);
   if(autoRunes!==undefined&&(u!=='/api/pob/compare'||!source))return json({error:'自动补抗需要当前 WeGame 角色的转换记录。'});
   const card=source?profiles.get(source.id):null;
   const current=()=>card&&!card.failed&&card.archive.hash===source.hash&&card.importedCode===digest([args.code,source.hash]);
   if((source||args.checkRewards)&&!current())return json({error:'当前角色与转换记录不符，请重新生成构筑。'});
   if(u==='/api/pob/supports'){
    const menu=await require('./pob.cjs').supportMenu(args,undefined,card?.archive.profile);
    if(source){
     if(!current())return json({error:'角色已变化，辅助目录已丢弃。'});
     const engineVersion=require('./pob28.cjs').version(args.engineVersion);
     const key=digest([card.importedCode,menu,args.minion,engineVersion,args.disabledAuras]);
     card.pobSupports={key,menu,engineVersion,disabledAuras:args.disabledAuras,imported:card.importedCode,minion:args.minion};
     return json({...menu,key})
    }
    return json(menu)
   }
   if(gearKey!==undefined&&(!source||typeof gearKey!=='string'||!gearKey))return json({error:'市集换装需要从当前 WeGame 角色生成构筑。'});
   if(gearKeys!==undefined&&(!source||gearKey!==undefined))return json({error:'多套对比需要同一份 WeGame 构筑和本轮联查结果。'});
   if(source&&args.runes!==undefined)require('./pob-runes.cjs').plan(args.runes,card.pobRunes||{sockets:[],options:[]});
   const gear=gearKey?require('./pob-gear.cjs').recall(card,gearKey):null;
   let calculate=require('./pob.cjs').compare;
   if(autoRunes!==undefined){
    const list=gearKeys??(gearKey?[gearKey]:[]);
    if(!Array.isArray(list)||list.length>3)return json({error:'请核对市集组合。'});
    const menu=card.pobRunes,offers=list.map(k=>require('./pob-gear.cjs').recall(card,k));
    const same=()=>current()&&card.pobRunes===menu&&list.every((k,i)=>require('./pob-gear.cjs').recall(card,k)===offers[i]);
    calculate=require('./pob-rune-trial.cjs').create(autoRunes,{menu,current:same,
     replacing:offers.flatMap(b=>b.items.map(x=>x.slot))})
   }
   const result=gearKeys!==undefined?await require('./pob-tiers.cjs').compare(card,gearKeys,args,current,calculate):
    await calculate(args,undefined,card?.archive.profile,card?.pobGroups,gear);
   if(source){
    if(gear)require('./pob-gear.cjs').recall(card,gearKey);
    if(!current())return json({error:'角色已变化，结果已丢弃。'});
    const data=require('./wegame-pob.cjs').evidence(result,card.archive.profile,card.pobGroups.find(g=>g.index===(result.audit28?.inputGroup??result.before.map.group)));
    const tickets=gearKeys||(gearKey?[gearKey]:[]);
    card.lastPob={data,hash:source.hash,tickets,key:digest([source.hash,tickets,data])};
    result.evidenceKey=card.lastPob.key
   }
   return json(result)
  }catch(e){return json({error:e.publicMessage||'试算请求格式错误。'})}
 }
 if(['/api/ai-settings','/api/ai-settings/test','/api/ai-settings/models','/api/ai-settings/usage','/api/poe2db'].includes(u)){
  if(req.headers['x-journal']!=='1')return reject(403);
  if(req.method==='GET'){
   if(u==='/api/poe2db')return json(dbStore);
   if(u==='/api/ai-settings')return json(aiConfig.getSettings());
   if(u==='/api/ai-settings/usage')return json(aiConfig.usage());
   return reject(405)
  }
  if(req.method!=='POST'||u==='/api/ai-settings/usage')return reject(405);
  if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  try{
   let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>10000)return reject(413)}
   const input=JSON.parse(body||'{}');
   if(!input||typeof input!=='object'||Array.isArray(input))return reject(400);
   if(u==='/api/poe2db')return json(await dbUpdate.update());
   if(u==='/api/ai-settings/models')return json(await aiConfig.models(input));
   return json(await (u.endsWith('/test')?aiConfig.testSettings(input):aiConfig.applySettings(input)))
  }catch{return json({error:u==='/api/poe2db'?'编年史连接失败或数据校验未通过，继续使用原有资料。':'请求未完成，请核对设置并重试。'})}
 }
 const knight=u.match(/^\/api\/squire\/(main|[a-f0-9]{20})$/);
 if(knight){
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-journal']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  const card=profiles.get(knight[1]);if(!card)return reject(404);
  try{
   let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>192000)return reject(413)}
   const input=JSON.parse(body);
   if(card.failed||!card.archive.profile||input.hash!==card.archive.hash)return json({error:'角色已变化或尚未同步，请先更新。'});
   if(input.kit){
    const verify=input.pobKey?()=>require('./wegame-pob.cjs').checkedEvidence(card,input.pobKey):undefined;
    const result=await require('./squire-joint.cjs').fromWeb(card.archive.profile,input,verify);
    return json(card.archive.hash===input.hash&&!card.failed?result:{error:'试穿中角色发生变化，请重新同步。'})
   }
   return json(require('./squire.cjs').report(card.archive.profile,input))
  }catch(e){return json({error:e.publicMessage||'请核对侍从和市集参数。'})}
 }
 const multi=u.match(/^\/api\/trade-live\/(main|[a-f0-9]{20})$/);
 if(multi){
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-journal']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  const card=profiles.get(multi[1]);if(!card)return reject(404);
  try{
   let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>320000)return reject(413)}
   const input=JSON.parse(body);
   if(!input||input.settingsRevision!==aiConfig.getSettings().revision)return json({error:'接口已变化，请刷新。'});
   const result=await require('./trade-live.cjs').live(card,input);
   if(card.archive.hash===input.hash&&result.items)require('./pob-gear.cjs').remember(card,result,input.hash);
   return json(card.archive.hash===input.hash?result:{error:'角色已变化，已丢弃旧方案。'})
  }catch(e){return json({error:e.publicMessage||'联查失败，请检查 API 设置或刷新角色。'})}
 }
 const api=u.match(/^\/api\/advice\/(main|[a-f0-9]{20})$/);
 if(api){
  if(req.method!=='POST')return reject(405);
  if((req.headers.origin&&req.headers.origin!==origin)||req.headers['x-journal']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return reject(403);
  const card=profiles.get(api[1]);if(!card)return reject(404);
  if(!card.archive.profile||card.failed)return json({error:'请先成功同步当前构筑。'});
  try{
   let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>192000)return reject(413)}
   const input=JSON.parse(body);
   if(input.dbRevision&&input.dbRevision!==dbStore.revision)return json({error:'编年史资料已更新，请刷新页面后再分析。'});
   const settings=aiConfig.getSettings();
   if((input.settingsRevision||settings.source==='local')&&input.settingsRevision!==settings.revision)return json({error:'AI 接口设置已改变，请刷新页面核对。'});
   if(input.hash!==card.archive.hash)return json({error:'角色资料已更新，请同步后再试。'});
   const proof=require('./wegame-pob.cjs').checkedEvidence(card,input.pobKey);
   return json(await require('./ai.cjs').advise(card.archive,input,storeDir,proof,
    proof?()=>require('./wegame-pob.cjs').checkedEvidence(card,input.pobKey):undefined))
  }catch(e){return json({error:e.publicMessage||'分析请求未完成，请检查本机服务。'})}
 }
 if(u==='/profiles'&&req.method==='POST'){
  if(req.headers.origin!==origin||req.headers['x-journal']!=='1')return reject(403);
  try{
   let body='';for await(const chunk of req){body+=chunk;if(body.length>1500)return reject(413)}
   const {link}=JSON.parse(body);
   const key=typeof link==='string'&&link.trim().match(/^https:\/\/www\.wegame\.com\.cn\/helper\/poe2\/#\/share\/([A-Za-z0-9_-]{20,256})$/)?.[1];
   if(!key)return json({error:'请粘贴完整的 WeGame 流放之路 2 分享链接。'});
   const id=digest(key);
   if(profiles.has(id))return json({id});
   if(registering)return json({error:'已有构筑正在读取，请稍后再试。'});
   registering=true;
   try{
    const card=loadCard(id,key,path.join(storeDir,id+'.json'));
    await poll(card,true);
    if(!card.archive.profile||card.failed)return json({error:'未能读取该角色，请确认分享有效、装备可见，稍后重试。'});
    profiles.set(id,card);return json({id});
   }finally{registering=false}
  }catch{return reject(400)}
 }
 if(req.method!=='GET')return reject(405);
 if(u==='/profiles'){
  if(req.headers['x-journal']!=='1')return reject(403);
  return json([...profiles.values()].map(c=>({id:c.id,hero:c.archive.profile?.hero||c.expected,level:c.archive.profile?.level,league:c.archive.profile?.league})))
 }
 const route=u.match(/^\/(sync|cached)(?:\/([a-f0-9]{20}|main))?(\?force=1)?$/);
 if(route){
  if(req.headers['x-journal']!=='1')return reject(403);
  const card=profiles.get(route[2]||'main');if(!card)return reject(404);
  if(route[1]==='sync')await poll(card,!!route[3]);
  return json(visible(card))
 }
 if(u==='/health'){if(/^[a-f0-9]{24}$/.test(process.env.ATLAS_INSTANCE||''))res.setHeader('X-Atlas-Instance',process.env.ATLAS_INSTANCE);res.setHeader('Content-Type','text/plain');return res.end('atlas-journal-v2')}
 if(!files.has(u))return reject(404);
 const f=path.join(dir,u==='/'?'index.html':u);
 if(!fs.existsSync(f))return reject(404);
 res.setHeader('Content-Type',mime[path.extname(f)]);fs.createReadStream(f).pipe(res);
});
function launch(){if(process.argv.includes('--open'))require('child_process').spawn('explorer.exe',[origin+'/'],{detached:true,stdio:'ignore',windowsHide:true}).unref()}
server.on('error',async e=>{if(e.code==='EADDRINUSE'){try{const r=await fetch(origin+'/health',{signal:AbortSignal.timeout(2000)});if(process.env.ATLAS_INSTANCE&&r.headers.get('x-atlas-instance')===process.env.ATLAS_INSTANCE)launch();else{console.error('Port in use. Please reopen Atlas Journal.');process.exitCode=1}}catch{}}else console.error(e.message)});
server.listen(port,host,launch);

'use strict';
// Search/fetch adapted from Exiled Exchange 2 pathofexile-trade.ts (MIT).
// Only the game's own origin handles authentication. Project a minimal result
// before responding. Never read account IDs, seller data, cookies or tokens.
(()=>{
 const leagues=['瓦尔克拉斯征服者','瓦尔克拉斯征服者（专家）','永久','永久（专家）'];
 const allowed=['exalted','chaos','divine'];
 let waiting=false,next=0;
 const fmt=values=>(Array.isArray(values)?values:[]).map(x=>[x.name,(x.values||[]).map(v=>v[0]).join(', ')].join(' ')).join(' · ');
 // EE2 TradePropType and FetchResultExtended. Do not copy extended.mods,
 // hashes or the raw item into a message to the journal.
 const fields={9:'physical',10:'elemental',11:'chaos',12:'crit',13:'speed'};
 const colours={4:'fire',5:'cold',6:'lightning'};
 function metrics(item){
  const lines={},elementTypes=[];
  for(const p of item.properties||[]){
   if(!Object.hasOwn(fields,p.type))continue;
   const key=fields[p.type];
   (lines[key]??=[]).push(...(p.values||[]).map(x=>String(x?.[0]??'').slice(0,80)))
   if(key==='elemental')for(const x of p.values||[])elementTypes.push(Object.hasOwn(colours,x?.[1])?colours[x[1]]:null)
  }
  const listed={};
  for(const k of ['dps','pdps','edps'])if(Number.isFinite(item.extended?.[k]))listed[k]=item.extended[k];
  if(!Object.keys(lines).length&&!Object.keys(listed).length)return;
  const weapon={lines,listed};
  if(elementTypes.length)weapon.elementTypes=elementTypes;
  if(Array.isArray(item.sockets))weapon.sockets=item.sockets.length;
  return weapon
 }
 async function project(item){
  const parts=['enchantMods','runeMods','implicitMods','fracturedMods','explicitMods','craftedMods','desecratedMods','mutatedMods'].map(key=>Array.isArray(item[key])?item[key]:[]);
  const mods=parts.flat().map(x=>typeof x==='string'?x:x?.description).filter(Boolean);
  const data={name:item.name,base:item.baseType||item.typeLine,props:fmt(item.properties),req:fmt(item.requirements),mods,weapon:metrics(item)};
  const quality=(item.properties||[]).find(p=>p.type===6);
  const q=quality?String(quality.values?.[0]?.[0]).match(/^\+?(\d+)%$/)?.[1]:'0';
  const rarity=item.frameType??({Normal:0,Magic:1,Rare:2,Unique:3,普通:0,魔法:1,稀有:2,传奇:3})[item.rarity];
  // Some weapons are not eligible for PoB translation. Keep their modifier
  // sources separate without making them eligible or exporting the raw item.
  if(data.weapon){
   data.weapon.counts=parts.map(a=>a.length);
   if(Number.isInteger(rarity))data.weapon.rarity=rarity;
   if(Number.isInteger(item.ilvl))data.weapon.ilvl=item.ilvl;
   if(item.identified===false)data.weapon.unidentified=true;
   if(item.corrupted||item.doubleCorrupted)data.weapon.corrupted=true;
   if(item.mirrored||item.duplicated)data.weapon.mirrored=true;
   if(item.sanctified)data.weapon.sanctified=true
  }
  if(q&&Number.isInteger(rarity)&&Number.isInteger(item.ilvl)&&item.identified!==false&&!item.grantedSkills?.length&&!item.doubleCorrupted&&!item.sanctified)
   data.material={counts:parts.map(a=>a.length),quality:Number(q),ilvl:item.ilvl,rarity,corrupted:!!item.corrupted};
  const bytes=new TextEncoder().encode(JSON.stringify([data,item.corrupted,item.doubleCorrupted,item.identified,item.ilvl,item.sockets,item.socketedItems?.map(x=>x.baseType)]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  data.fingerprint=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  return data
 }
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function request(path,query){
  if(Date.now()<next)await delay(next-Date.now());
  next=Date.now()+2100;
  const res=await fetch('https://poe.game.qq.com/api/trade2/'+path,{credentials:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(14000),...(query?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,sort:{price:'asc'}})}:{})});
  if([401,403].includes(res.status))throw Error('请在官方市集完成登录或验证后重试。');
  if(res.status===429){
   const sec=Math.max(10,Number(res.headers.get('Retry-After'))||60);
   next=Date.now()+sec*1000;throw Error('市集限流，已停止查询。请至少等待 '+sec+' 秒。')
  }
  if(!res.ok)throw Error('国服市集响应 '+res.status+'，未生成推荐。');
  const data=await res.json();
  if(data.error||!Array.isArray(data.result))throw Error('市集返回格式异常，请核对登录与区服。');
  return data
 }
 async function search({league,queries}){
  if(!leagues.includes(league)||!Array.isArray(queries)||!queries.length||queries.length>9)throw Error('区服或查询数量无效。');
  if(next-Date.now()>5000)throw Error('市集限流冷却中，请稍后再试。');
  const batches=[];
  if(queries.some(q=>q?.recheck)){
   if(queries.length>3||queries.some(q=>q?.recheck!==true||!/^[\w-]{1,128}$/.test(q.queryId||'')||!/^[\w-]{6,160}$/.test(q.listing||'')||!allowed.includes(q.currency)||!Number.isFinite(q.price)||q.price<=0))throw Error('复核参数错误。');
   for(const {listing,queryId,currency,price,fingerprint} of queries){
    if(fingerprint!==undefined&&!/^[a-f0-9]{64}$/.test(fingerprint))throw Error('物品校验码无效，请重新查询。');
    const rows=await request('fetch/'+listing+'?query='+queryId);
    if(rows.result.length>1)throw Error('市集复核返回了多个挂单，暂时无法确认库存。');
    const row=rows.result.find(x=>x?.id===listing);
    if(!row&&rows.result.some(Boolean))throw Error('市集返回了其他挂单，暂时无法核实原价。');
    const offer=row?.listing?.price;
    if(row&&!row.gone&&(!row.item||!offer||!Number.isFinite(offer.amount)))throw Error('市集挂单信息不完整，暂时无法核实原价。');
    const reason=!row||row.gone?'gone':offer.currency!==currency||offer.amount!==price?'price':
     fingerprint&&(await project(row.item)).fingerprint!==fingerprint?'item':null;
    batches.push({listing,queryId,available:!reason,reason,checked:!!fingerprint})
   }
   return {batches}
  }
  for(const {query,currency,price,panelMin} of queries){
   const filter=query?.filters?.trade_filters?.filters?.price;
   if(query?.status?.option!=='securable'||!allowed.includes(currency)||filter?.option!==currency||filter.max!==price||!Number.isInteger(price)||price<1||JSON.stringify(query).length>2500)throw Error('市集查询校验失败。');
   const data=await request('search/poe2/'+encodeURIComponent(league),query);
   if(!/^[\w-]{1,128}$/.test(data.id||''))throw Error('官方搜索没有返回有效编号。');
   const ids=[...new Set(data.result.filter(id=>typeof id==='string'&&/^[\w-]{6,160}$/.test(id)))].slice(0,16);
   if(!ids.length&&(data.result.length||data.total!==0))throw Error('无法确认市集是否缺货，请核对登录状态与返回格式。');
   const batch={queryId:data.id,total:Number(data.total)||ids.length,items:[],inspected:0};
   batches.push(batch);
   if(!ids.length)continue;
   // Limit each search to two pages. Listed DPS may exceed current panel DPS.
   const rule=atlasWeaponPanel.rule(query,panelMin),passed=[],rejected=[];
   for(let start=0;start<ids.length;start+=8){
    const page=ids.slice(start,start+8);
    const rows=await request('fetch/'+page.join(',')+'?query='+data.id);
    batch.inspected+=page.length;
    // Exact duplicates count once. A conflicting price, item or availability
    // in the same response is ambiguous regardless of record order.
    const found=new Map();
    for(const entry of rows.result){
     const id=entry?.id;
     if(!page.includes(id)||found.get(id)===null)continue;
     const item=entry?.item,posted=entry?.listing?.price;
     if(entry.gone||!item||posted?.currency!==currency||!Number.isFinite(posted.amount)||!(posted.amount>0&&posted.amount<=price)){
      found.set(id,null);continue
     }
     const old=found.get(id),candidate={id,price:posted.amount,currency,...await project(item)};
     found.set(id,old&&(old.price!==candidate.price||old.fingerprint!==candidate.fingerprint)?null:candidate)
    }
    for(const id of page){
     const candidate=found.get(id);
     if(!candidate)continue;
     batch.items.push(candidate);
     const audit=atlasWeaponPanel.inspect(candidate.weapon,rule);
     if(audit?.reason)rejected.push(candidate);else passed.push(candidate)
    }
    // A single surviving quote does not fill the sample. Keep the same
    // query, currency and ceiling when filling holes from the next page.
    if(passed.length>=8)break
   }
   if(rule)batch.panel={checked:batch.items.length,passed:passed.length};
   if(batch.items.length>8){
    const keep=new Set([...passed,...rejected].slice(0,8));
    batch.items=batch.items.filter(it=>keep.has(it))
   }
   // A retry may revisit a listing which disappeared, changed currency or
   // exceeded the cap. Its old price must not survive merely because the
   // filtered response no longer contains a quote. No seller data is sent.
   const unconfirmed=ids.slice(0,batch.inspected).filter(id=>!batch.items.some(it=>it.id===id));
   if(unconfirmed.length)batch.unconfirmed=unconfirmed
  }
  return {batches}
 }
 chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if(sender.id===chrome.runtime.id&&msg?.type==='atlas-ping'){respond({batches:[]});return}
  if(sender.id!==chrome.runtime.id||msg?.type!=='atlas-search-only')return;
  if(waiting){respond({error:'正在读取市集。'});return}
  waiting=true;
  search(msg).then(respond,err=>respond({error:err instanceof TypeError?'市集连接失败，请检查官方页面和登录状态。':err.message})).finally(()=>{waiting=false});
  return true
 })
})();

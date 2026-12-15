'use strict';
// Search/fetch adapted from Exiled Exchange 2 pathofexile-trade.ts (MIT).
// Only the game's own origin handles authentication. Project a minimal result
// before responding. Never read account IDs, seller data, cookies or tokens.
(()=>{
 const leagues=['瓦尔克拉斯征服者','瓦尔克拉斯征服者（专家）','永久','永久（专家）'];
 const allowed=['exalted','chaos','divine'];
 let waiting=false,next=0;
 const fmt=values=>(Array.isArray(values)?values:[]).map(x=>[x.name,x.values?.[0]?.[0]].join(' ')).join(' · ');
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
   for(const {listing,queryId,currency,price} of queries){
    const rows=await request('fetch/'+listing+'?query='+queryId);
    const row=rows.result.find(x=>x?.id===listing&&x.item),offer=row?.listing?.price;
    batches.push({listing,queryId,available:!!offer&&offer.currency===currency&&Number(offer.amount)===price})
   }
   return {batches}
  }
  for(const {query,currency,price} of queries){
   const filter=query?.filters?.trade_filters?.filters?.price;
   if(query?.status?.option!=='securable'||!allowed.includes(currency)||filter?.option!==currency||filter.max!==price||!Number.isInteger(price)||price<1||JSON.stringify(query).length>2500)throw Error('市集查询校验失败。');
   const data=await request('search/poe2/'+encodeURIComponent(league),query);
   if(!/^[\w-]{1,128}$/.test(data.id||''))throw Error('官方搜索没有返回有效编号。');
   const ids=data.result.filter(id=>typeof id==='string'&&/^[\w-]{6,160}$/.test(id)).slice(0,8);
   if(!ids.length&&(data.result.length||data.total!==0))throw Error('无法确认市集是否缺货，请核对登录状态与返回格式。');
   const batch={queryId:data.id,total:Number(data.total)||ids.length,items:[]};
   batches.push(batch);
   if(!ids.length)continue;
   const rows=await request('fetch/'+ids.join(',')+'?query='+data.id);
   for(const entry of rows.result){
    const item=entry?.item,posted=entry?.listing?.price;
    if(!item||!posted||!ids.includes(entry.id)||posted.currency!==currency||!(posted.amount>0&&posted.amount<=price))continue;
    const mods=['enchantMods','runeMods','implicitMods','fracturedMods','explicitMods','craftedMods','desecratedMods','mutatedMods'].flatMap(key=>Array.isArray(item[key])?item[key]:[]).map(x=>typeof x==='string'?x:x?.description).filter(Boolean);
    batch.items.push({id:entry.id,price:Number(posted.amount),currency,name:item.name,base:item.baseType||item.typeLine,props:fmt(item.properties),req:fmt(item.requirements),mods})
   }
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

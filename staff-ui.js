'use strict';
const staffUI=(()=>{
 const currency=(v='divine')=>Object.entries(coinNames).map(([k,n])=>'<option value="'+k+'" '+(v===k?'selected':'')+'>'+n+'</option>').join('');
 const fields=['str','dex','int'],names={level:'等级',str:'力量',dex:'敏捷',int:'智慧'};
 const outcomes={higher:'各场景均提升',lower:'各场景均下降',conditional:'随场景变化',equal:'指数不变',blocked:'已排除',unknown:'仅对照面板'};
 const label={inside:'在场且有战旗',presenceOnly:'仅在场',bannerOnly:'仅战旗',outside:'均未覆盖'};
 const esc=x=>cleanText(String(x??''));
 const fmt=n=>Number.isFinite(n)?String(+n.toFixed(3)):'未知';
 const pct=n=>Number.isFinite(n)?(n>0?'+':'')+fmt(n)+'%':'待核';
 const span=x=>x.minPct===x.maxPct?pct(x.minPct):pct(x.minPct)+' 至 '+pct(x.maxPct);
 const ids=[0,1,2];
 function panel(saved={}){
  const candidates=saved.candidates||[];
  return `<details class="staffLab bellLab"><summary>侍从节杖 · 换杖对照与国服报价</summary>
   <p>在侍从装备栏悬停节杖，按 Ctrl+C，粘贴完整物品文字。保留当前镶嵌。只想看报价可以先留空。</p>
   <label>现用节杖<textarea name="staffCurrent" rows="4" maxlength="8192" spellcheck="false" placeholder="物品类别: 节杖">${esc(saved.current)}</textarea></label>
   <p>现用原文优先于上方手填面板。要算攻击指数，请在「校准异界抗性与侍从节杖」确认马雷格罗手套，站位时间和羁绊覆盖可在相邻面板填写。</p>
   <div class="sqGrid">${fields.map(k=>'<label>卸下节杖后侍从'+names[k]+'<input name="staff_'+k+'" type="number" min="0" max="100000" placeholder="未知留空" value="'+esc(saved.panel?.[k]??'')+'"></label>').join('')}</div>
   <p>属性未填时只对照已知小计。下方每次查一种通货。另填「按原攻略查国服市集」预算后，两处取较低上限，总预算未启用的币种停用。保存校准会记录实际可用上限。</p>
   <div class="sqGrid">${Object.entries(coinNames).map(([k,v])=>'<label>'+v+'上限<input name="staffCap_'+k+'" type="number" min="0" max="99999" placeholder="不查" value="'+esc(saved.budget?.[k]??'')+'"></label>').join('')}</div>
   <div class="staffTools"><label>查价币种<select name="staffCoin">${currency(Object.keys(saved.budget||{}).find(k=>saved.budget[k]))}</select></label>
    <button type="button" class="more" id="staffFind">查国服报价</button><button type="button" class="more" id="staffWide">放宽条件查价</button></div>
   <small>有扩展时抽查当前区服挂单，确认零结果后放宽一次。复核发现下架、变价或属性改变，每轮按原筛选补查一次。替代品须重新复核并手动加入。不会联系卖家或下单。</small>
   <div id="staffMarket" aria-live="polite"></div>
   <details id="staffManual" ${candidates.length?'open':''}><summary>粘贴候选 · 最多三把</summary>
    <div class="sqGrid">${ids.map(i=>`<div><label>候选 ${i+1}<textarea name="staffItem${i}" maxlength="8192" rows="4" placeholder="一件节杖的 Ctrl+C 文本" spellcheck="false">${esc(candidates[i]?.text)}</textarea></label>
     <div class="staffTools"><label>单价<input type="number" name="staffPrice${i}" step="any" min="0.000001" max="99999" placeholder="可留空" value="${esc(candidates[i]?.price)}"></label>
     <label>币种<select name="staffCoin${i}">${currency(candidates[i]?.currency)}</select></label></div></div>`).join('')}</div>
   </details>
   <button type="button" id="staffRun" class="gold">本机比较节杖</button>
   <div id="staffSources" aria-live="polite"></div>
   <p>预览不保存。用表单底部「保存校准并试算」记录当前输入，让 <a href="#coach">AI 顾问</a> 读取对照摘要。不会发送剪贴原文。已保存或手填的报价仅供试算。仅本页加入的候选可复核原挂单。</p>
   <div id="staffResult" aria-live="polite"></div>
  </details>`
 }
 function config(el,val){
  const current=el.staffCurrent.value.trim();
  const panel=Object.fromEntries(fields.filter(k=>val('staff_'+k)!=null).map(k=>[k,val('staff_'+k)]));
  const coins=Object.keys(coinNames),hasWallet=coins.some(k=>val(k)!=null);
  const budget={};
  for(const k of coins){
   const cap=val('staffCap_'+k),wallet=val(k);
   if([cap,wallet].some(n=>n!=null&&(!Number.isInteger(n)||n<0||n>99999)))throw Error('请填写 0 至 99999 的整数预算。');
   if(cap!=null)budget[k]=hasWallet?Math.min(cap,wallet??0):cap
  }
  const candidates=ids.flatMap(i=>{
   const text=el['staffItem'+i].value.trim(),price=val('staffPrice'+i),currency=el['staffCoin'+i].value;
   if(!text&&price!=null)throw Error('候选 '+(i+1)+' 只有价格，请补齐原文或清空单价。');
   return text?[{text,...(price!=null?{price,currency}:{})}]:[]
  });
  if(!current&&!Object.keys(panel).length&&!Object.keys(budget).length&&!candidates.length)return;
  return {...(current?{current}:{}),...(Object.keys(panel).length?{panel}:{}),...(Object.keys(budget).length?{budget}:{}),candidates}
 }
 function requirement(r){
  const list=Object.keys(names).filter(k=>r.short[k]>0).map(k=>names[k]+'差 '+r.short[k]).join('、');
  return r.wearable===true?'已填需求满足':r.wearable===false?'不可穿 · '+list:list?'小计'+list+'，待核':'穿戴待核'
 }
 function card(s,title,price='',row=null,live=false){
  const r=s.requirements,l=s.levels,x=row?.result;
  const heading=title+'　'+esc(s.name)+(s.name!==s.base?' · '+esc(s.base):'');
  const cond=x?.ok?x.cases.map(q=>`<tr><td>${q.linkPct==null?'未计羁绊':'羁绊 '+q.linkPct+'%'}</td>${q.scenes.map(k=>'<td>'+pct(k.gainPct)+'</td>').join('')}<td>${pct(q.weightedPct)}</td></tr>`).join(''):'';
  return `<article class="staffCard"><div class="staffHeading"><b>${heading}</b><span>${price}</span></div>
    <p>${requirement(r)}　·　武器秒伤 ${fmt(s.dps)}${row?.panelGainPct!=null?'（'+pct(row.panelGainPct)+'）':''}　·　攻速 ${s.aps}　·　暴击率 ${s.crit}%</p>
    ${row?'<div class="staffGain"><b>'+outcomes[row.outcome]+'</b>　'+(x.ok?'旋风击指数 '+span(x):esc(x.reason))+'</div>':''}
    ${cond?'<div class="sqScroll"><table><thead><tr><th>相对现用节杖</th>'+Object.values(label).map(n=>'<th>'+n+'</th>').join('')+'<th>按时间加权</th></tr></thead><tbody>'+cond+'</tbody></table></div>':''}
    ${s.extraCraft?'<p class="staffCaution">保留提供额外工艺的镶嵌物，换孔前核对依赖词缀。</p>':''}
    ${row?.needsCheck&&row.outcome!=='blocked'?'<small>仍有条件待核，暂不作为购买建议。</small>':''}
    <details><summary>属性要求、伤害构成与等级假设</summary>
    <p>需要 ${Object.keys(names).filter(k=>r.needs[k]!==0).map(k=>names[k]+' '+fmt(r.needs[k])).join('　')||'无'}。已显示孔数 ${fmt(s.sockets)}，不能由此确认哪些孔可以替换。</p>
    <p>武器每击均值　物理 ${fmt(s.physical)}　元素 ${fmt(s.elemental)}　混沌 ${fmt(s.chaos)}。所有攻击等级 ${fmt(l.attack)}　近战等级 ${fmt(l.melee)}。</p>
    ${l.bonus>0?l.possibilities.map(y=>'<p>仅假设等级词缀全额生效且分享值未计此杖 · '+y.skill+' '+fmt(y.base)+' → '+fmt(y.assumed)+(y.assumed==null?'':y.attack!=null?'，基础倍率 '+y.attack+'%':'，落钟 '+y.impact+'%，震波 '+y.wave+'%')+'</p>').join(''):''}
    ${x?.ok?'<p>预计每秒使用旋风击次数（未计命中段数）与暴击率</p>'+x.cases[0].scenes.map(v=>'<small>'+label[v.key]+'　'+v.uses.map(fmt).join(' → ')+' 次　'+v.crit.map(n=>fmt(n)+'%').join(' → ')+'</small><br>').join(''):''}
    <small>${[...s.warnings,...s.notes].map(esc).join(' ')}</small></details>
    ${live?'<div class="staffTools"><button type="button" class="more" data-check="'+row.id+'">复核原价和库存</button><button type="button" class="more" data-take="'+row.id+'" disabled>加入本机对照</button><span role="status"></span></div>':''}</article>`
 }
 function view(d,numbers=[]){
  if(!d)return '';
  const a=d.context,live=d.source==='market';
  return (d.current?card(d.current,'现用'):'<p>缺少现用节杖，暂时只列候选面板和需求。</p>')+
   d.rows.map(r=>card(r.staff,live?'报价 '+r.id:'候选 '+(numbers[r.id-1]??r.id),r.price!=null?r.price+' '+coinNames[r.currency]:'价格未填',r,live)).join('')+
   '<details><summary>换杖对照的输入与边界</summary><p>伙伴额外冰霜 '+a.extraCold+'%，额外混沌 '+a.extraChaos+'%。元素军械为攻击元素部分提供 '+a.elementalMore+'% 总增。在场点伤均值 '+fmt(a.allyFlat)+'，其中元素 '+fmt(a.allyElemental)+'。'+
   (a.gloveCrit==null?'手套未核。':'手套暴击提高 '+a.gloveCrit+'%'+(a.gloveDefault?'（按低值假设）':'')+'。')+'条件或未识别词缀 '+a.ignored+' 条。</p>'+d.limits.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details>'
 }
 function init(form,config,stateKey){
  const el=form.elements,box=$('#staffMarket'),result=$('#staffResult');
  const renderManual=d=>view(d,ids.filter(i=>el['staffItem'+i].value.trim()).map(i=>i+1));
  let serial=0,busy=false;
  // Keep source identities only in this form, never in saved staff config,
  // joint comparisons or model input. Hand-edited rows lose their origin.
  const tracked=new Map(),sources=$('#staffSources');
  const reason={price:'价格或币种变化',item:'物品发生变化',gone:'挂单已失效'};
  const scope=()=>JSON.stringify([stateKey(),identity,hash,league(),saved.strategy,saved.price,
   ...['staffCurrent','staffCoin',...fields.map(k=>'staff_'+k),
    ...Object.keys(coinNames).flatMap(k=>[k,'staffCap_'+k])].map(k=>el[k].value)]);
  const matches=(i,x)=>el['staffItem'+i].value.trim()===x.offer.text&&
   el['staffCoin'+i].value===x.offer.currency&&
   (x.lost?el['staffPrice'+i].value==='':Number(el['staffPrice'+i].value)===x.offer.price);
  function showSources(){
   sources.replaceChildren();
   for(const [i,x] of tracked){
    if(!matches(i,x)){tracked.delete(i);continue}
    const p=document.createElement('p');
    p.textContent='候选 '+(i+1)+' · '+(x.lost?'原报价已失效，已清空单价。原文只供试算。':
     x.plan.stamp!==scope()?'查询条件已变化，原价仅供试算。':'本页报价快照。');
    if(!x.lost&&x.plan.stamp===scope()){
     const b=document.createElement('button');
     b.type='button';b.className='more';b.textContent='复核原挂单';
     b.onclick=()=>recheckTracked(i,x);
     p.append(b)
    }
    sources.append(p)
   }
  }
  const current=()=>{for(const k of ['dps','aps','crit'])el[k].disabled=!!el.staffCurrent.value.trim()};
  current();
  const start=()=>{
   const stamp=scope(),realm=league(),id=++serial;
   const fresh=()=>form.isConnected&&stamp===scope()&&id===serial;
   const verify=()=>{if(!fresh())throw Error('角色或输入发生变化，请重新比较。')};
   const call=async(data)=>{
    const response=await fetch('/api/squire/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},
     body:JSON.stringify({hash,league:realm,strategy:saved.strategy,targets:{price:saved.price||10},...data})});
    if(!response.ok)throw Error('试算请求失败，请检查手记版本或缩短物品文字。');
    const d=await response.json();verify();if(d.error)throw Error(d.error);return d
   };
   return {realm,call,verify,fresh,stamp}
  };
  $('#staffRun').onclick=async()=>{
   if(busy)return;
   box.replaceChildren();box.onclick=null;
   const {call,fresh}=start();result.textContent='正在对照侍从节杖…';
   try{
    const d=await call({squire:config()});
    if(!d.staff?.current&&!d.staff?.rows?.length)throw Error('请粘贴现用或候选节杖。也可先设置上限并查价。');
    result.innerHTML=renderManual(d.staff)
   }catch(e){if(fresh())result.textContent=e.message}
  };
  // Only a definitive response to this exact listing can trigger recovery.
  async function checkOffer(offer,session){
   let loss=null;
   await marketCore.confirmStock({items:[{...offer,slot:'SquireWeapon'}]},async queries=>{
    const list=await officialQuery({id:crypto.randomUUID(),league:session.realm,queries});
    session.verify();
    const r=list?.[0];
    if(!Array.isArray(list)||list.length!==1||r?.listing!==offer.listing||r.queryId!==offer.queryId||
      r.checked!==true||!(r.available===true&&r.reason===null||
        r.available===false&&typeof r.reason==='string'&&Object.hasOwn(reason,r.reason)))
     throw Error('库存未确认，请重新复核原挂单。');
    loss=r.reason;
    return list
   });
   session.verify();
   return loss
  }
  async function recover(loss,offer,plan,session,msg){
   const text=reason[loss]+'。';
   plan.lost.add(offer.listing);
   for(const [i,x] of tracked){
    if(x.lost||x.plan.realm!==plan.realm||x.offer.listing!==offer.listing||!matches(i,x))continue;
    if(loss!=='gone'&&['price','currency','fingerprint'].some(k=>x.offer[k]!==offer[k]))continue;
    x.lost=true;x.plan.lost.add(offer.listing);
    el['staffPrice'+i].value='';
    form.dispatchEvent(new Event('staffCandidateChanged'));
    result.textContent='已移除失效报价，候选原文保留。请重新试算。'
   }
   showSources();
   if(plan.spent){msg.textContent=text+'本轮已补查过，请重新搜索。';return}
   plan.spent=true;
   msg.textContent=text+'正在按原条件补查…';
   try{await lookup(plan,session,text+'已按原条件补查一次，失效挂单已排除。',true)}
   catch(e){if(session.fresh())msg.textContent=text+'补查未完成。'+e.message}
  }
  async function recheckTracked(i,x){
   if(busy||!form.isConnected||tracked.get(i)!==x||x.lost||!matches(i,x)||x.plan.stamp!==scope())return;
   const session=start();
   box.onclick=null;box.textContent='正在复核候选 '+(i+1)+'…';busy=true;
   try{
    const loss=await checkOffer(x.offer,session);
    if(tracked.get(i)!==x||!matches(i,x))return;
    if(loss)await recover(loss,x.offer,x.plan,session,box);
    else box.textContent='候选 '+(i+1)+' 的原价和物品在本次复核时一致。'
   }catch(e){if(session.fresh())box.textContent='未能复核原挂单。'+e.message}
   finally{busy=false}
  }
  function wire(offers,session,plan){
   const {fresh}=session;
   const verified=new Map();
   box.onclick=async e=>{
    const button=e.target.closest('button');if(!button||button.disabled||busy||!fresh())return;
    const id=Number(button.dataset.check||button.dataset.take),offer=offers[id-1];
    if(!offer||plan.lost.has(offer.listing))return;
    const zone=button.closest('.staffTools'),msg=zone.querySelector('span'),take=zone.querySelector('[data-take]');
    if(button.dataset.take){
     if(!verified.has(id)||Date.now()-verified.get(id)>60000){take.disabled=true;msg.textContent='请重新复核库存。';return}
     const same=ids.find(i=>el['staffItem'+i].value.trim()===offer.text);
     if(same!=null&&(!tracked.get(same)?.lost||!matches(same,tracked.get(same)))){msg.textContent='这件已在候选中。';return}
     const slot=same??ids.find(i=>!el['staffItem'+i].value.trim()&&!el['staffPrice'+i].value);
     if(slot==null){msg.textContent='已填满三把，请先留出一个空位。';return}
     el['staffItem'+slot].value=offer.text;el['staffPrice'+slot].value=offer.price;el['staffCoin'+slot].value=offer.currency;
     tracked.set(slot,{offer,plan});showSources();
     $('#staffManual').open=true;
     form.dispatchEvent(new Event('staffCandidateChanged'));
     take.disabled=true;msg.textContent='已加入候选 '+(slot+1)+'，未保存。';verified.delete(id);
     result.textContent='已添加候选，请点「本机比较节杖」或保存校准。';return
    }
    button.disabled=true;take.disabled=true;verified.delete(id);busy=true;msg.textContent='正在复核…';
    try{
     const loss=await checkOffer(offer,session);
     if(loss)return await recover(loss,offer,plan,session,msg);
     verified.set(id,Date.now());take.disabled=false;msg.textContent='原价和物品已复核，可在一分钟内加入。'
    }catch(e){if(fresh())msg.textContent=e.message}
    finally{busy=false;button.disabled=plan.lost.has(offer.listing)}
   }
  }
  // Rebuild the search with the same server-side rules, including the
  // selected staff panel and sub-budget. Recovery must not relax it again.
  async function lookup(plan,session,note='',recovery=false){
   const {squire,wallet,currency,realm}=plan;
   const run=batch=>session.call({squire,wallet,staffSearch:{variant:plan.variant,currency,batch}});
   const key=spec=>JSON.stringify([spec.slot,spec.variant,spec.currency,spec.price,spec.query]);
   for(let i=0;i<2;i++){
    session.verify();
    const {spec}=await run();
    if(spec.slot!=='SquireWeapon'||spec.currency!==currency||spec.variant!==plan.variant||
      spec.price>wallet[currency]||recovery&&key(spec)!==plan.key)
     throw Error('节杖筛选条件已变化，请重新查价。');
    const link=document.createElement('a');link.href=spec.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=spec.label+' · 打开国服市集 ↗';
    const message=document.createElement('p'),rows=document.createElement('div');
    if(!recovery)box.replaceChildren(link,message,rows);
    if(document.documentElement.dataset.atlasCn!=='1'){
     if(recovery)throw Error('未连接市集扩展，请重新查价。');
     message.textContent=spec.detail+' 当前浏览器未连接扩展。可用上方链接查价，复制物品到下方候选栏。';return
    }
    message.textContent=note+'正在读取国服挂单…';
    const batches=await officialQuery({id:crypto.randomUUID(),league:realm,queries:[{query:spec.query,currency,price:spec.price}]});
    session.verify();if(batches.length!==1||!batches[0])throw Error('未取得完整报价，请重新搜索。');
    const d=await run(batches[0]);
    if(key(d.spec)!==key(spec))throw Error('本轮筛选已过期，请重新查询。');
    if(!recovery&&d.canRelax&&plan.variant==='primary'){
     note='首轮零匹配，已按原预算放宽一次。';plan.variant='fallback';continue
    }
    plan.key=key(spec);
    const f=d.feed;
    // Suppress a stale listing even if the second result changed its
    // price, query ID or fingerprint. Keep each row paired with its offer.
    const offers=[],visible=[];
    for(const row of d.staff.rows){
     const offer=f.offers[row.id-1];
     if(!offer||plan.lost.has(offer.listing))continue;
     offers.push(offer);visible.push({...row,id:offers.length})
    }
    message.textContent=note+'匹配 '+f.total+'，抽查 '+f.inspected+'，可复核 '+offers.length+'。'+
     (f.total&&!offers.length?'样本中没有可用报价，不代表全市集无货。':'')+f.rejected.join(' ');
    if(recovery)box.replaceChildren(link,message,rows);
    box.onclick=null;
    if(offers.length){
     rows.innerHTML=view({...d.staff,rows:visible});
     wire(offers,session,plan)
    }
    return
   }
  }
  async function search(variant){
   if(busy)return;
   const session=start(),{realm,stamp}=session;
   box.onclick=null;box.textContent='正在核对预算与侍从需求…';
   const currency=el.staffCoin.value;
   busy=true;
   try{
    const data=config(),wallet=data.staff?.budget;
    if(!wallet?.[currency])throw Error('请填写所选币种的节杖上限，并确认「按原攻略查国服市集」的总预算允许该币种。');
    // Price lookups only need the current staff. Manual rows and previously
    // sampled prices must not enter a new offer or replacement request.
    const squire={...data,staff:{...data.staff,candidates:[]}};
    await lookup({squire,wallet,currency,realm,stamp,variant,lost:new Set(),spent:false},session)
   }catch(e){if(session.fresh())box.append(document.createTextNode(' '+e.message))}
   finally{busy=false}
  }
  $('#staffFind').onclick=()=>search('primary');$('#staffWide').onclick=()=>search('fallback');
  return {reset(){serial++;current();showSources();box.replaceChildren();box.onclick=null;result.textContent='输入已变化，请重新比较。'},
   show(data){result.innerHTML=renderManual(data)}}
 }
 return {panel,config,init,view}
})();

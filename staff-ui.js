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
   <small>有扩展时抽查当前区服挂单，确认零结果后放宽一次。没有扩展时提供官方搜索链接。不会联系卖家或下单。</small>
   <div id="staffMarket" aria-live="polite"></div>
   <details id="staffManual" ${candidates.length?'open':''}><summary>粘贴候选 · 最多三把</summary>
    <div class="sqGrid">${ids.map(i=>`<div><label>候选 ${i+1}<textarea name="staffItem${i}" maxlength="8192" rows="4" placeholder="一件节杖的 Ctrl+C 文本" spellcheck="false">${esc(candidates[i]?.text)}</textarea></label>
     <div class="staffTools"><label>单价<input type="number" name="staffPrice${i}" step="any" min="0.000001" max="99999" placeholder="可留空" value="${esc(candidates[i]?.price)}"></label>
     <label>币种<select name="staffCoin${i}">${currency(candidates[i]?.currency)}</select></label></div></div>`).join('')}</div>
   </details>
   <button type="button" id="staffRun" class="gold">本机比较节杖</button>
   <p>预览不保存。用表单底部「保存校准并试算」记录当前输入，让 <a href="#coach">AI 顾问</a> 读取对照摘要。不会发送剪贴原文。报价仅代表取样时的快照。</p>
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
  const current=()=>{for(const k of ['dps','aps','crit'])el[k].disabled=!!el.staffCurrent.value.trim()};
  current();
  const start=()=>{
   const stamp=stateKey(),realm=league(),id=++serial;
   const fresh=()=>form.isConnected&&stamp===stateKey()&&realm===league()&&id===serial;
   const verify=()=>{if(!fresh())throw Error('角色或输入发生变化，请重新比较。')};
   const call=async(data)=>{
    const response=await fetch('/api/squire/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},
     body:JSON.stringify({hash,league:realm,strategy:saved.strategy,targets:{price:saved.price||10},...data})});
    if(!response.ok)throw Error('试算请求失败，请检查手记版本或缩短物品文字。');
    const d=await response.json();verify();if(d.error)throw Error(d.error);return d
   };
   return {realm,call,verify,fresh}
  };
  $('#staffRun').onclick=async()=>{
   box.replaceChildren();box.onclick=null;
   const {call,fresh}=start();result.textContent='正在对照侍从节杖…';
   try{
    const d=await call({squire:config()});
    if(!d.staff?.current&&!d.staff?.rows?.length)throw Error('请粘贴现用或候选节杖。也可先设置上限并查价。');
    result.innerHTML=renderManual(d.staff)
   }catch(e){if(fresh())result.textContent=e.message}
  };
  function wire(d,session){
   const {fresh,verify,realm}=session;
   const verified=new Map();
   box.onclick=async e=>{
    const button=e.target.closest('button');if(!button||button.disabled||busy||!fresh())return;
    const id=Number(button.dataset.check||button.dataset.take),offer=d.feed.offers[id-1];
    if(!offer)return;
    const zone=button.closest('.staffTools'),msg=zone.querySelector('span'),take=zone.querySelector('[data-take]');
    if(button.dataset.take){
     if(!verified.has(id)||Date.now()-verified.get(id)>60000){take.disabled=true;msg.textContent='请重新复核库存。';return}
     if(ids.some(i=>el['staffItem'+i].value.trim()===offer.text)){msg.textContent='这件已在候选中。';return}
     const slot=ids.find(i=>!el['staffItem'+i].value.trim()&&!el['staffPrice'+i].value);
     if(slot==null){msg.textContent='已填满三把，请先留出一个空位。';return}
     el['staffItem'+slot].value=offer.text;el['staffPrice'+slot].value=offer.price;el['staffCoin'+slot].value=offer.currency;
     $('#staffManual').open=true;
     form.dispatchEvent(new Event('staffCandidateChanged'));
     take.disabled=true;msg.textContent='已加入候选 '+(slot+1)+'，未保存。';verified.delete(id);
     result.textContent='已添加候选，请点「本机比较节杖」或保存校准。';return
    }
    const {listing,queryId,price,currency,fingerprint}=offer;
    button.disabled=true;take.disabled=true;verified.delete(id);busy=true;msg.textContent='正在复核…';
    try{
     const list=await officialQuery({id:crypto.randomUUID(),league:realm,queries:[{recheck:true,listing,queryId,price,currency,fingerprint}]});
     verify();const r=list[0];
     if(list.length!==1||r?.listing!==listing||r.queryId!==queryId||!r.checked||r.available!==true||r.reason!==null){
      msg.textContent=({price:'价格或币种变化',item:'物品发生变化',gone:'挂单已失效'})[r?.reason]||'库存未确认';return
     }
     verified.set(id,Date.now());take.disabled=false;msg.textContent='原价和物品已复核，可在一分钟内加入。'
    }catch(e){if(fresh())msg.textContent=e.message}
    finally{busy=false;button.disabled=false}
   }
  }
  async function search(variant){
   if(busy)return;
   const session=start(),{call,fresh,verify,realm}=session;
   box.onclick=null;box.textContent='正在核对预算与侍从需求…';
   const currency=el.staffCoin.value;
   busy=true;
   try{
    const squire=config(),wallet=squire.staff?.budget;
    if(!wallet?.[currency])throw Error('请填写所选币种的节杖上限，并确认「按原攻略查国服市集」的总预算允许该币种。');
    const run=async(variant,batch)=>call({squire,wallet,staffSearch:{variant,currency,batch}});
    let note='';
    for(let i=0;i<2;i++){
     const {spec}=await run(variant);
     const link=document.createElement('a');link.href=spec.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=spec.label+' · 打开国服市集 ↗';
     const message=document.createElement('p'),rows=document.createElement('div');
     box.replaceChildren(link,message,rows);
     if(document.documentElement.dataset.atlasCn!=='1'){
      message.textContent=spec.detail+' 当前浏览器未连接扩展。可用上方链接查价，复制物品到下方候选栏。';return
     }
     message.textContent=note+'正在读取国服挂单…';
     const batches=await officialQuery({id:crypto.randomUUID(),league:realm,queries:[{query:spec.query,currency,price:spec.price}]});
     verify();if(batches.length!==1||!batches[0])throw Error('未取得完整报价，请重新搜索。');
     const d=await run(variant,batches[0]);
     if(d.canRelax){note='首轮零匹配，已按原预算放宽一次。';variant='fallback';continue}
     const f=d.feed;
     message.textContent=note+'匹配 '+f.total+'，抽查 '+f.inspected+'，当前面板与要求通过 '+f.offers.length+'。'+
      (f.total&&!f.offers.length?'样本均未通过，不代表全市集无货。':'')+f.rejected.join(' ');
     if(f.offers.length){rows.innerHTML=view(d.staff);wire(d,session)}
     return
    }
   }catch(e){if(fresh())box.append(document.createTextNode(' '+e.message))}
   finally{busy=false}
  }
  $('#staffFind').onclick=()=>search('primary');$('#staffWide').onclick=()=>search('fallback');
  return {reset(){serial++;current();box.replaceChildren();box.onclick=null;result.textContent='输入已变化，请重新比较。'},
   show(data){result.innerHTML=renderManual(data)}}
 }
 return {panel,config,init,view}
})();

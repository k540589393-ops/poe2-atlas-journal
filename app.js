'use strict';
const J={league:'瓦尔克拉斯征服者'},P={gear:[],skills:[]},$=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)];
const paths={talents:'M12 4l-8 7 8 9 8-9-8-7M4 11h16M12 4v16M9 11a3 3 0 1 1 6 0 3 3 0 1 1-6 0',market:'M3 9l2-6h14l2 6M4 10v11h16V10M9 21v-7h6v7M3 9q2 5 6 0 3 5 6 0 4 5 6 0',
 home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 atlas:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',
 season:'M4 22V3m0 1c6-5 10 5 16 0v11c-6 5-10-5-16 0M2 22h4',
 coach:'M10 3Q10 12 1 12Q10 12 10 21Q10 12 19 12Q10 12 10 3M19 1v7m-3.5-3.5h7',
 gear:'M12 2l9 4v6c0 5-6 9-9 10-3-1-9-5-9-10V6z M12 6v12',
 skills:'M2 9l5-6h10l5 6-10 12z M2 9h20 M8 9l4-6 4 6-4 12z',
 history:'M3 11a9 9 0 119 10 9 9 0 01-7-3 M3 4v7h6 M12 7v5l4 2',
 next:'M9 5l7 7-7 7',arrow:'M4 12h16m-6-6 6 6-6 6',up:'M5 19 19 5 M5 5h14v14',
 task:'M9 6h12M9 12h12M9 18h12 M2 5l2 2 3-4M2 11l2 2 3-4M2 17l2 2 3-4',
 heart:'M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z',
 drop:'M12 2C8 8 5 11 5 15a7 7 0 0014 0c0-4-3-7-7-13Z',
 sun:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M12 6a6 6 0 110 12 6 6 0 010-12',
 fire:'M13 2c0 6-9 8-9 13a8 8 0 1016 0c0-3-1-6-3-8 0 5-2 5-2 5 1-3 0-7-2-10Z',
 ice:'M12 2v20m-3-17 3 3 3-3M9 19l3-3 3 3M3 7l18 10M4 11l4-1-1-4M17 18l-1-4 4-1M3 17 21 7M4 13l4 1-1 4M17 6l-1 4 4 1',
 bolt:'M13 2 4 14h7l-1 8 10-13h-8z',chaos:'M12 2a10 10 0 110 20 10 10 0 010-20m5 10a5 5 0 11-5-5c4 0 6 7 0 7',
 info:'M12 2a10 10 0 110 20 10 10 0 010-20M12 11v6M12 7v.3',
 close:'M6 6l12 12M18 6 6 18',check:'M4 12l5 5L20 6',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
 pin:'M5 10a7 7 0 1114 0c0 4-7 12-7 12S5 14 5 10M12 8a2 2 0 110 4 2 2 0 010-4'
};
const icon=n=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
const pages={home:'角色总览',coach:'AI 顾问',talents:'天赋路线',atlas:'异界路线',season:'赛季策略',gear:'装备配置',market:'市集',skills:'技能搭配',history:'成长记录'};
const num=x=>x.toLocaleString('en-US'),s2=x=>String(x).padStart(2,'0'),external=(url,name)=>`<a target="_blank" rel="noopener noreferrer" href="${url}">${name} ${icon('up')}</a>`;
const colors=['#f18c74','#87c9ff','#edcb78','#c29ae9'],resNames=['火焰','冰霜','闪电','混沌'],ri=['fire','ice','bolt','chaos'];
const vals=[['heart','生命','life','#ec837f'],['gear','能量护盾','es','#88c9e9'],['drop','魔力','mana','#91aaff'],['sun','精魂','spirit','#ecc97e']];
const slots={Weapon:'主手 Ⅰ',Offhand:'副手 Ⅰ',Weapon2:'主手 Ⅱ',Offhand2:'副手 Ⅱ',Helm:'头盔',BodyArmour:'胸甲',Gloves:'手套',Boots:'鞋子',Amulet:'项链',Belt:'腰带',Ring:'左戒',Ring2:'右戒',Flask:'药剂与咒符'};
const modal=$('#dialog'),app=$('#app');
let saved={},persistent=true;

function save(){try{localStorage.setItem('atlas-notebook-'+identity,JSON.stringify(saved))}catch{persistent=false;$('#notice').textContent='当前浏览器未允许保存，勾选仅本次有效。'}}
const title=(n,t,side='')=>`<div class="head"><h2>${icon(n)}${t}</h2>${side}</div>`;
const more=(id,t)=>`<a class="more" href="#${id}">${t} ${icon('arrow')}</a>`;
function show(body,wide=false){modal.className=wide?'wide':'';modal.innerHTML=`<button class="x" aria-label="关闭" onclick="modal.close()">${icon('close')}</button>`+body;modal.showModal()}
modal.onclick=e=>{if(e.target===modal&&!(e.clientX>modal.getBoundingClientRect().left&&e.clientX<modal.getBoundingClientRect().right&&e.clientY>modal.getBoundingClientRect().top&&e.clientY<modal.getBoundingClientRect().bottom))modal.close()};
$('nav').innerHTML=Object.entries(pages).map(([n,t])=>`<a href="#${n}">${icon(n)}${t}</a>`).join('');
$('#info').innerHTML=icon('history')+'同步状态';
$('#info').onclick=info;
$('footer').innerHTML=`<span id="notice">${persistent?'本机档案 · 角色独立保存':'本次勾选可能无法保存'}</span><button onclick="info()">数据来源与更新 ${icon('info')}</button>`;
function hero(){return `<section class="hero"><div class="eyebrow"><i></i>${P.league||J.league} ${seasonLink()}</div>
<h1>${P.hero} <small>Lv. ${P.level}</small></h1><div class="build">${vocation().role} <b>◆</b> ${vocation().build}</div>
<div class="stats">${vals.map(([ic,l,k,c])=>`<div style="--c:${c}">${icon(ic)}<div><span>${l}</span><strong>${num(P[k])}</strong></div></div>`).join('')}</div></section>`}
function resistance(){return `<section class="panel res">${title('gear','防御面板',more('gear','换戒试算'))}<div class="meters">${P.res.map((r,i)=>`<div style="--c:${colors[i]}"><div>${icon(ri[i])}${resNames[i]}抗性 <b>${r}%</b></div><div class="bar"><i style="width:${Math.max(0,Math.min(100,r/75*100))}%"></i></div><small>${i===3?(r>=(saved.chaos??30)?'已达阶段目标':P.res.slice(0,3).some(x=>x<75)?'三抗补齐后再提升':'距目标还差 '+((saved.chaos??30)-r)+'%'):r>=75?'已达 75% 基线':'距满抗还差 '+(75-r)+'%'}</small></div>`).join('')}</div><div class="line"><span>力量 <b>${P.str}</b></span><span>敏捷 <b>${P.dex}</b></span><span>智慧 <b>${P.int}</b></span><span>物理减伤估算 <b>${P.def[0]}%</b></span><span>闪避 <b>${P.def[1]}%</b></span><span>格挡 <b>${P.def[2]}%</b></span></div></section>`}

let state={},busy=false,hash='',status='正在连接',online=location.protocol==='http:',hasSync=false;
const stamp=(t,full=false)=>t?new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',...(full?{month:'2-digit',day:'2-digit'}:{}),hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'暂无';
const historyList=()=>[...(state.history||[])];
const currentRing=()=>choice();
const {db,setDB,gemFacts,lookupGem,supportStats,dataPoB,levels,tradeNames,cats,rkeys,vocation,gemGoal,buildNeeds,coreLinks,skillGap,linkText,gemHint,hintFor,actions,itemValues,marketGear,protect,upgradePlan:basePlan}=createRules(P,()=>saved);
function upgradePlan(){return buildOffers()}
function basis(){
 const {job,gm,targets}=buildNeeds();
 const offer=activeAdvice()?.report.pick==='none'?null:upgradePlan().picks[0];
 const parts=job.kit.filter(({v})=>v.minion).map(({g,v})=>slotName(g)+' +'+v.minion).join('、');
 const links=job.active?skillGap(job.spec):null;
 const slotCount=P.skills.filter(s=>s!==job.spec&&skillGap(s,job).missing.length).length;
 show(`<h2>建议依据</h2><p>${job.role} · ${job.build} · Lv. ${P.level}</p>
 ${gm?`<h3>灵体宝石等级</h3><p>当前 ${gm.current} 级，人物等级可用 ${gm.target} 级。${gemHint(gm)}</p>
 <div class="tiers">${Object.entries(levels).filter(([n])=>+n>=Math.min(gm.current,gm.target)&&+n<=gm.target+1).map(([n,[l,x]])=>`<div><b>${n} 级灵体</b><span>${l} 级人物 · ${x} 智慧</span><span class="${l<=P.level&&x<=P.int?'pass':'warn'}">${l>P.level?'差 '+(l-P.level)+' 级':x>P.int?'差 '+(x-P.int)+' 智慧':'已满足'}</span></div>`).join('')}</div>
 <p>装备召唤等级合计 +${job.plus}，来自${parts||'当前可识别词缀'}。按基础宝石等级计算升级门槛。狂热者辅助符合 ${links.expected.length-links.missing.length} / ${links.expected.length} 项，另有 ${slotCount} 个技能的辅助可复核。</p>`:''}
 ${dbHeader()}<h3>装备与防御</h3><p>三抗按 75% 计算，当前火、冰、电分别为 ${P.res.slice(0,3).join('%、')}%。阶段目标为护盾 ${targets.es||'未设置'}，混沌抗性 ${targets.chaos}%。优先保住已识别的属性、护盾、移速${job.active?'、召唤等级和精魂':''}。精魂上限 ${P.spirit}，实际保留与召唤数量以游戏为准。</p>
 ${offer?`<h3>替换${slotName(offer.g)}的收益</h3>${offer.ai||pointSummary()?offerDetail(offer.g,offer.v):tradeBreakdown(offer)}`:''}
 <h3>面板与目标</h3><div class="explain">${localFacts().map(([,name,why])=>`<p><b>${name}</b><br>${why}</p>`).join('')||'<p>当前没有待调整项。</p>'}</div>
 <small>按本次读取的面板、装备和技能计算。未读取仓库宝石、角色天赋和异界进度。同步时间 ${stamp(state.checked,true)}。</small>
 <div class="sources">${external('https://poe2db.tw/cn/Bind_Spectre','灵体等级表')}${external('https://poe2db.tw/cn/Support_Gem_Requirements','辅助需求')}</div>`)
}

function choice(){
 const score=x=>{let a=itemValues(x);return 4*a.int+a.str+a.dex+0.4*a.life+2*a.chaos+a.fire+a.ice+a.light+100*a.minion};
 return P.gear.filter(g=>g.slot==='Ring'||g.slot==='Ring2').sort((a,b)=>score(a)-score(b))[0]
}
function targetFor(g){return upgradePlan().picks.find(p=>p.g.slot===g.slot)?.v||itemValues(g)}
const limit=(v,lo=1,hi=999)=>Math.max(lo,Math.min(hi,Math.floor(Number(v)||lo)));
async function makeURL(query){
 const base='https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(league());
 if(typeof CompressionStream==='undefined')return base+'?q='+encodeURIComponent(JSON.stringify({query,sort:{price:'asc'}}));
 const z=new Blob([JSON.stringify(query)]).stream().pipeThrough(new CompressionStream('gzip'));
 return base+'/'+btoa(String.fromCharCode(...new Uint8Array(await new Response(z).arrayBuffer()))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
async function prepare(link,q){
 if(!link)return;
 const n=link.ticket=(link.ticket||0)+1;
 link.removeAttribute('href');link.setAttribute('aria-disabled','true');if(!q)return;
 try{const href=await makeURL(q);if(n===link.ticket){link.href=href;link.removeAttribute('aria-disabled')}}catch{link.textContent='生成失败，请刷新'}
}
const linkBuy=(id,t)=>`<a id="${id}" target="_blank" rel="noopener noreferrer" aria-disabled="true">${t} ${icon('up')}</a>`;
let selected='',draft=null,pasted='',moreTasks=false;
function marketItem(){return marketGear().find(g=>g.slot===selected)||upgradePlan().picks[0]?.g||choice()||marketGear()[0]}
function labels(v){return Object.entries(v).filter(([k,n])=>n>0).map(([k,n])=>tradeNames[k]+' '+n+(['fire','light','ice','chaos','move'].includes(k)?'%':'')).join(' · ')}
function market(){
 let g=marketItem();if(!g)return heading('market','当前没有可对比的装备。');
 const old=itemValues(g),goal=targetFor(g);
 if(!draft||draft.slot!==g.slot||draft.stamp!==pointStamp())draft={slot:g.slot,stamp:pointStamp(),strict:false,v:{...goal},on:Object.keys(goal).filter(k=>goal[k]>0),lvl:P.level,price:saved.price||10};
 const fields=Object.keys(goal).filter(k=>goal[k]>0||draft.v[k]>0||['fire','ice','light','chaos','int','life','str','dex'].includes(k)||k==='es'&&cats[g.slot].startsWith('armour')).sort((a,b)=>Number(goal[b]>0)-Number(goal[a]>0));
 return heading('market','按当前装备、技能需求和自定目标生成筛选条件。点击后在国服市集查看在售商品。')+(typeof squireUI!=='undefined'?squireUI.panel():'')+(typeof livePanel==='function'?livePanel():'')+pointsPanel()+picksView()+
 `<div class="grid shop"><section class="panel content">${title('market','查找升级','<button class="more" onclick="resetMarket()">恢复推荐</button>')}
 <div class="tabs">${marketGear().map(z=>`<button class="${z.slot===g.slot?'sel':''}" onclick="resetMarket('${z.slot}')">${slots[z.slot]}${z.empty?' · 待核对':''}</button>`).join('')}</div>
 <div class="row equip"><div class="tile">${pic(g)}</div><div><small>将替换 · ${(g.slot==='Offhand'?'副手':slots[g.slot])}</small><h2>${g.name}</h2><p>${labels(old)||g.base}</p></div></div>
 <div class="numbers"><label>最高等级 <input id="maxlvl" type="number" min="1" max="100" value="${draft.lvl}"></label><label>最高价格 <input id="maxprice" type="number" min="1" max="999" value="${draft.price}"></label><label>币种 <select id="singleCoin"><option value="exalted">崇高石</option><option value="chaos">混沌石</option><option value="divine">神圣石</option></select></label></div>
 <label class="wearNow"><input type="checkbox" id="wearNow" ${draft.strict?'checked':''}> 限制装备需求，仅看试算后力敏智足够的装备</label>
 <div class="filters">${fields.map(k=>`<div><label><input type="checkbox" data-on="${k}" ${draft.on.includes(k)?'checked':''}>${tradeNames[k]}</label><label>≥ <input aria-label="${tradeNames[k]}下限" data-val="${k}" type="number" min="0" max="3000" value="${draft.v[k]}"></label></div>`).join('')}</div>
 <p id="tradeSummary"></p><div class="buyrow">${linkBuy('tradeSearch','一键搜索国服市集')}${bridgeButton(g)}<button onclick="relaxMarket()">放宽一档</button><button type="button" id="readOffers">查看实时报价</button></div>
 <div id="latestOffers" aria-live="polite"></div>
 <p>找不到时可放宽词缀，保留价格和等级限制，取消力敏智限制。三抗未计溢出。购买前请核对需求和替换损失。</p></section>
 <section class="panel content">${title('gear','候选装备对比','<button class="more" onclick="clearPaste()">清空</button>')}
 <p>在游戏里悬停候选装备，按 Ctrl+C，再在下方粘贴。对比时先减去「${g.name}」的属性。</p>
 <textarea id="paste" aria-label="候选装备文本" placeholder="在这里粘贴一件国服装备的属性"></textarea><div id="comparison" aria-live="polite"></div>
 <p>仅在本机解析常见中文固定词缀，包含已镶嵌符文。护盾比较装备本身的数值。特殊转换、条件效果和技能保留需在游戏中复核。</p>
 <div class="sources">${external('https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.25.0/src/Data','PoB 数据 v0.25.0')}${external('https://www.poeoverlay.com/poe2','PoE Overlay II')}</div></section></div>`
}
function resetMarket(slot=''){const lvl=draft?.lvl;draft=null; selected=slot;pasted='';render(true);if(lvl&&slot&&$('#maxlvl')){$('#maxlvl').value=lvl;$('#maxlvl').dispatchEvent(new Event('input'))}}
function bridgeButton(g){
 const gm=gemGoal();
 if(!gm||gm.target<=gm.current+1||!draft.on.includes('int')||saved.int>levels[gm.target-1][1])return '';
 const k=levels[gm.target-1][1]-P.int+itemValues(g).int;
 if(k<=itemValues(g).int||k>=draft.v.int)return '';
 return '<button onclick="draft.v.int='+k+';render(true)">按 '+(gm.target-1)+' 级过渡</button>'
}
function clearPaste(){pasted='';$('#paste').value='';compare()}
function compare(){
 const el=$('#comparison'),g=marketItem(),old=itemValues(g);
 const raw=pasted.trim();if(!raw){el.innerHTML='';return}
 const lines=raw.split(/\r?\n/),type=raw.match(/物品类别[:：]\s*([^\r\n]+)/)?.[1]?.trim();
 if(type&&!type.includes(g.slot.startsWith('Ring')?'戒指':g.slot==='Offhand'?g.props.split(' ')[0]:slots[g.slot])&&!(g.slot==='BodyArmour'&&type.includes('护甲'))){el.textContent='部位不符，请先在左侧选择对应装备。';return}
 if(!type&&!raw.match(/抗性|精魂|能量护盾|智慧|生命上限|移动速度/)){el.textContent='没有识别到装备属性，请粘贴完整物品文本。';return}
 const candidate=itemValues({props:raw,mods:lines.filter(t=>!t.includes('需求')&&!/^\s*(等级|物品等级|能量护盾|品质|精魂|物品类别|稀有度|插槽)\s*[:： ]/.test(t))});
 const row=(t,n,m,goal,suffix='')=>`<div><span>${t}</span><b>${n}${suffix} → ${m}${suffix}</b><small class="${m>=goal?'pass':'warn'}">${m>=goal?'达标':'差 '+(goal-m)+suffix}</small></div>`;
 const lv=Number(raw.match(/需求[：:\s]*等级\s*(\d+)/)?.[1]||0);
 el.innerHTML=(lv>P.level?'<p class="warn">装备等级需求高于当前角色。</p>':'')+
 rkeys.map((k,i)=>row(resNames[i]+'抗性',P.res[i],Math.min(75,P.res[i]-old[k]+candidate[k]),i<3?75:(saved.chaos??30),'%')).join('')+
 pointKeys.map(k=>row(tradeNames[k],P[k],pointStats().result[k]-old[k]+candidate[k],buildNeeds().targets[k])).join('')+['minion','spirit','es','esRate','life','move'].filter(k=>old[k]||candidate[k]).map(k=>row(tradeNames[k],old[k],candidate[k],old[k])).join('')
}
function initMarket(){
 if(!$('#paste'))return;
 if(typeof initLivePanel==='function')initLivePanel();
 previewPoints();
 $('#paste').value=pasted;$('#paste').oninput=e=>{pasted=e.target.value;compare()};compare();
 const coin=$('#singleCoin');
 coin.value=draft.currency||'exalted';
 const update=()=>{
  draft.currency=coin.value;
  draft.price=limit($('#maxprice').value);draft.lvl=limit($('#maxlvl').value,1,100);
  if($('#maxprice').value&&coin.value==='exalted'){saved.price=draft.price;save();$('#weaponForm')?.oninput?.()}
  draft.strict=$('#wearNow').checked;
  draft.on=$$('[data-on]:checked').map(n=>n.dataset.on);const v={};
  $$('[data-val]').forEach(n=>{const k=n.dataset.val;draft.v[k]=limit(n.value,0,k==='es'?3000:999);if(draft.on.includes(k))v[k]=draft.v[k]});
  $('#tradeSummary').textContent=(labels(v)||'未限制词缀')+' · ≤ '+draft.price+' '+({exalted:'E',chaos:'C',divine:'D'})[coin.value]+' · ≤ '+draft.lvl+' 级'+(draft.strict?' · 需求上限 '+pointKeys.map(k=>tradeNames[k]+' '+Math.max(0,pointStats().result[k]-itemValues(marketItem())[k])).join(' / '):'')+'。'+offerDetail(marketItem(),v);
  const query=queryFor(marketItem(),v,draft.price,draft.lvl,draft.strict,coin.value);
  prepare($('#tradeSearch'),query);prepPicks();
  if(typeof bindOffers==='function')bindOffers(query)
 };
 coin.onchange=()=>{$('#maxprice').value=coin.value==='exalted'?saved.price||10:1;update()};
 $$('.shop input').forEach(e=>e.oninput=()=>{if(e.dataset.val)$('[data-on="'+e.dataset.val+'"]').checked=Number(e.value)>0;update()});update()
}

function localFacts(){
 const {gaps,targets}=buildNeeds(),trial=pointStats(),out=[];
 const res=rkeys.slice(0,3).map((k,i)=>gaps[k]?resNames[i]+'抗性差 '+gaps[k]+'%':'').filter(Boolean);
 if(res.length)out.push(['elements',res.join(' · '),'元素抗性按 75% 计算，未计入溢出。','market','看条件']);
 for(const k of pointKeys)if(gaps[k]||trial.remaining[k]){
  out.push(['points-'+k,tradeNames[k]+' '+P[k]+' / '+targets[k],(pointSummary()?'试算后 '+trial.result[k]+'，':'')+'距离目标还差 '+trial.remaining[k]+' 点。','market','试加点'])
 }
 const defense=['es','life','chaos'].filter(k=>gaps[k]>0).map(k=>({es:'护盾',life:'生命',chaos:'混沌抗性'})[k]+'差 '+gaps[k]+(k==='chaos'?'%':''));
 if(defense.length)out.push(['survival',defense.join(' · '),'与当前阶段的目标比较，可在下方修改目标。','gear','看装备']);
 if(dpsSummary())out.push(['trial','DPS 试算',cleanText(dpsSummary()),'skills','看试算']);
 return out
}
function tasks(){
 const report=activeAdvice()?.report;
 const auto=report?report.steps.map((s,i)=>['ai-'+i,cleanText(s.title),cleanText(s.reason),s.page==='home'?'coach':s.page,s.page==='market'?'找装备':'查看']):localFacts(),offer=upgradePlan().picks[0],g=offer?.g;
 const lines=(moreTasks?auto:auto.slice(0,3)).map(([id,t,d,page,l],i)=>`<div class="task auto" data-rule="${id}"><span class="rank">${s2(i+1)}</span><div><b>${t}</b><small>${d}</small></div><a href="#${page}" ${page==='market'?'onclick="selected=\'\';draft=null;pasted=\'\'"':''}>${l}${icon('next')}</a></div>`).join('');
 const job=vocation();
 return `<section class="panel tasks">${title('task',report?'AI 提升计划':'构筑检查 · 本地计算','<button class="tally" onclick="sync(true)" title="立即检查"></button>')}
 <button class="why" onclick="basis()"><span>${job.active?job.role+' · 狂热者 '+job.spec.level+' 级 · 装备召唤 +'+job.plus:job.role+' · 当前面板与目标'}</span><b>看依据 ${icon('next')}</b></button>
 ${coachLink()}
 ${lines||'<p class="ok">当前未识别出面板缺口。可在 AI 顾问中补充实战情况。</p>'}
 <a class="coachLink" href="#market">${icon('market')} 多件联查 · 国服在售与三种通货 ${icon('next')}</a>
 ${offer&&report?.pick!=='none'?`<div class="quick"><div><small>${g.empty?'请核对':report?.pick===g.slot?'AI 首选':'单件试算'} · ${g.name}</small><span>${labels(offer.v)}</span></div>${linkBuy('quickBuy','搜'+(g.slot==='Offhand'?'副手':slots[g.slot])+' ≤ '+(saved.price||10)+'E')}</div>`:''}
 <button class="allTasks" onclick="prefs()">配置建议目标</button>
 ${auto.length>3?`<button class="allTasks" onclick="moreTasks=!moreTasks;render(true)">${moreTasks?'收起':'查看全部 '+auto.length+' 项'}</button>`:''}</section>`
}
function count(){if($('.tally')){const el=$('.tally');el.classList.toggle('live',hasSync);el.innerHTML=icon('history')+(busy?'检查中':hasSync?'自动检查 · 15 秒':online?'缓存 · 重新检查':'演示数据')}}

const demo=new URLSearchParams(location.search).get('demo')==='1';
let cards=[],identity='';
const profileLink=id=>'/?bd='+id+'#home';

function getPref(k,def){try{return localStorage.getItem(k)||def}catch{return def}}
function activate(id){try{localStorage.setItem('atlas-active',id)}catch{} if(location.search==='?bd='+id){location.reload();return}location.assign(profileLink(id))}
const linkHeaders={'X-Journal':'1'};
function addForm(){return `<form id="newBD" onsubmit="addCard(event)"><label>WeGame 构筑分享链接<input type="url" required maxlength="520" autocomplete="off" placeholder="https://www.wegame.com.cn/helper/poe2/#/share/…" id="shareURL"></label><div id="cardMessage" role="status"></div><button class="gold" type="submit">添加并同步</button><p>只需角色分享链接。构筑和历史记录保存在这台电脑上，只有当前选中的角色会自动刷新。</p></form>`}
function manager(){
 if(!online){info();return}
 show(`<h2>我的构筑</h2><div class="cards">${cards.map(o=>`<button onclick="activate('${o.id}')" class="${o.id===identity?'picked':''}"><b>${o.hero}　Lv. ${o.id===identity?P.level:o.level||'—'}</b><small>${o.league||'流放之路 2'} · ${o.id===identity?'正在查看':'切换'}</small></button>`).join('')}</div><h3>添加 WeGame 构筑</h3>${addForm()}`)
}
async function addCard(e){
 e.preventDefault();const f=e.target,btn=f.querySelector('button'),msg=f.querySelector('#cardMessage');
 btn.disabled=true;msg.textContent='正在校验角色和装备…';
 try{
 const res=await fetch('/profiles',{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},body:JSON.stringify({link:f.querySelector('input').value.trim()}),signal:AbortSignal.timeout(24500)});
   const r=await res.json();if(r.id){try{localStorage.setItem('atlas-active',r.id)}catch{}location.assign('/?bd='+r.id+'#coach');return}msg.textContent=r.error||'没有找到角色。'
 }catch{msg.textContent='读取失败，请检查本地服务及网络后重试。'}finally{btn.disabled=false}
}
function intro(){
 app.innerHTML=`<section class="hero"><div class="eyebrow">流放之路 2</div><h1>异界手记</h1><p>把现在的装备和技能，变成下一步提升计划。</p><button class="demoBtn" onclick="location.search='?demo=1'">试试 66 级驱炎使示例 →</button></section><section class="panel content setup"><h2>添加 WeGame 构筑</h2>${online?addForm():'<p>请先安装 Node.js 22 或更新版本，再双击「启动异界手记.cmd」导入自己的构筑。</p>'}</section>`;
 if(online)app.insertAdjacentHTML('beforeend','<div id="introSettings">'+aiSettingsPanel()+'</div>');
 $('nav').hidden=true;$('nav').style.display='none';$('#info').style.display='none';$('footer').style.display='none'
}
function prefs(){
 show(`<h2>配置建议目标</h2><p>${P.hero||J.hero} · 三元素抗性目标为 75%。填 0 可关闭对应的额外目标。</p>
 <form id="goals" class="goals" onsubmit="savePrefs(event)">${[['int','最低智慧',0],['str','最低力量',0],['dex','最低敏捷',0],['chaos','混沌抗性 %',30],['es','目标护盾',vocation().special&&P.level>=60?1800:0],['life','目标生命',0],['price','最高单件价格 E',10]].map(([k,l,d])=>`<label>${l}<input name="${k}" type="number" min="${k==='price'?1:0}" max="${k==='chaos'?75:k==='price'?999:30000}" value="${saved[k]??d}" required></label>`).join('')}
 <label>市集区服<select name="league">${['瓦尔克拉斯征服者','瓦尔克拉斯征服者（专家）','永久','永久（专家）'].map(l=>`<option ${l===league()?'selected':''}>${l}</option>`).join('')}</select></label>
 <label>识别到狂热者时使用攻略<input type="checkbox" name="summon" ${saved.summon!==false?'checked':''}></label>
 <button class="gold">保存到当前角色</button></form>`)
}
function savePrefs(e){
 e.preventDefault();const f=e.target;
 for(const k of ['price','life','es','int','str','dex','chaos'])saved[k]=Number(f.elements[k].value);
 saved.summon=f.elements.summon.checked;saved.league=f.elements.league.value;save();modal.close();draft=null;render(true)
}
const summoning=()=>vocation().active;
const league=()=>saved.league||P.league||J.league||'瓦尔克拉斯征服者';
async function boot(){
 if(demo){
  identity="demo";online=false;status="演示数据";Object.assign(P,exampleBuild());
  state={history:[{...P,note:"手写示例，仅供演示。"}]};saved=JSON.parse(getPref("atlas-notebook-demo","{}"));
  $("#info").outerHTML='<a class="demoBtn" href="./index.html">退出示例</a>';document.title="驱炎使示例 · 异界手记";render();window.addEventListener("hashchange",()=>render());return
 }
 if(online){
  try{
   await Promise.allSettled([loadAISettings(),loadDB()]);
   const r=await fetch('/profiles',{headers:linkHeaders});cards=await r.json();
   if(!cards.length){intro();return}
   const key=new URLSearchParams(location.search).get('bd')||getPref('atlas-active','');
   identity=cards.find(c=>c.id===key)?.id||cards[0].id;
  }catch{intro();return}
 }else{intro();return}
 {
  saved=JSON.parse(getPref('atlas-notebook-'+identity,'{}'));
  app.innerHTML='<p>正在读取已保存的构筑…</p>';
  try{
   const cache=await fetch('/cached/'+identity,{headers:linkHeaders}).then(r=>r.json());
   if(!cache.profile)throw Error('missing');state=cache;hash=cache.hash;Object.assign(P,cache.profile)
  }catch{app.innerHTML='<p>无法读取此档案，请重新打开异界手记。</p>';return}
 }
 const btn=document.createElement('button');btn.className='switchBD';btn.textContent='＋ 构筑';btn.title='添加或切换 WeGame 构筑';btn.onclick=manager;
 $('#info').before(btn);
 if(online){
  $('#info').insertAdjacentHTML('beforebegin','<button id="syncNow" onclick="sync(true)">立即同步</button>');
  document.body.insertAdjacentHTML('beforeend','<div id="syncToast" role="status" aria-live="polite" hidden></div>')
 }
 document.title=(P.hero||J.hero)+' · 异界手记';render();sync();
 window.addEventListener('hashchange',()=>render());
 setInterval(()=>{if(!document.hidden)sync()},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
}
function info(){show(`<h2>数据与更新</h2>${dbHeader()}<button class="more" onclick="openAISettings()">AI 接口设置 ${icon('next')}</button><p>WeGame　${status}</p><p>最近读取　${stamp(state.checked,true)}<br>最近检测到变化　${stamp(state.changed,true)}</p><p>${online?'页面可见时，每 15 秒检查一次角色等级、面板、装备、技能和天赋。数据变化后，下一步、技能和市集会自动重算。角色需求与攻略规则在本机计算。分享源可能有延迟。读取失败会保留上次成功的数据。':'当前是示例模式。退出示例并通过本机服务导入自己的构筑即可同步。'}</p><p>异界路线根据 1.0 任务表和开荒攻略整理，来源见异界页。进度由你标记，各构筑分开保存在当前浏览器。</p>${online?'<button class="gold" onclick="modal.close();sync(true)">立即同步</button>':''}<div class="sources">${external("https://github.com/k540589393-ops/poe2-atlas-journal","项目与下载")}</div>`)}
function badge(){
 const convert=$('#pobTrial button[type=button]');
 if(convert&&!convert.form.querySelector('.gold').disabled)convert.disabled=!online||!hasSync;
 const btn=$('#syncNow');
 if(btn){btn.disabled=busy;btn.textContent=busy?'同步中…':'立即同步'}
 count();const el=$('#info');el.className=busy?'waiting':hasSync?'good':'';el.innerHTML=`<i></i><span>${busy?'正在同步':status}</span>${icon('history')}`}
let requested=false,toastTimer;
function differences(a,b){
 const changes=[];
 for(const [k,l] of Object.entries({level:'等级',int:'智慧',str:'力量',dex:'敏捷',spirit:'精魂',es:'护盾',life:'生命',mana:'魔力'})){
  if(a[k]!=null&&b[k]!=null&&a[k]!==b[k])changes.push(l+' '+a[k]+' → '+b[k])
 }
 rkeys.forEach((k,i)=>{if(a.res[i]!==b.res[i])changes.push(tradeNames[k].slice(1)+' '+a.res[i]+'% → '+b.res[i]+'%')});
 for(const [k,l] of [['skills','技能'],['gear','装备']])if(JSON.stringify(a[k])!==JSON.stringify(b[k]))changes.push(l+'有变化');
 if(JSON.stringify(a.talents??null)!==JSON.stringify(b.talents??null))changes.unshift(b.talents?.stale?'天赋同步失败，保留旧记录':'天赋有变化');
 return changes
}
function notifySync(msg){
 const el=$('#syncToast');if(!el)return;
 clearTimeout(toastTimer);
 el.textContent=msg;el.hidden=false;
 toastTimer=setTimeout(()=>el.hidden=true,6500)
}
// Keep user-entered what-if inputs across an automatic refresh, never
// transfer an import, a paid route, a quote or an engine result.
function skillDraft(){
 if(location.hash!=='#skills')return null;
 const growth=$('#growthPanel'),pob=$('#pobTrial');
 if(!growth?.open&&!pob?.open)return null;
 const fields=['growthPoints','growthStrike','growthWave'];
 const el=$('#sqForm')?.elements;
 return {growth:!!growth?.open,pob:!!pob?.open,values:fields.map(k=>[k,el?.[k]?.value]),
  engine:$('#pobTrial form')?.elements.engineVersion.value}
}
function restoreSkillDraft(d,changes){
 if(!d||location.hash!=='#skills')return;
 const growth=$('#growthPanel'),pob=$('#pobTrial');
 const reason=changes.slice(0,3).join('，')||'角色或资料已更新';
 if(d.growth&&growth){
  growth.open=true;
  const form=$('#sqForm');
  for(const [k,v] of d.values)if(v!=null&&form.elements[k])form.elements[k].value=v;
  form.resetGrowthDraft?.();
  const view=$('#growthView');
  if(view){
   view.verifiedRoute=null;
   view.textContent=reason+'。已保留输入假设，请核对点数和有效等级，再比较天赋与技能。'
  }
 }
 if(d.pob&&pob){
  const form=$('#pobTrial form');
  if(['0.26.0','0.28.0'].includes(d.engine)){
   form.elements.engineVersion.value=d.engine;
   form.engineChosen=true;
   toggleRewards(form)
  }
  pob.open=true;
  form.querySelector('output').textContent=reason+'。旧构筑和试算结果已失效，请重新生成并带入路线。'
 }
 notifySync(reason+'。原试算已失效。')
}
async function sync(force=false){
 if(demo){info();return}
 if(!online){status='离线快照';badge();return}
 if(force)requested=true;
 if(busy)return;
 busy=true;badge();
 let message='同步失败，已保留上次数据';
 try{
 if(!hash){const cached=await fetch('/cached/'+identity,{headers:linkHeaders,signal:AbortSignal.timeout(5000)}).then(r=>r.json());if(cached.profile){state=cached;hash=cached.hash;Object.assign(P,cached.profile);render(true)}}
 const r=await fetch('/sync/'+identity+(force?'?force=1':''),{headers:linkHeaders,signal:AbortSignal.timeout(23500),cache:'no-store'});
 const d=await r.json();
 if(!r.ok||!d.profile||d.failed)throw Error('同步失败');
 const changes=differences(P,d.profile),same=d.checked===state.checked;
 state=d;
 const dbChanged=d.dbRevision&&d.dbRevision!==db.revision&&await loadDB().catch(()=>false);
 if(hash!==d.hash||dbChanged){
  const before=marketItem()?.name,openTrial=skillDraft();
  hash=d.hash;Object.assign(P,d.profile);
  if(before!==marketItem()?.name)pasted='';
  draft=null;render(true);document.title=(P.hero||J.hero)+' · 异界手记';
  restoreSkillDraft(openTrial,changes);
  if(modal.open&&modal.querySelector('.explain'))basis()
 }
 hasSync=true;status='已同步 '+stamp(d.checked);
 scheduleCoach();
 if(requested)message=(same?'刚刚已检查 · '+stamp(d.checked):changes.length?'已同步 · '+changes.slice(0,4).join('，')+(changes.length>4?' 等 '+changes.length+' 项':''):d.profile.talents?.stale?'已同步 · 天赋暂未更新':'已同步 · 角色数据无变化')+'\n'+(activeAdvice()?.report.steps[0].title||'在 AI 顾问中生成下一步计划');
 }catch{hasSync=false;status='同步失败 · 缓存'}
 finally{busy=false;badge();if(requested){requested=false;notifySync(message)}}
}

const heading=(n,t)=>`<div class="page"><h1>${pages[n]}</h1><p>${t}</p></div>`;
function pic(g,skill=false){
 if(g.empty)return icon('gear');
 const url=g.src;
 return url?`<img src="${url}" alt="" onerror="this.hidden=true">`:icon(skill?'skills':'gear')
}
function gearInfo(i){const g=P.gear[i];
 show(`<div class="row equip"><div class="tile">${pic(g)}</div><div><small>${(g.slot==='Offhand'?'副手':slots[g.slot])||g.slot}</small><h2>${g.name}</h2></div></div><p>${g.props}　${g.req}</p><div class="mods">${g.mods.join('<br>')}</div><p>${g.runes.join(' · ')}</p>`)}
function ringMods(){return resNames.slice(0,3).map(name=>(currentRing()?.mods||[]).reduce((sum,m)=>sum+((m.includes(name+'抗性')||m.includes('所有元素抗性'))?Number(m.match(/\+(\d+)%/)?.[1]||0):0),0))}
const ringGoal=()=>ringMods().map((x,i)=>Math.max(0,75-P.res[i]+x));
function calc(){
 const old=ringMods(),inputs=$$('.numbers input'),s=inputs.map((f,i)=>P.res[i]-old[i]+Number(f.value));
 $('#result').innerHTML=s.map((n,i)=>`<b style="color:${colors[i]}">${['火','冰','电'][i]}抗 ${Math.min(n,75)}%　${n<75?'差 '+(75-n)+'%':'达标'}</b>`).join('');
}
function gear(){
 const ring=currentRing();
 return heading('gear','点击装备查看词缀和符文。试算只在网页内进行。')+
 (ring?`<section class="panel content calculator">${title('gear','换'+slots[ring.slot]+'试算','<button class="more" onclick="ringGoal().forEach((v,i)=>$$(\'.numbers input\')[i].value=v);calc()">填入满抗目标</button>')}
 <p>卸下「${ring.name}」会扣除火、冰、电抗 ${ringMods().join(' / ')} 个百分点。输入新戒指各项总抗性，包含基底与全抗。</p>
 <div class="numbers">${ringGoal().map((v,i)=>`<label>${resNames[i]}抗性 % <input type="number" step="1" min="0" max="300" value="${v}" oninput="calc()"></label>`).join('')}</div>
 <div id="result" aria-live="polite"></div><small>按当前面板上限 75% 保守估算。分享页不显示溢出抗性，特殊转换与临时增益请进游戏复核。</small></section>`:'')+
 `<div class="items">${P.gear.map((g,i)=>[g,i]).sort(([a],[b])=>Object.keys(slots).indexOf(a.slot)-Object.keys(slots).indexOf(b.slot)).map(([g,i])=>`<button class="panel item" onclick="gearInfo(${i})"><div class="tile">${pic(g)}</div><div><small>${(g.slot==='Offhand'?'副手':slots[g.slot])||g.slot}</small><h3>${g.name}</h3><small>${g.base}</small></div>${icon('next')}</button>`).join('')}</div>`
}
function skills(){const order=['灵体：混沌狂热者','元素要害','苦痛奉献','寒霜爆','魔侍祭司','召唤炽焰猎犬','恶魔术士','纪律'];
 return heading('skills','当前智慧 '+P.int+'　·　力量 '+P.str+'　·　敏捷 '+P.dex+'　·　精魂上限 '+P.spirit)+
 `${typeof squireUI!=='undefined'?squireUI.panel():''}${witchPanel()}${dbHeader()}${dpsPanel()}${pobPanel()}<div class="skillset">${[...P.skills].sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name)).map(g=>{
 const hint=hintFor(g);
 return `<section class="panel content"><div class="skillHead">${pic(g,true)}<h2>${g.name}</h2><em>Lv. ${g.level}</em></div>
 <div class="gems">${g.supports.map(x=>`<span>${dbGemLink(x,true)}</span>`).join('')}${'<span class="empty">空槽</span>'.repeat(Math.max(0,g.count-g.supports.length))}</div><small>需求　${g.req}</small>${hint?'<p>'+hint+'</p>':''}${dbSkill(g)}</section>`}).join('')}</div>
 <div class="sources">${external('https://poe2db.tw/cn/Bind_Spectre','灵体等级需求')}${external('https://poe2db.tw/cn/Heightened_Curse','强效诅咒')}</div>`}
function logPage(){
 const list=historyList(),old=list[0];
 return heading('history','仅在检测到数据变化时新增记录，相同数据不会重复写入。')+`<div class="panel content gains">${vals.map(([ic,n,k,c])=>`<div style="--c:${c}">${icon(ic)} ${n}<strong>${P[k]-old[k]>0?'+':''}${P[k]-old[k]}</strong></div>`).join('')}</div>
 <section class="panel content log">${list.reverse().map((o,i)=>`<article><em>Lv. ${o.level}</em><div><small>${o.when?stamp(o.when,true)+' · WeGame':'手动归档'}</small><h3>生命 ${o.life}　护盾 ${o.es}　精魂 ${o.spirit}</h3><div>火 / 冰 / 电 / 混沌　${o.res.join('%　')}%</div><p>${o.note}</p></div></article>`).join('')}</section>`}
function render(refresh=false){
 const id=location.hash.slice(1),key=Object.hasOwn(pages,id)?id:'home';
 const oldFields=refresh&&document.activeElement?.matches('.numbers input')?$$('.numbers input').map(e=>e.value):[],y=window.scrollY;
 $$('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+key));
 if((typeof talentPage!=='function'||typeof buildStudio!=='function'||typeof buildKit==='undefined')&&['coach','talents'].includes(key)){
  app.innerHTML='<section class="panel content"><h2>构筑模块尚未载入</h2><p>'+serviceNotice+'</p>'+more('home','返回总览')+'</section>';return
 }
 app.innerHTML=({home:()=>hero()+'<div class="grid">'+mapPanel()+tasks()+'</div>'+resistance(),coach,talents:()=>talentPage(),atlas,season,gear,market,skills,history:logPage})[key]();
 if(key==='skills')initWitch();
 if(typeof squireUI!=='undefined'&&['market','skills'].includes(key))squireUI.init();
 if(key==='coach')initCoach();
 if(key==='talents')initTalents();
 count();
 if($('#quickBuy'))prepPicks();initMarket();
 if($('#result')){oldFields.forEach((v,i)=>$$('.numbers input')[i].value=v);calc()}
 if(!refresh)modal.close();window.scrollTo(0,refresh?y:0)
}
boot();

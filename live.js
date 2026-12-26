// Source-checked quest graph. An index is a display order, not an in-game coordinate.
const questSources={
  steps:['https://poe2db.tw/cn/Legacy_of_the_Precursors','先驱者的遗产 · 任务表'],
  patch:['https://poe2db.tw/cn/Version_1.0.0','1.0 终局改动'],
  nodes:['https://poe2db.tw/cn/Atlas_passive_skill','异界天赋词条'],
  stones:['https://poexile.com/news/2026-12-12-maxroll-atlas-tips/','PoExile · 引路石攻略'],
  passives:['https://poe2source.com/learn/poe2/endgame/atlas-passive-tree','PoE Source · 图鉴加点'],
  end:['https://poexile.com/news/2026-12-07-seoks-endgame-first/','PoExile · 机制路线']
};
const citeQuest=k=>external(...questSources[k]);
const parts=['进入要塞','东西通道','起源之塔'];
const routeBook=[
 ['首张地图','首张地图','在塔庙避难所找多里亚尼，领取引路石。用地图装置开启相连的可用地图，完成地图后回去交谈。','任务变为前往先驱高塔。','已经开过图？直接点图上与你任务栏相符的地名。'],
 ['先驱高塔','先驱高塔','追踪「先驱者的遗产」，沿已开放的连线向高塔推进。完成高塔地图，和多里亚尼交谈，再激活先驱灯塔。','任务指向远古通道。','经过普通地图时用较低阶引路石，把好石头留给有把握的强力首领。'],
 ['远古通道','远古通道','在通道内找到四个控制杆，全部拉下后走到中央平台。召唤多里亚尼，交谈后启动先驱灯塔。','出现前往燃石巨塔的目标。','进度卡在 3/4 时回头检查岔路，先找齐控制杆。'],
 ['燃石巨塔','燃石巨塔','进入巨塔探索，找到多里亚尼交谈。看到两侧通道目标后，先走离你已解锁地图较近的一侧。','西方通道和东方通道成为任务目标。','两侧最终都要完成。下方的编号仅用于查找。'],
 ['西方通道','西方通道','找齐四个控制杆，在中央平台击败先驱解离者。乘电梯上去，点亮先驱灯塔。','通往西方谜题大厅的任务出现。','已经完成东方一侧也能从这里接着走。'],
 ['西方大厅','西方谜题大厅','进入西方谜题大厅，击败吉恩诺伯爵。按任务提示返回远古谜团，拾取远古危机碎片。','拿到远古危机碎片。','确认捡到碎片再离开。若东侧还没打，接着去东方通道。'],
 ['东方通道','东方通道','检查通道内的四个控制杆。在中央平台击败先驱萃取者，搭电梯激活先驱灯塔。','通往东方谜题大厅的任务出现。','东西两侧可以交换顺序。'],
 ['东方大厅','东方谜题大厅','前往东方谜题大厅，击败这里的多里亚尼。按任务提示返回远古谜团，拾取风蚀危机碎片。','拿到风蚀危机碎片。','还有西侧碎片没拿时，从西方通道接着走。'],
 ['灰烬仲裁官','灰烬仲裁官','两侧谜题大厅完成后回燃石巨塔，和多里亚尼交谈。按任务提示激活封印通道，在竞技场击败灰烬仲裁官。','调查第四敕令，再按提示乘电梯并和多里亚尼交谈。','通道尚未开启时，先核对两侧任务、拾取记录和装置提示。'],
 ['起源之塔','起源之塔','前往起源之塔，在塔内召唤多里亚尼并交谈。接下来分别去长老殿堂和主母殿堂。','任务要求探索两座殿堂。','两座殿堂的先后顺序可以自行选择。'],
 ['长老殿堂','长老殿堂','击败火花哨兵菲克斯，激活远古奇物。确认拾取起源火花。','已取得起源火花。','若已拿到起源摇篮，两件材料就齐了。'],
 ['主母殿堂','主母殿堂','击败摇篮哨兵菲亚，激活远古奇物，拾取起源摇篮。','已取得起源摇篮。','另一件材料起源火花来自长老殿堂。'],
 ['反应堆','先驱反应堆','返回起源之塔，按任务提示与多里亚尼交谈。把起源火花和起源摇篮放进反应堆并激活。','拾取起源核心。','确认核心已拿到，再上塔进入最后一战。'],
 ['神圣仲裁官','神圣仲裁官','登上起源之塔，放置起源核心并击败神圣仲裁官。按任务提示返回营地找多里亚尼交任务。','「先驱者的遗产」显示完成。','之后补齐图鉴点数，再挑一种喜欢的终局机制深入。']
];
const requires=[[],[0],[1],[2],[3],[4],[3],[6],[5,7],[8],[9],[9],[10,11],[12]];
const chapter=i=>i<4?0:i<9?1:2;
function routeState(){
 const book=saved.journey10||{};
 return {at:routeBook[book.at]?Number(book.at):0,done:new Set((book.done||[]).filter(n=>Number.isInteger(n)&&routeBook[n])),east:!!book.east,mother:!!book.mother};
}
function roadOrder(b){
 return [0,1,2,3,...(b.east?[6,7,4,5]:[4,5,6,7]),8,9,...(b.mother?[11,10]:[10,11]),12,13]
}
function earlier(i){return [...new Set(requires[i].flatMap(n=>[n,...earlier(n)]))]}
function nextDestination(b){
 const i=b.at,order=roadOrder(b);
 if(i===5||i===7){
  const pair=i===5?[6,7]:[4,5];
  if(!b.done.has(pair[1]))return b.done.has(pair[0])?pair[1]:pair[0];
  return 8
 }
 if(i===10||i===11){const other=21-i;return b.done.has(other)?12:other}
 return order.slice(order.indexOf(i)+1).find(n=>!b.done.has(n))??order.find(n=>!b.done.has(n))??null;
}
function saveRoad(b){
 saved.journey10={...b,done:[...b.done]};save();
 const top=window.scrollY;
 const el=$('#questBook');
 if(el)el.outerHTML=mapPanel(location.hash==='#atlas');
 window.scrollTo(0,top)
}
function goQuest(n){
 const b=routeState();if(!routeBook[n])return;
 b.at=n;saveRoad(b)
}
function markRoad(){
 const b=routeState();
 if(b.done.has(b.at)){b.done.delete(b.at);saveRoad(b);return}
 b.done.add(b.at);
 if(b.at===4||b.at===6)b.east=b.at===6;
 if(b.at===10||b.at===11)b.mother=b.at===11;
 const next=nextDestination(b);
 if(next!==null)b.at=next;
 saveRoad(b)
}
function catchUp(){
 const b=routeState(),ids=earlier(b.at).filter(n=>!b.done.has(n));
 if(!ids.length)return;
 show(`<h2>补记前置任务</h2><p>将把以下 ${ids.length} 步标为已完成，当前步骤保持不变。</p><p>${ids.map(n=>routeBook[n][1]).join('、')}</p><button class="gold" id="confirmRoad">确认补记</button>`);
 $('#confirmRoad').onclick=()=>{ids.forEach(n=>b.done.add(n));modal.close();saveRoad(b)}
}
function roadArt(b){
 const xy=[[12,14],[37,14],[62,14],[87,14],[17,39],[48,39],[17,56],[48,56],[83,47.5],[12,81],[37,73],[37,90],[63,81],[87,81]];
 return `<div class="roadArt" role="group" aria-label="按任务选择地标，连线代表任务顺序">
 <svg viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true">
 <defs><pattern width="88" height="97" id="stars" patternUnits="userSpaceOnUse"><g fill="#feedd1"><circle cx="8" cy="9" r="1"/><circle cx="51" cy="58" r=".65"/><circle cx="28" cy="77" r=".85"/><circle cx="84" cy="29" r=".75"/></g></pattern></defs>
 <rect width="400" height="400" fill="url(#stars)" opacity=".34"/>
 <g fill="none" stroke="#b9965e" opacity=".16"><circle cx="196" cy="202" r="182"/><circle cx="196" cy="202" r="178" stroke-dasharray="1 5" stroke-width="5"/><circle cx="196" cy="202" r="107"/><path d="M196 7V400 M0 202H400 M54 60 338 344 M54 344 338 60"/></g>
 <g fill="none" stroke="#a98c60" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="3 5">
 <path d="M48 56H348 Q392 56 392 84V97Q392 109 378 109H54 Q25 109 25 132V207 Q25 224 68 224H192 Q234 224 249 206T332 190 M25 156H192 Q234 156 249 174T332 190"/>
 <path d="M332 190 Q386 190 386 212V242Q386 263 365 263H35Q13 263 13 282V305Q13 324 48 324 C99 324 93 292 148 292S200 324 252 324H348 M48 324C99 324 93 360 148 360S200 324 252 324"/>
 </g><g fill="#dbb374"><path d="M101 105l-8 4 8 4zm198 154-8 4 8 4zM94 52l8 4-8 4zm100 0 8 4-8 4zm100 0 8 4-8 4zM127 152l8 4-8 4zm0 68 8 4-8 4zm169 100 8 4-8 4z"/></g></svg>
 ${xy.map(([x,y],i)=>`<button style="left:${x}%;top:${y}%" class="landmark ${b.done.has(i)?'visited':''}" aria-label="${routeBook[i][1]}${b.done.has(i)?'，已完成':''}" aria-pressed="${b.at===i}" onclick="goQuest(${i})" data-step="${i}"><i>${b.done.has(i)?icon('check'):s2(i+1)}</i><span>${routeBook[i][0]}</span></button>`).join('')}
 </div>`
}
function mapPanel(wide=false){
 const b=routeState(),i=b.at,r=routeBook[i],next=nextDestination(b);
 const branch=(i===3?[4,6]:i===9?[10,11]:[]).filter(n=>!b.done.has(n));
 const prior=earlier(i).filter(n=>!b.done.has(n)),all=b.done.size===routeBook.length;
 return `<section class="panel journey" id="questBook">
  ${title('atlas',wide?'先驱者的遗产':'异界路线',wide?'<span class="questCount">已记 '+b.done.size+' / 14 步</span>':more('atlas','攻略与来源'))}
  <div class="roadLayout">${roadArt(b)}
  <div class="roadText"><div class="eyebrow">${parts[chapter(i)]}　·　${s2(i+1)} / 14</div>
  <h3>${r[1]}</h3><p>${r[2]}</p>
  ${wide?`<div class="checkpoint"><b>完成标志</b><p>${r[3]}</p><small>${r[4]}</small></div>`:''}
  <div class="roadNext">${all?'主线已记录完成':branch.length?'可任选一侧先走':next!==null?'接下来':''}
  ${(branch.length?branch:next===null||all?[]:[next]).map(n=>`<button onclick="goQuest(${n})">${routeBook[n][1]} ${icon('next')}</button>`).join('')}</div>
  <div class="roadButtons"><button class="gold" onclick="markRoad()">${b.done.has(i)?'撤销完成':'标记完成'}</button>
  <select aria-label="按当前任务定位" onchange="goQuest(Number(this.value))">${routeBook.map(([a,n],j)=>`<option value="${j}" ${i===j?'selected':''}>${b.done.has(j)?'✓ ':''}${s2(j+1)} · ${n}</option>`).join('')}</select></div>
  ${prior.length?`<button class="more catch" onclick="catchUp()">补记已做过的前置任务（${prior.length}）</button>`:''}
  <small class="roadLegend">${wide?'金色为所选步骤，绿色为已完成。图中连线表示任务顺序，方位以游戏为准。':'1.0 主线示意 · 点选当前任务，手动记录进度。'}</small>
  ${wide?`<div class="sources">${citeQuest('steps')}</div>`:''}</div></div></section>`
}
function atlas(){
 return heading('atlas','选择游戏任务栏里的地名，查看怎么走、需要拿什么以及下一站。每个构筑单独记进度。')+mapPanel(true)+
 `<div class="roadTips">
 <section class="panel content">${title('pin','走哪张图')}<h3>赶进度还是补图鉴点？</h3><p>赶主线时，比较东西两侧还隔几张未通图，先走短线。缺图鉴点时，优先清顺路的要塞图标。两侧最终都要走，离开谜题大厅前先确认拿到了碎片。</p><div class="sources">${citeQuest('patch')}</div></section>
 <section class="panel content">${title('skills','图鉴怎么点')}<h3>先补引路石掉落</h3><p>核心图鉴共 75 点，来源是要塞图标地图和任务目标。建议先搜「万古统治」，随后看「万古污染」。打稀有怪稳定后再考虑「万古激化」。</p><div class="sources">${citeQuest('nodes')}${citeQuest('passives')}</div></section>
 <section class="panel content">${title('gear','引路石怎么用')}<h3>低阶铺路，高阶留给首领</h3><p>路过的普通图用低阶石。较高阶石留给能稳定击败的强力地图首领。缺石时找多里亚尼购买，或用重铸台把三颗同阶石合成一颗高一阶的石头。</p><div class="sources">${citeQuest('stones')}</div></section>
 </div><section class="panel content after">${title('history','主线之后','<small>国服 1.0 · 核对于 2026.12.14</small>')}<p>核心图鉴还有空缺时，先回要塞补图标地图与任务。之后想集中清怪可选深渊，喜欢挑选奖励可做仪式。征服者赛季解锁指挥官后，可分配富余部队和引路石，让他们收集奖励。</p><div class="sources">${citeQuest('end')}${citeQuest('patch')}</div></section>`
}
// Independent substitutions. Keep every parsed original stat as a floor.
const gainLabel=g=>Object.entries(g).map(([k,n])=>(k==='es'?'装备护盾':tradeNames[k].replace('总',''))+' +'+n+(rkeys.includes(k)?'%':'')).join(' · ');
const slotName=g=>g.slot==='Offhand'?g.kind||'副手':slots[g.slot];
function tradeBreakdown({g,v,gains}){
 if(g.empty)return '<p>分享页未显示这个部位。若实际穿着装备，先核对卸下它会失去哪几条词缀。</p>';
 const old=itemValues(g),gm=gemGoal();
 const keys=Object.keys(v).filter(k=>v[k]>0&&(gains[k]||old[k]>0)).sort((a,b)=>Number(!!gains[b])-Number(!!gains[a]));
 if(!keys.length)return '';
 const rows=keys.map(k=>{
  const unit=rkeys.includes(k)||['esRate','move'].includes(k)?'%':'';
  const gain=v[k]-old[k];
  return `<tr><td>${tradeNames[k]}</td><td>${old[k]}${unit}</td><td>${v[k]}${unit}</td><td>${gain?'+'+gain+unit:'保留'}</td></tr>`
 }).join('');
 const top=rkeys.slice(0,3).filter(k=>gains[k]>0).sort((a,b)=>gains[b]-gains[a])[0];
 const notes=[];
 if(top){
  const current=P.res[rkeys.indexOf(top)],after=Math.min(75,current+gains[top]);
  const name=tradeNames[top].slice(1);
  notes.push(`预计${name}从 ${current}% 到 ${after}%。${old[top]>0?'旧装已占 '+old[top]+'%，只买带 '+gains[top]+'% '+name+'的替代品，换上约为 '+(current-old[top]+gains[top])+'%。':''}`)
 }
 if(gm&&gains.int){
  const future=P.int+gains.int;
  const tiers=Object.entries(levels).filter(([n,[lv,x]])=>+n>gm.current&&lv<=P.level&&x>P.int&&x<=future);
  if(tiers.length){
   const [n,[,need]]=tiers.at(-1);
   notes.push(`预计智慧 ${P.int} → ${future}，达到 ${n} 级灵体的 ${need} 智慧门槛。升级仍需相应宝石。`);
   if(tiers.length>1){const [prev,[,low]]=tiers.at(-2);notes.push(`预算紧时，可先按 ${prev} 级灵体筛选，智慧下限可从 ${v.int} 降到 ${old.int+low-P.int}。先确认其他装备和技能的需求。`)}
  }
 }
 if(gains.es)notes.push('这里比较单件装备的护盾。人物面板还受天赋、智慧和其他加成影响。');
 return `<div class="swapMath"><table><thead><tr><th>词缀</th><th>旧装</th><th>筛选值</th><th>净增</th></tr></thead><tbody>${rows}</tbody></table>${notes.map(s=>'<p>'+s+'</p>').join('')}<small>按单件替换和已识别词缀估算，不含抗性溢出及条件效果。</small></div>`
}
function picksView(){
 const {picks,goals}=upgradePlan();
 if(!picks.length)return '<p class="emptyPlan">'+(goals.length?'当前目标缺少适合的单件替代方案。':'已达到设定目标。')+'可在下方自选部位。 <button onclick="prefs()">配置目标</button></p>';
 return `<div class="recHead"><div><b>单件换装试算</b>　<small>${P.hero||J.hero} · Lv. ${P.level} · ${league()}</small></div><button class="more" onclick="prefs()">目标与预算 ${icon('next')}</button></div>
 <p class="marketFine">${activeAdvice()?.report.pick==='none'?'AI 暂未建议购买。下列试算仅供比较。 ':''}<span id="planLimit"></span> 找不到完整目标时，先搜核心词缀或扩大范围。放宽后请核对损失、装备需求和咒符位。库存以市集为准。</p>
 <div class="plans">${picks.map(({g,v,gains,ai},i)=>`<section class="panel plan ${marketItem().slot===g.slot?'chosen':''}">
 <div class="planTop"><div class="tile">${pic(g)}</div><div><small>${ai?'AI 筛选':'方案 '+(i+1)} · 替换${slotName(g)}</small><h3>${g.name}</h3></div></div>
 <b>${ai?'AI 指定条件':gainLabel(gains)||'保留现有属性'}</b><p>${labels(v)}</p><small id="offerStatus${i}">${offerDetail(g,v)}</small>
 <details class="swapWhy"><summary>换上能提升多少？</summary>${!ai&&!pointSummary()?tradeBreakdown({g,v,gains}):'<p>'+offerDetail(g,v)+'。粘贴具体物品可比较数值。</p>'}</details>
 <div class="buyrow">${linkBuy('plan'+i,'一键搜索')}<button onclick="applyFocusedSearch(${i})">调条件</button></div>
 <div id="alternatives${i}" class="alternatives"></div></section>`).join('')}</div>`
}
function prepPicks(){refreshOffers()}

// 1.0 campaign, stronghold and endgame are independent of the Atlas journal.
const seasonSources={
 notes:['https://pathofexile2.com/news/683','GGG · 1.0 公告'],
 cn:['https://poe2db.tw/cn/Version_1.0.0','编年史 · 中文公告'],
 units:['https://poe2db.tw/cn/Conquerors_of_Wraeclast_league','编年史 · 部队与建筑'],
 craft:['https://poe2db.tw/cn/Conquerors_of_Wraeclast_items','编年史 · 材料原文'],
 vault:['https://www.poe-vault.com/poe2/guides/conquerors-of-wraeclast','PoE Vault · 战役与派遣'],
 army:['https://poexile.com/factions/guide/your-army/','PoExile · 布阵'],
 castle:['https://poexile.com/factions/guide/take-a-castle/','PoExile · 夺城'],
 cmd:['https://poexile.com/factions/guide/commanders/','PoExile · 指挥官'],
 forge:['https://poexile.com/factions/guide/reforging/','PoExile · 重铸'],
 reward:['https://pathofexile2.com/news/1396','GGG · 挑战奖励']
};
const lessons=[
 ['招兵与补给','先让瓦瑞克的第一场战役开起来','剧情途中',
 ['回城找瓦瑞克，打开战役列表。查看可选任务所需的补给和兵力，先挑能稳定完成的一场。','缺补给时，沿剧情地图找由怪物守着的补给点，清掉守卫再拾取。缺兵种时，检查地图上还没完成的招募地点与支线。','回瓦瑞克处招募部队，打开部署界面。留一部分金币给战后补员，别把所有资源都投在单一兵种上。'],
 '已有一支能部署的队伍，并能进入战场。','已经进异界却没带过兵？先找瓦瑞克检查未完成的战役，单靠人物等级无法判断赛季剧情。',['notes','cn','army']],
 ['布阵与战斗','根据敌方阵容调整前后排','进入战场',
 ['部署前看敌人的类型和战力。把预备队拖到空位上，检查是否达到开战要求。','远程敌人多，先派能抵御远程攻击的前排。遇到亡灵，可用流浪骑士。治疗单位要贴近需要恢复的队友。','开战后观察最先倒下的一侧。优先处理威胁后排的敌人，结束后再按损失补员。'],
 '打完一场战役，能说出下场最需要补哪一种兵。','面板战力高也可能损失惨重。先针对敌人调整站位，别只加人数。',['units','army','vault']],
 ['阵营与据点','先稳定补员，再升级精锐','进入终局',
 ['沿赛季任务找到瓦瑞克，进入据点选择界面。对照下方三个阵营的基础兵种，再在游戏内决定。','优先查看本阵营建造费用为零的招募建筑。建好后等兵源产出，再用金币招募。建筑费用和招募费用分开算。','打一次低风险战役。若前排最先耗尽，补前排产能。若库存充足却招不起兵，先留金币，暂缓扩大生产。'],
 '能从据点招募基础兵，且有资源补回一次战损。','查看建筑说明里的「招募」「提高产出速度」「训练」。训练建筑需要对应的基础兵。',['units','cn','vault']],
 ['剧情攻城','打完城外战斗，还要进城拿钥匙','终局赛季剧情',
 ['在异界追踪瓦瑞克的赛季剧情，查看任务城堡的战力、补给与部署要求。普通异界主线进度另外记录。','若战役要求破门，把攻城单位部署在城门对面，分一队保护它。优先清理绕向攻城单位的敌人。','击败守军和指挥官后进城找首领。拾取宝库钥匙，开宝库再离开。沿后续剧情推进到血之领主相关任务。'],
 '已领取宝库战利品，并检查瓦瑞克的新任务和指挥官入口。','城外打赢却没有奖励时，检查城门、城内首领和掉落的钥匙。尚未开放全服争夺时先推进赛季终局剧情。',['cn','vault','castle']],
 ['指挥官派遣','先派一趟短路线，回来算战损','指挥官解锁后',
 ['在异界选已解锁的指挥官，分给他一支部队和富余引路石。优先挑相邻的低风险区域，自己推进任务要用的石头先留着。','确认目的地再派出。路线越分散，赶路越久。第一趟先不加稀有碑牌，观察完成时间与损失。','在完成地点查看战利品图标并领取物品。比较出发前后的兵源，补员跟得上再延长路线或加碑牌。'],
 '完成一次派遣并领回物品，据点仍有可用预备队。','没有指挥官入口就回查首座终局剧情城堡和据点任务。停止推进时检查兵源和引路石队列。最多可招募三名，按游戏解锁为准。',['cmd','vault','units']],
 ['宝库与重铸','先辨认材料，再决定是否重铸','拿到材料后',
 ['先看物品类别、物品等级与材料限制。用下方速查核对材料是替换词缀还是提升阶级。','准备一件备用稀有装备。替换类材料会把选中的旧词缀变成熔炉印记。要保留的词缀不要选。','到赛季重铸台核对全部印记再确认。替换结果是随机分裂词缀，之后会锁定。按一次重铸机会规划，结果未必提升。'],
 '能区分替换与升阶，知道哪些词缀必须保留。学会即可勾选，无须实际消耗材料。','需要指定抗性时优先试算或搜市集。随机词缀无法保证补到短缺项。',['craft','forge','cn']],
 ['全服争夺','从己方城堡出发，选一座可攻的城','完成赛季终局剧情后',
 ['查看阵营影响力和城堡归属。己方城堡可作为异界探索起点。先找相邻的敌方城堡，查看保护状态和战力。','优先完成与目标相连的任务。检查攻城入口是否开放、是否已有玩家进攻，并按城堡面板要求配置军队。','击败守军、指挥官和城内首领后，核对归属变化。查看稀有度加成与开放的特殊地图，决定继续探索还是补兵。'],
 '能从阵营城堡开始探索，并能判断目标为什么能打或不能打。','想拿外观时另查游戏内挑战面板。完成 2、4、6、8 项挑战可分阶段领取领主誓约套装部件。教学勾选不会发放奖励。',['notes','cn','castle','reward']]
];
const camps=[
 ['艾兹麦','兵营 I','艾兹麦士兵','缺前排可看兵营 II 提高产出。缺远程可看射箭场 I。对付亡灵可看钢铁大厅 I 招募流浪骑士。'],
 ['马拉克斯','标枪练场 I','法里顿标枪手','先补近战可看矛兵营 I。已有女矛兵后再看赤卫兵营 I，训练重装步兵。需要整体产能时看贸易站。'],
 ['卡鲁','渔村 I','鱼叉能手','缺近战可看帕寨要塞 I 招募卡鲁战士。准备走翠玉晋升时先看翠玉采石场，再按兵种查对应建筑。']
];
const seasonState=()=>saved.conquest10||{};
const seasonIndex=()=>lessons[seasonState().at]?Number(seasonState().at):P.level>=60?2:0;
const seasonDone=()=>lessons.map((_,i)=>!!seasonState().done?.[i]);
const seasonLink=()=>/瓦尔克拉斯征服者/.test(P.league||J.league)?`<a class="seasonLink" href="#season">赛季策略 ${icon('next')}</a>`:'';
function changeLesson(changes,jump=false){
 saved.conquest10={...seasonState(),...changes};save();render(true);
 if(jump)$('#lesson').scrollIntoView({block:'start'})
}
function markLesson(){
 const done=seasonDone(),i=seasonIndex();done[i]=!done[i];changeLesson({done})
}
function teachingAid(i){
 if(i===1)return `<div class="aid"><strong>布阵示例 · 敌方远程较多</strong><div class="formation"><span>前排</span><b>持盾</b><b>近战</b><b>持盾</b><span>后排</span><b>远程</b><b>暮光会祭司</b><b>远程</b></div>按实际可用格子调整，让祭司相邻的友军持续回血。${vocation().special?'你的狂热者负责远程输出。人物尽量留在前排后方，从侧面处理漏怪。':''}</div>`;
 if(i===5)return `<div class="aid"><strong>常见材料速查 · 基础示例</strong><table><thead><tr><th>部位</th><th>替换</th><th>升阶</th></tr></thead><tbody><tr><td>护甲、腰带</td><td>猩红之皮</td><td>赤红之革</td></tr><tr><td>戒指、项链</td><td>赤红之金</td><td>赤红之银</td></tr><tr><td>武器、箭袋</td><td>赤红之铁</td><td>赤红之铜</td></tr></tbody></table>${vocation().active?'你的召唤装应优先保住召唤等级、精魂和达标抗性。':''}</div>`;
 return ''
}
// Local comparison tools. No campaign progress is inferred from level or reading history.
const fieldNotes=[
 ['缺兵、缺钱，还是没有补给？','先看哪个数卡住了下一场战役。战力够而补给不足时，继续招兵只会占用金币。','战力不足且有库存，先招能克制当前敌人的部队。招募栏里没有目标兵种，再回地图看招募点和未完成的支线。','补给不足就先清守卫、拿补给。打完后记下本场消耗，下一场开打前留出一次补员的钱。'],
 ['先定位哪一路在掉兵','前排在接敌前就大批减员，先看敌军远程占比。让能抵御远程的单位顶住这一路，再观察战损是否下降。','打亡灵时可以把流浪骑士换到主攻方向。治疗看相邻格，暮光会祭司站得靠后却没挨着承伤单位，前排仍吃不到治疗。','后排先倒时回看哪一侧被绕过。下一场只调这一侧，比较同类战役的损失，先别同时换掉整套阵容。'],
 ['下一笔补给投在哪？','同一种兵连续两场招空、金币还有余量，才值得扩产。招募栏里还有兵却买不起，先留补给。兵力充足但前排很快溃散，先查兵种克制和站位。'],
 ['攻城失败，先分清在哪个阶段','还没进场，检查目标属于剧情还是全服争夺。剧情看瓦瑞克任务，全服目标还要检查相连任务、保护状态和是否已有玩家进攻。','破门前失败，优先看攻城单位有没有对准城门、哪一侧先失守。下一次把部队集中在需要保护的路线。','进城后才失败，回查人物的首领战生存与输出。继续扩充预备队，未必能解决这个阶段的问题。'],
 ['这条线能不能连续派？','拿同一条短路线测两趟，每次只看一种最容易耗尽的兵。优先记录实际损失和同一时段能招到的数量，再决定是否延长路线。'],
 ['动这条词缀，要付出什么？','先在游戏里确认材料可用的部位、物品等级和词缀类型。普通替换、升阶和鲜血印记的结果不同。','把准备替换的词缀按零收益估算一次。如果会导致技能失效、召唤数量下降或抗性跌破目标，就先找替代装备。','替换类印记会占掉原词缀。确认后结果随机且会锁定。需要精准属性时，先比较市集里同等底子的价格。'],
 ['选城先看路线价值，再看守军战力','如果只是开图，先查己方已占城堡能否直接作为目标附近的探索起点。有现成起点时，可以省掉一场攻城的战损。','如果要争夺新城，先排除受保护、正在被打、相连任务没清完的目标。对剩余目标比较要清几张图、门槛战力和补兵时间。','以城堡面板的开战要求为准。达到门槛只说明能进场。把同类城堡上次的实际战损扣掉，再判断是否还有足够的兵继续派遣。']
];
const campPlans=[
 [['兵营 I',0,'招募艾兹麦士兵','前排供应的起点。招得到却付不起金币，暂缓扩建。'],['射箭场 I',2000,'招募艾兹麦神射手','前排能站住，敌人清得慢，再补远程。'],['兵营 II',5200,'提高士兵产出','基础士兵经常招空、金币有余时再投。'],['钢铁大厅 I',5500,'招募流浪骑士','近期连续打亡灵时，比较骑士与基础士兵的战损。']],
 [['标枪练场 I',0,'招募法里顿标枪手','先建立远程兵源。'],['矛兵营 I',1600,'招募法里顿女矛兵','远程被贴身时先补近战。'],['赤卫兵营 I',2800,'女矛兵转重装步兵','要有女矛兵可训练，别把这笔预算当作新增兵源。'],['标枪练场 II',4400,'提高标枪手产出','如果先耗尽的是女矛兵，优先看矛兵营 II。']],
 [['渔村 I',0,'招募鱼叉能手','先开基础兵源。'],['帕寨要塞 I',2000,'招募卡鲁战士','缺常规近战时先看这里。'],['翠玉采石场 I',2000,'产出翠玉','准备走翠玉晋升时再投，不会直接给你增加前排。'],['渔村 II',5000,'提高鱼叉能手产出','确认鱼叉能手经常招空，且金币能跟上。']]
];
function fieldRecord(k){const s=seasonState().figures?.[k];return Number.isSafeInteger(s)&&s>=0&&s<=1e9?s:''}
function fieldInput(k,l,placeholder){
 return `<label>${l}<input type="number" min="0" max="1000000000" step="1" inputmode="numeric" placeholder="${placeholder}" value="${fieldRecord(k)}" oninput="recordNumber('${k}',this)"></label>`
}
function recordNumber(k,el){
 const b=seasonState(),v=el.valueAsNumber;
 b.figures={...b.figures,[k]:el.validity.valid&&Number.isSafeInteger(v)?v:null};
 saved.conquest10=b;save();
 if($('#fieldOutput'))$('#fieldOutput').innerHTML=fieldOutput(seasonIndex())
}
function fieldOutput(i){
 const money=fieldRecord('supply');
 if(i===2){
  const id=seasonState().camp||0;
  return `<table><thead><tr><th>建筑</th><th>补给</th><th>当前预算</th><th>作用及选择条件</th></tr></thead><tbody>${campPlans[id].map(([n,c,e,w])=>`<tr><td>${n}</td><td>${num(c)}</td><td class="${money===''?'':money>=c?'pass':'warn'}">${money===''?'—':money>=c?'够用':'差 '+num(c-money)}</td><td><b>${e}</b><br>${w}</td></tr>`).join('')}</tbody></table>
  <small>各行独立比较，只算本级标价。前置建筑、招募金币与训练费用另计，以游戏当前面板为准。</small>`
 }
 const [available,reserve,loss,trained,afford]=['available','reserve','loss','trained','afford'].map(fieldRecord);
 if([available,reserve,loss,trained,afford].includes(''))return '<p>假设一趟损失 30 名，期间可招 22 名，金币只够招 18 名。实际能补 18 名，库存每趟净少 12 名。此时先解决金币缺口。</p>';
 const replacement=Math.min(trained,afford),deficit=loss-replacement,free=available-reserve;
 const cause=trained>afford?'金币先耗尽，提高产出不会改善这一趟的补员。':trained<afford?'可招数量先耗尽，留意对应兵种的产出建筑。':'金币和兵源都要增加，单补一项仍会短缺。';
 const limit=deficit>0&&free>=loss?Math.floor((free-loss)/deficit)+1:0;
 const result=free<0?'先停派。当前兵力已经低于预留量，先补 '+num(-free)+' 名才能恢复预留。':
  available===0?'先停派。当前没有可用兵力。':
  free<loss?`先停派。若先扣战损再补员，第一趟就要动用预留的 ${num(loss-free)} 名。先补齐这部分缺口再出发。`:
  deficit<=0?'按本次记录可补回战损。加长路线前，先用相同条件复测。':
  `若先扣战损再补员，最多连派 ${num(limit)} 趟。第 ${num(limit+1)} 趟会动用预留。仅看每趟补员后的库存，可再跑 ${num(Math.floor(free/deficit))} 趟。${cause}`;
 return `<div class="decision"><strong>每趟可招 ${num(replacement)} 名　·　${deficit>0?'净少 '+num(deficit)+' 名':'可补足'}</strong><p>${result}</p><small>按每趟战损、兵源和可用金币保持不变估算。另需满足游戏内的开战门槛。</small></div>`
}
function tactics(i){
 if(i===2)return `<section class="fieldPanel aid"><div class="tabs">${camps.map(([n],j)=>`<button class="${j===(seasonState().camp||0)?'sel':''}" aria-pressed="${j===(seasonState().camp||0)}" onclick="changeLesson({camp:${j}})">${n}</button>`).join('')}</div><div class="fieldInputs">${fieldInput('supply','可用补给','填入手头的补给')}</div><div id="fieldOutput" aria-live="polite">${fieldOutput(i)}</div></section>`;
 if(i===4)return `<section class="fieldPanel aid"><strong>单兵种战损试算</strong><p>前两格填当前库存和要留给主力的数量。后三格填同一趟的数据，全部按人数算。</p><div class="fieldInputs">${[['available','当前可用','例 120'],['reserve','保留不用','例 60'],['loss','战损','例 30'],['trained','同期可招','例 22'],['afford','金币够招','例 18']].map(x=>fieldInput(...x)).join('')}</div><div id="fieldOutput" aria-live="polite">${fieldOutput(i)}</div></section>`;
 if(i===5){
   const ring=currentRing(),v=ring?itemValues(ring):null;
   const deltas=ring?rkeys.slice(0,3).map((k,j)=>v[k]>0?tradeNames[k].slice(1)+' '+P.res[j]+'% → '+(P.res[j]-v[k])+'%':'').filter(Boolean):[];
   return `${deltas.length?`<div class="decision"><strong>以当前${slotName(ring)}为例</strong><p>如果整件卸下，${deltas.join('，')}。按可见面板保守估算，未计入抗性溢出。重铸单条词缀时，只扣对应数值。</p>${more('market','比较替代品')}</div>`:''}${teachingAid(i)}<p>血瓶只针对指定后缀。里斯瓦血瓶适用于项链或戒指，塞维拉血瓶适用于项链或腰带。两者可用部位并不相同。</p>`
 }
 return teachingAid(i)
}
function season(){
 const i=seasonIndex(),done=seasonDone(),[label,,when,steps,,tip,refs]=lessons[i];
 const [name,...paras]=fieldNotes[i],labels=['招募缺口','兵种与站位','建筑投资','攻城复盘','派遣战损','重铸风险','选城与开图'];
 return `<div class="season strategy"><div class="brief"><div><small>国服 1.0　 /　 瓦尔克拉斯征服者</small><h1>赛季策略</h1></div><span>${seasonLink()?'战役与库存需手动核对':'该构筑未识别到征服者赛季'}</span></div>
 <div class="course"><aside class="panel"><h2>${icon('season')} 机制索引</h2>${labels.map((s,j)=>`<button class="lessonPick" aria-pressed="${i===j}" onclick="changeLesson({at:${j}},true)"><span>${s}<small>${lessons[j][2]}</small></span>${done[j]?icon('check'):icon('next')}</button>`).join('')}</aside>
 <article id="lesson" class="panel"><small>${when}　 /　 ${label}</small><h2>${name}</h2>
 ${paras.map(s=>`<p class="reasoning">${s}</p>`).join('')}${tactics(i)}
 <details><summary>查看游戏操作与前置条件</summary><ol>${steps.map(s=>`<li>${s}</li>`).join('')}</ol><p>${tip}</p></details>
 <div class="lessonButtons"><button class="more" onclick="markLesson()">${done[i]?'取消已读':'标为已读'}</button><small class="lessonProgress">已读 ${done.filter(Boolean).length} / 7</small></div>
 <div class="sources">${refs.map(k=>external(...seasonSources[k])).join('')}</div></article></div>
 <p class="seasonFoot">资料核对于 2026.12.14。建筑和物品数据见编年史。投资顺序与派遣次数为条件估算，切换阵营只影响本页对照。</p></div>`
}


// Guided intake and API result. A report is valid only for the exact saved inputs.
let coachPending=false,coachError='',coachTimer,coachTried='',coachDraft=null;
const cleanText=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function coachInput(){
 const targets={price:saved.price||10,summon:saved.summon!==false};
 for(const k of ['int','str','dex','es','life','chaos'])if(saved[k]!=null)targets[k]=saved[k];
 const b=routeState();
 const g=guideInput();
 return {kit:typeof squireUI!=='undefined'?squireUI.kit():undefined,squire:typeof squireUI!=='undefined'?squireUI.input():undefined,pobKey:typeof currentPobKey==='function'?currentPobKey():undefined,strategy:saved.strategy||{},hash,dialog:saved.dialog||[],guide:g?{title:g.title,text:g.text}:null,dps:dpsAdvice(),points:pointCounts(),dbRevision:db.revision,settingsRevision:aiSettingsRevision(),targets,answers:saved.interview||{},road:b.done.size?'已标记 '+b.done.size+' 步，正在查看 '+routeBook[b.at][0]:'未记录',lesson:lessons.filter((_,i)=>seasonDone()[i]).map(l=>l[0]).join('、')}
}
function activeAdvice(){
 const a=saved.analysis;
 return hash&&a?.key===JSON.stringify(coachInput())?a:null
}
function coachLink(){
 const a=activeAdvice();
 return `<a href="#coach" class="coachLink">${icon('coach')} ${coachPending?'AI 正在分析':a?'AI 方案 · 查看完整分析':coachError?'本地规则 · AI 暂不可用':saved.analysis?'本地规则 · 构筑或目标已变化':'导入攻略 · 让 AI 分析下一步'} ${icon('next')}</a>`
}
function scheduleCoach(){
 if(typeof currentPobKey==='function'&&currentPobKey())return;
 if(olderService||typeof buildDraft==='undefined'||buildDraft||!saved.strategy)return;
 if(saved.autoRevision!==aiSettingsRevision()||saved.lastAIHash===hash||!saved.autoCoach||!saved.interview||activeAdvice()||coachPending||document.hidden||coachDraft||!hasSync)return;
 const key=JSON.stringify(coachInput());if(coachTried===key)return;
 clearTimeout(coachTimer);coachTimer=setTimeout(()=>{
  if(saved.autoCoach&&!document.hidden&&hasSync&&!coachDraft&&key===JSON.stringify(coachInput())&&!activeAdvice()&&Date.now()-(saved.lastAI||0)>60000)requestCoach(false)
 },2500)
}
function paintCoach(){
 if(['#home','#coach',''].includes(location.hash))render(true)
}
async function requestCoach(force=false,manual=false){
 if(olderService)return;
 if(coachPending)return;
 if(!hasSync){coachError='请先点顶部「立即同步」，成功后再分析。';paintCoach();return}
 const input=coachInput(),key=JSON.stringify(input);
 coachPending=true;coachError='';coachTried=key;saved.lastAIHash=hash;saved.lastAI=Date.now();save();paintCoach();
 try{
  const res=await fetch('/api/advice/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},body:JSON.stringify({...input,force}),signal:AbortSignal.timeout(187000)});
  if(!res.ok)throw Error('http');
  const d=await res.json();
  if(d.error)coachError=d.error;
  else if(key!==JSON.stringify(coachInput()))coachError='分析期间资料已改变，已丢弃旧结果，请重新分析。';
  else if(!d.report?.steps?.length)throw Error('invalid');
  else {saved.analysis={...d,key};draft=null;selected='';pasted='';save()}
 }catch{coachError='无法连接本机 AI 接口，仍可查看本地试算。请检查服务和网络。'}
 finally{coachPending=false;paintCoach();scheduleCoach();if(manual&&location.hash==="#coach"&&!buildDraft)($("#coachReport .aiError")||$("#coachReport .diagnosis"))?.scrollIntoView({block:"start"})}
}
function formDataCoach(f){
 const data=Object.fromEntries(new FormData(f));data.auto=f.elements.auto.checked;
 return data
}
function submitCoach(e){
 e.preventDefault();if(coachPending)return;const proposal=strategySubmit();if(!proposal)return;
 const d=formDataCoach(e.target);
 if(!hasSync){coachDraft=d;coachError='请先点顶部「立即同步」，成功后再分析。';paintCoach();return}
 const {auto,price,reply,...answers}=d;
 const prev=activeAdvice()?.report;
 const prior=saved.interview||{};
 const before=buildKit.strategy(P,saved.strategy);
 const changed=(prior.主技能&&prior.主技能!==answers.主技能)||['target','mode','weaponSet','goalNode'].some(k=>proposal[k]!==before[k]);
 const history=(saved.dialog||[]).flatMap(({question},i)=>{
  const key='past'+i,answer=answers[key]?.trim();delete answers[key];
  return answer?[{question,answer}]:[]
 });
 if(changed){
  delete answers.补充;delete saved.dialog
 }else{
  if(answers.补充?.trim()&&prior.上次追问)answers.上次追问=prior.上次追问;
  if(reply?.trim()&&prev?.question){
   if(answers.上次追问)history.push({question:answers.上次追问,answer:answers.补充.trim()});
   answers.上次追问=prev.question.slice(0,150);answers.补充=reply.trim()
  }
  saved.dialog=history.slice(-4)
 }
 saved.strategy=proposal;buildDraft=null;
 saved.autoCoach=auto;saved.autoRevision=aiSettingsRevision();saved.price=limit(price);saved.interview=answers;coachDraft=null;draft=null;save();
 requestCoach(!!activeAdvice(),true)
}
function coach(){
 const a=activeAdvice(),report=a?.report,job=vocation(),d=coachDraft||saved.interview||{},price=coachDraft?.price||saved.price||10;
 const mainNames=[...new Set(P.skills.map(s=>s.name))];
 const sel=(k,q,arr,def)=>`<label>${q}<select name="${k}">${arr.map(t=>`<option ${t===(d[k]||def)?'selected':''}>${cleanText(t)}</option>`).join('')}</select></label>`;
 const split=[['gear','装备取舍','market'],['skills','技能与辅助','skills'],['passives','天赋与升华','talents'],['combat','生存与实战','gear'],['road','升级与异界','atlas'],['season','赛季玩法','season']];
 const q=report?.impact&&report?.question;
 return `<div class="aiBanner"><div><small>${P.hero}　/　Lv. ${P.level}　/　${job.role}</small><h1>AI 构筑顾问</h1><p>已读取 ${P.gear.length} 件装备与药剂、${P.skills.length} 个技能。选择规划方式，按需补充实战情况或导入攻略。</p></div>${more('home','回到总览')}</div>
 ${buildStudio()}
 ${aiSettingsPanel()}
 ${guidePanel()}
 <div class="trialLinks"><a href="#skills">DPS 试算　${cleanText(dpsSummary()||'录入实测数据')} ${icon('next')}</a><a href="#market">天赋补属性　${pointSummary()||'调整试算'} ${icon('next')}</a></div>
 <div class="consult"><form id="intake" class="panel" onsubmit="submitCoach(event)"><h2>${icon('coach')} 补充角色信息</h2>
 <fieldset ${coachPending?'disabled':''}>
 ${sel('目标','最想先提升什么？',['综合提升','刷图速度','打首领','生存容错','低预算过渡','赛季收益','调整 BD 方向'])}
 ${sel('主技能','当前主技能',['请根据搭配判断',...mainNames],job.active?job.spec?.name:undefined)}
 <label>流派和输出方式（选填）<input name="玩法" maxlength="80" value="${cleanText(d.玩法)}" placeholder="例如 冰法，靠冻结后的爆发打首领"></label>
 ${sel('阶段','现在打到哪里了？',['暂不确定','剧情推进','刚进异界','低阶地图','中阶地图','高阶地图','终局首领'])}
 ${sel('卡点','最常遇到的问题？',['暂未发现','容易被秒','持续掉血或护盾难恢复','清怪慢','首领伤害低','缺魔力或精魂','不知道该走哪张图','技能或装备属性不够',...(job.active?['召唤物容易死']:[])])}
 ${sel('升华','已获得多少升华点？',['暂不确定','0 点','2 点','4 点','6 点','8 点','其他，见备注'])}
 ${seasonLink()?sel('赛季','瓦瑞克战役进度？',['暂不确定','还没开始','剧情招兵','已建据点','剧情攻城','已解锁派遣','全服争夺']):''}
 ${job.active?`<label>狂热者数量和剩余精魂<input name="召唤" maxlength="36" placeholder="不知道可以留空" value="${cleanText(d.召唤)}"></label>`:''}
 <label>单件预算（崇高石）<input type="number" required min="1" max="999" name="price" value="${price}"></label>
 <label>补充需求或天赋信息<textarea rows="2" maxlength="180" placeholder="例如总预算、已点天赋或想保留的装备。请勿填写账号信息。" name="备注">${cleanText(d.备注)}</textarea></label>
 <div id="pastReply">${(saved.dialog||[]).length?`<details><summary>往期回答（清空后提交可移除）</summary>${saved.dialog.map(({question,answer},i)=>`<label>${cleanText(question)}<input name="past${i}" maxlength="150" value="${cleanText(d['past'+i]??answer)}"></label>`).join('')}</details>`:''}
 ${d.补充?`<label>${cleanText(saved.interview?.上次追问||'已补充的信息')}<input maxlength="150" name="补充" value="${cleanText(d.补充)}"></label>`:''}
 ${q?`<label class="follow">AI 追问 · ${cleanText(q)}<small>${cleanText(report.impact)}</small><input name="reply" maxlength="150" placeholder="选填，回答后可更新方案" value="${cleanText(d.reply)}"></label>`:''}</div>
 <label class="autoCoach"><input type="checkbox" name="auto" ${(coachDraft?d.auto:saved.strategy&&saved.autoCoach&&saved.autoRevision===aiSettingsRevision())?'checked':''}>角色变化时自动再分析</label>
 <small>提交后，本机服务通过已登录的 Codex 或配置的 OpenAI API 发送面板、装备、技能、天赋、目标、已保存的攻略正文和标题、有效试算及当前流派最近五次回答，使用相应额度。未收录机制时将按技能索引查询 PoE2DB。自动分析至少间隔一分钟。不会发送角色名和分享链接。</small>
 <button class="gold" type="submit" ${!online||olderService?'disabled':''}>${coachPending?'AI 正在分析…':olderService?'需重启本机服务':demo?'导入真实构筑后可用':report?'更新分析':'生成提升计划'}</button>
 </fieldset></form>
 <div class="report" id="coachReport">
 ${typeof currentPobKey==='function'&&currentPobKey()?'<p>已附加本次 PoB2 试算。手动提交时会发送技能、面板、改动与场景结果，不包含导出码。<button type="button" class="more" onclick="linkedPob=null;paintCoach()">移除试算</button></p>':''}
 ${olderService?'<p class="aiError" role="status">'+serviceNotice+'</p>':''}
 <div id="skillEvidence"></div>
 ${coachError?`<p class="aiError" role="alert">${cleanText(coachError)}</p>`:''}
 ${coachPending?'<p class="aiWait" role="status">正在核对属性门槛、技能搭配与换装损失。可以先浏览其他页面。</p>':''}
 ${report?`<section class="panel diagnosis"><small>${cleanText(a.provider)} · ${stamp(a.time,true)}　/　PoB 匹配 ${Number(a.matched)} 项　/　PoE2DB 等级表 ${Number(a.dbMatched)||0} 项${a.cached?'　/　复用同一份数据':''}</small><h2>${cleanText(report.summary)}</h2>
 ${report.steps.map((s,i)=>`<div class="aiStep"><em>${s2(i+1)}</em><div><b>${cleanText(s.title)}</b><p>${cleanText(s.reason)}</p><small>验证 · ${cleanText(s.verify)}</small></div></div>`).join('')}
 ${q?`<button class="followBtn" onclick="document.querySelector('[name=reply]').focus()">AI 想确认 · ${cleanText(q)} ${icon('next')}</button><p class="impact">${cleanText(report.impact)}</p>`:''}</section>`:
 `<section class="panel diagnosis"><small>本地计算 · 尚未生成本次 AI 方案</small><h2>${job.role}　·　${P.level} 级</h2>
 <p>火抗 ${P.res[0]}%　冰抗 ${P.res[1]}%　电抗 ${P.res[2]}%　混沌抗性 ${P.res[3]}%</p>
 <p>生命 ${P.life}　护盾 ${P.es}　精魂 ${P.spirit}</p>
 <p>${guideInput()?'已附上攻略，提交后将对照当前阶段，标明不适用和缺失的条件。':'可以导入攻略，或直接描述主技能和玩法。'}</p>
 <p>提交后由 AI 分析装备、技能、天赋、实战、异界和赛季，给出优先顺序与核对方式。只有回答会改变方案时才追问。</p></section>`}
 ${buildReport(report)}
 ${guideReport(report)}
 <section class="panel aiShop">${title('market','国服市集',more('market','多件联查'))}<p><a class="more" href="#market">按崇高石、混沌石和神圣石查找互补装备 →</a></p><p>下方为单件条件试算，未查询在售。</p>
 ${marketNotice()}
 ${report?.pick==='none'&&saved.strategy?.budget!==0?'<p>AI 建议先不买。下列搜索仅供估价。</p>':''}
 ${saved.strategy?.budget===0?'':upgradePlan().picks.map(({g,v,gains,left,ai},i)=>`<div class="aiChoice"><div><b>${report?.pick===g.slot?'AI 首选 · ':''}${slotName(g)} · ${ai?'AI 指定条件':gainLabel(gains)||'按部位查找'}</b><p>${labels(v)}</p><small>${g.empty?'分享未显示该部位，先确认是否空缺。':offerDetail(g,v)}</small></div>${linkBuy('plan'+i,'一键搜索')}</div>`).join('')||'<p>暂未找到合适的单件升级，可在市集自选条件。</p>'}</section>
 ${report?`<div class="aiTopics">${split.map(([key,label,page])=>`<section class="panel"><h3>${label} ${page==='coach'?'':more(page,'查看')}</h3><p>${cleanText(report[key])}</p></section>`).join('')}</div>`:''}
 <div class="sources"><button onclick="openDB()">PoE2DB · 资料核对</button>${external('https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/v0.25.0/src/Data','PoB · 数据') }${external('https://github.com/kvan7/Exiled-Exchange-2','EE2 · 搜索参考')}${external('https://github.com/ackness/pobr','PoBR · 换装参考')}<button onclick="basis()">本地计算依据</button></div>
 </div></div>`
}
function initCoach(){
 prepPicks();
 const f=$('#intake');
 const preview=()=>{
  const selected=f.elements.主技能.value;
  const changed=!!saved.interview?.主技能&&saved.interview.主技能!==selected;
  const ref=activeAdvice()?.mainSkill;
  const name=selected==='请根据搭配判断'&&!changed?ref?.name:selected;
  $('#skillEvidence').innerHTML=skillEvidence(name,ref);
  $('#pastReply').hidden=changed;
  if($('.followBtn'))$('.followBtn').hidden=changed;
  if($('.impact'))$('.impact').hidden=changed
 };
 f.elements.主技能.onchange=()=>{preview();initBuildStudio()};preview();initBuildStudio();
 f.oninput=()=>{coachDraft=formDataCoach(f);if(!coachDraft.auto&&saved.autoCoach){saved.autoCoach=false;save()}}
}

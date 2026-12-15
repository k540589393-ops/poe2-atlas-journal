'use strict';
let talentView=null;
function viewTalent(id,before=[]){
 const s=buildKit.strategy(P,saved.strategy);
 talentView={target:id,set:s.weaponSet,points:s.available,before,query:''};
 if(location.hash==='#talents')render();else location.hash='talents'
}
function talentPage(){
 const s=buildSelection(),g=transitionCore.analyze(P,s);
 if(!talentView||talentView.follow)talentView={target:s.goalNode,set:s.weaponSet,points:s.available,before:[],query:'',follow:true};
 const t=talentView;
 return `<div class="aiBanner"><div><small>角色天赋　/　${cleanText(P.role)}　/　Lv. ${P.level}</small><h1>天赋路线</h1><p>从已连通的节点出发，比较到达目标所需的普通天赋点。</p></div>${more('coach','AI 构筑顾问')}</div>
 <section class="panel blueprint talentTools"><div id="talentCounts"></div>
 <div class="buildFields"><label>搜索节点名称、效果或编号<input id="talentSearch" type="search" maxlength="70" placeholder="例如 双手、命中、召唤物" value="${cleanText(t.query)}"></label>
 <label>武器组<select id="talentGroup">${groupOptions(g,t.set)}</select></label>
 <label>可用天赋点<input id="talentPoints" type="number" min="0" max="150" value="${t.points??''}" placeholder="选填"></label></div></section>
 <div class="talentSplit"><section class="panel blueprint" id="talentResults" aria-label="可选天赋"></section>
 <section class="panel blueprint" id="routePreview" aria-live="polite"></section></div>
 <section class="panel blueprint" id="ownedTalents"></section>
 <div class="sources"><span>GGG 天赋树 ${cleanText(passiveCore.version)} · 中文名与效果仅供核对，部分保留英文。</span>${more('market','试算属性加点')}${external('https://poe2db.tw/cn/Passive_Skill_Tree','PoE2DB')}</div>`
}
// Draw linked nodes at their relative tree positions. Numbering and the ordered
// text below the diagram stay identical on narrow screens and long routes.
function nodePlot(r,ids){
 const path=[r.from,...r.path],known=new Set(ids),seen=new Set(path.map(n=>n.id)),extras=new Map(),branches=[];
 for(const n of path)for(const a of passiveCore.neighbors(n.id,P.role)){
  if(seen.has(a.id))continue;
  extras.set(a.id,a);branches.push([n,a])
 }
 const nodes=[...path,...extras.values()],xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y),x0=Math.min(...xs),y0=Math.min(...ys);
 const w=Math.max(...xs)-x0||1,h=Math.max(...ys)-y0||1;
 const scale=Math.min(0.41,900/w,580/h);
 const W=Math.max(250,w*scale+68),H=Math.max(165,h*scale+62);
 const x=n=>(n.x-x0)*scale+(W-w*scale)/2,y=n=>(n.y-y0)*scale+(H-h*scale)/2;
 const line=(a,b)=>`<line x1="${x(a)}" y1="${y(a)}" x2="${x(b)}" y2="${y(b)}"/>`;
 const nearby=[...extras.values()].map(n=>`<circle cx="${x(n)}" cy="${y(n)}" r="6" fill="${known.has(n.id)?'#66c6b7':'#293038'}" stroke="#6e7882"><title>${cleanText(n.name)}</title></circle>`).join('');
 return `<div class="nodePlot"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="从青色起点依次点到金色目标"><g stroke="#43464a" stroke-width="2">${branches.map(v=>line(...v)).join('')}</g>${nearby}
 <g stroke="#d7b074" stroke-width="3">${r.path.map((n,i)=>line(path[i],n)).join('')}</g>
 ${path.map((n,i)=>`<g transform="translate(${x(n)} ${y(n)})"><title>${cleanText(n.name)}</title><circle r="${i===path.length-1?18:14}" stroke="${i?'#e8c486':'#76d9c4'}" stroke-width="2" fill="${i?'#3d2c15':'#103935'}"/><text x="0" y="5" fill="#fff7df" text-anchor="middle" font-size="14">${i||'起'}</text></g>`).join('')}</svg></div>`
}
function initTalents(){
 const t=talentView,e=cleanText;
 let summary,ids,beforeCost,suggestions;
 const lookup=id=>{const n=passiveCore.lookup(id,P.role),name=P.talents?.names?.[id];return n&&name&&name!==n.name?{...n,name,en:n.name+' · 基础节点',stats:[]}:n};
 function compute(){
  summary=buildKit.summary(P,t.set);
  const prior=buildKit.chain(P,{weaponSet:t.set,available:t.points},t.before.map(id=>({id})));
  beforeCost=prior.at(-1)?.total||0;
  ids=[...summary.ids,...prior.flatMap(r=>r.path.map(n=>n.id))];
  suggestions=buildKit.candidates(P,summary,{goalNode:t.target},buildSelection().target||saved.interview?.主技能||'').map(n=>lookup(n.id));
  const total=summary.ids.length,unknown=summary.unknown.length;
  $('#talentCounts').innerHTML=`<b>${summary.stale?'上次记录':total?'已匹配 '+(total-unknown)+' / '+total+' 个记录':'暂无已点记录'}</b>　${unknown?'未识别 '+unknown+' 个，已排除。':''}${summary.stale?'请重新同步后再规划。':total?'仅用可连回职业起点的普通节点计算。':'可先从职业起点预览，导入构筑并同步后可按现装计算。'}
  <small>已识别属性选择　${e(buildValues(summary.points))}　·　记录数包含升华等节点，与剩余点数无关。</small>`;
  $('#ownedTalents').innerHTML=`<h2>已点重点天赋</h2><div class="talentTags">${summary.notables.map(n=>`<button data-node="${n.id}" title="${e(n.stats.join(' · '))}">${e(n.name)}</button>`).join('')||'<small>没有可核对的重点节点。</small>'}</div>${unknown?'<details><summary>未识别编号</summary>'+summary.unknown.join(' · ')+'</details>':''}`
 }
 function routeTo(id){
  if(!summary.ids.length&&!summary.stale)return passiveCore.route([],id,P.role);
  return buildKit.route(P,ids,id)
 }
 function results(){
  const query=t.query.trim().replace(/^#\s*/,'');
  let list=query?passiveCore.search(query,70,P.role):suggestions;
  if(!query&&!list.length)list=passiveCore.search('伤害',60,P.role);
  const rows=list.map(n=>({n,r:routeTo(n.id)}));
  rows.sort((a,b)=>Number(b.n.name===query||String(b.n.id)===query)-Number(a.n.name===query||String(a.n.id)===query)||Number(a.r.points===0)-Number(b.r.points===0)||(a.r.points??999)-(b.r.points??999));
  if(!t.target&&rows.length)t.target=(rows.slice(0,12).find(a=>a.n.name===query||String(a.n.id)===query)||rows.slice(0,12).find(a=>a.r.points>0)||rows[0]).n.id;
  $('#talentResults').innerHTML=`<h2>${query?'搜索结果':suggestions.length?'附近重点天赋':'节点示例'}</h2><small>优先显示未点节点，按距离排列，最多 12 项。</small>
   <div class="talentOptions">${rows.slice(0,12).map(({n,r})=>`<button data-node="${n.id}" aria-pressed="${t.target===n.id}"><span><b>${e(n.name)}</b> <small class="talentId">#${n.id}</small><small>${e(n.stats[0]||n.en)}</small></span><em>${r.ok?r.points?r.points+' 点':'已连通':'—'}</em></button>`).join('')||'<p>没有匹配的普通天赋，试试关键词或英文名称。</p>'}</div>`;
  preview()
 }
 function preview(){
  const n=lookup(t.target),el=$('#routePreview');
  if(!n){el.innerHTML='<p>选一个节点查看投入顺序。</p>';return}
  const r=routeTo(n.id),left=t.points==null?null:t.points-beforeCost-r.points;
  el.innerHTML=`<small>#${n.id}　/　${e(n.en)}　${e(n.ascendancy)}</small><h2>${e(n.name)}</h2>
  ${n.stats.map(s=>'<p>'+e(s)+'</p>').join('')}
  ${beforeCost?'<p class="pathWarning">按攻略前序已投入 '+beforeCost+' 点试算。<button id="resetPrior">改从当前角色算</button></p>':''}
  ${summary.ids.length?'':'<p class="pathWarning">从职业起点预览，未计入角色实际天赋。</p>'}
  ${r.ok&&r.points?`<div class="pathPrice"><b>新增 ${r.points} 点</b>　${beforeCost?'累计 '+(beforeCost+r.points)+' 点　':''}${left==null?'':left<0?'还差 '+(-left)+' 点':'可完成，余 '+left+' 点'}</div>
  ${nodePlot(r,ids)}
  <p><b>起点</b>　${e(r.from.name)} <small>#${r.from.id}</small></p><ol>${r.path.map(a=>`<li><b>${e(a.name)}</b> <small>#${a.id}</small><small>${e(a.attribute?'按装备和技能需求选择属性':a.stats.join(' · '))}</small></li>`).join('')}</ol>`:''}
  <small>${e(r.reason)}　仅计算连接点数，升华、额外解锁和洗点需在游戏内核实。</small>
  ${r.ok&&r.points&&summary.ids.length?'<button id="useTalent" class="gold">带入 AI 顾问评估</button>':''}`;
  if($('#resetPrior'))$('#resetPrior').onclick=()=>{t.before=[];compute();results()};
  if($('#useTalent')&&!beforeCost&&r.points<=30&&online&&hasSync){
   const normal=buildKit.route(P,buildKit.summary(P,'auto').ids,n.id);
   if(normal.ok&&normal.path.map(x=>x.id).join()===r.path.map(x=>x.id).join()){
    const trial=document.createElement('button');
    trial.id='trialTalent';trial.className='more';trial.textContent='用 PoB2 试算';
    $('#useTalent').after(trial);
    trial.onclick=()=>{
     if(!$('#talentPoints').reportValidity())return;
     const pending={id:n.id,points:t.points},source=identity,stamp=hash;
     window.addEventListener('hashchange',()=>{
      const panel=$('#pobTrial');
      if(!panel||identity!==source||hash!==stamp)return;
      panel.open=true;
      const form=panel.querySelector('form');
      form.pendingNode=pending;
      panel.scrollIntoView({block:'start'});
      importPobProfile(form.querySelector('button[type=button]'))
     },{once:true});
     location.hash='skills'
    }
   }
  }
  if($('#useTalent'))$('#useTalent').onclick=()=>{
   if(!$('#talentPoints').reportValidity())return;
   buildDraft={...buildSelection(),goalNode:n.id,weaponSet:t.set,available:t.points};pauseBuild();talentView=null;location.hash='coach'
  }
 }
 for(const el of [$('#talentResults'),$('#ownedTalents')])el.onclick=ev=>{
  const btn=ev.target.closest('button[data-node]');if(!btn)return;
  t.target=Number(btn.dataset.node);t.follow=false;
  for(const node of $$('#talentResults [data-node]'))node.setAttribute('aria-pressed',String(t.target===Number(node.dataset.node)));
  preview();if(innerWidth<850)$('#routePreview').scrollIntoView({block:'start'})
 };
 $('#talentSearch').oninput=ev=>{t.query=ev.target.value;t.target=null;t.follow=false;results()};
 $('#talentGroup').onchange=ev=>{t.set=ev.target.value;t.before=[];t.follow=false;compute();results()};
 $('#talentPoints').oninput=ev=>{t.points=ev.target.value===''||!ev.target.validity.valid?null:ev.target.valueAsNumber;t.follow=false;preview()};
 compute();results()
}

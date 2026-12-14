'use strict';
let buildDraft=null;
const buildHints={
 improve:['找出当前瓶颈，比较继续升级的两种做法，说明最值得先改什么。','例如 保留主技能，提高首领战持续输出'],
 idea:['写下一项技能或想玩的机制。AI 会结合当前职业和装备，给出成型条件与过渡方案。','例如 想玩不用频繁按键的冰系近战'],
 convert:['从现装和已点天赋出发，比较能复用装备的路线，判断何时适合切换。','可留空，让 AI 从现有装备挑方向']
};
function buildSelection(){return buildKit.strategy(P,buildDraft||saved.strategy)}
function groupOptions(g,id){
 return '<option value="auto">未指定 · 共用天赋</option>'+g.sets.map(s=>`<option value="${s.id}" ${id===s.id?'selected':''}>${s.id==='1'?'Ⅰ':'Ⅱ'}　${s.items.map(i=>cleanText(i.kind||i.base)).join(' + ')}</option>`).join('')
}
function buildValues(obj){
 const labels={str:'力量',dex:'敏捷',int:'智慧',life:'生命',es:'护盾',spirit:'精魂',mana:'魔力',fire:'火抗',ice:'冰抗',light:'电抗',chaos:'混抗',move:'移速'};
 return Object.entries(obj).map(([k,n])=>labels[k]+' '+n+(['fire','ice','light','chaos','move'].includes(k)?'%':'')).join(' · ')
}
function buildLoss(g){
 return `<p>勾选必须保留的部位。每行单独卸下试算，缺口按其他装备和技能需求、三抗 75% 计算。血盾未计倍率，面板未显示的溢出可能使缺口偏大。</p>
 <div class="lossList">${g.slots.map(x=>`<label><input type="checkbox" value="${x.slot}" ${x.locked?'checked':''}><span><b>${slots[x.slot]}</b>　${cleanText(x.base||x.kind)}</span><span>${cleanText([buildValues(x.loss),...x.levels].filter(Boolean).join(' · ')||'未读到直接数值')}${x.note?'<small>'+cleanText(x.note)+'</small>':''}</span><span>${Object.keys(x.gaps).length?'<strong>卸下后缺 '+buildValues(x.gaps)+'</strong>':Object.keys(x.after).length?'未见新增门槛缺口':'未计算'}</span></label>`).join('')||'<p>未读取到可比较的装备。</p>'}</div>`
}
function buildStudio(){
 const s=buildSelection(),g=transitionCore.analyze(P,s);
 return `<section id="buildStudio" class="panel blueprint"><fieldset ${coachPending?'disabled':''}>
 <div class="buildModes" aria-label="规划方式">${Object.entries(buildKit.modes).map(([k,name])=>`<button type="button" aria-pressed="${s.mode===k}" data-mode="${k}">${name}</button>`).join('')}</div>
 <p id="buildHint"></p>
 <div class="buildFields"><label><span id="buildLabel">目标玩法</span><input id="buildTarget" value="${cleanText(s.target)}" maxlength="100" list="goalSkills" autocomplete="off"></label>
 <datalist id="goalSkills">${Object.keys(db.active).map(n=>'<option value="'+cleanText(n)+'"></option>').join('')}</datalist>
 <label>分析武器组<select id="buildGroup">${groupOptions(g,s.weaponSet)}</select></label>
 <label>总预算 · 崇高石<input id="buildBudget" type="number" min="0" max="99999" placeholder="0 表示不买" value="${s.budget??''}"></label>
 <label>可用天赋点<input id="buildPoints" type="number" min="0" max="150" placeholder="选填" value="${s.available??''}"></label></div>
 <div class="buildBar"><details id="buildGear"><summary id="buildLock"></summary><div id="buildLoss">${buildLoss(g)}</div></details>
 <div class="buildFoot"><div><div id="buildNode"></div><small>提交会将脱敏的装备、技能、天赋、面板和填写内容交给所选 AI，使用相应额度。</small></div>
 <button id="askBuild" class="gold" type="submit" form="intake" ${!online||olderService||typeof demo!=='undefined'&&demo?'disabled':''}>${coachPending?'分析中…':olderService?'需重启本机服务':!online||typeof demo!=='undefined'&&demo?'导入真实构筑后可用':'生成构筑方案'}</button></div>
 <small id="buildChange" role="status"></small></div></fieldset></section>`
}
function pauseBuild(){
 clearTimeout(coachTimer);saved.autoCoach=false;if(coachDraft)coachDraft.auto=false;
 const auto=$('#intake [name=auto]');if(auto)auto.checked=false;
 save()
}
function readStudio(){
 const number=id=>$(id).value===''?null:$(id).valueAsNumber;
 return {mode:$('#buildStudio [aria-pressed=true]').dataset.mode,target:$('#buildTarget').value,weaponSet:$('#buildGroup').value,
  locked:[...$$('#buildLoss input:checked')].map(e=>e.value),available:number('#buildPoints'),budget:number('#buildBudget'),goalNode:buildSelection().goalNode}
}
function strategySubmit(){
 const proposal=buildKit.strategy(P,readStudio());
 const t=$('#buildTarget');
 t.setCustomValidity(proposal.mode==='idea'&&!proposal.target?'请写下想玩的技能或思路。':'');
 for(const e of $$('#buildStudio input'))if(!e.reportValidity())return null;
 return proposal
}
function initBuildStudio(){
 const el=$('#buildStudio'),target=$('#buildTarget');
 function syncDraft(){
  const s=buildSelection(),summary=buildKit.summary(P,s.weaponSet),current=s.goalNode&&passiveCore.lookup(s.goalNode,P.role);
  const modified=JSON.stringify(s)!==JSON.stringify(buildKit.strategy(P,saved.strategy));
  $('#buildHint').textContent=buildHints[s.mode][0];target.placeholder=buildHints[s.mode][1];
  $('#buildLabel').textContent=s.mode==='idea'?'想玩的技能或思路（必填）':'目标玩法（选填）';
  $('#buildLock').textContent='查看装备得失与锁定部位　·　已锁定 '+s.locked.length+' 件';
  $('#buildNode').innerHTML=`<a href="#talents">${icon('talents')} 天赋路线　${summary.stale?'旧记录':summary.ids.length?'匹配 '+(summary.ids.length-summary.unknown.length)+' / '+summary.ids.length:'搜索节点'} ${icon('next')}</a>${current?'　<button type="button" id="clearBuildNode">目标 · '+cleanText(current.name)+' ×</button>':''}`;
  if(current)$('#clearBuildNode').onclick=()=>{buildDraft={...readStudio(),goalNode:null};pauseBuild();syncDraft()};
  $('#buildChange').textContent=modified&&online?'条件已调整，提交后将按新条件生成方案。':'';
  $('#coachReport').classList.toggle('planEdited',modified);
  if(modified)$('#pastReply').hidden=true;
  else $('#pastReply').hidden=!!saved.interview?.主技能&&saved.interview.主技能!==$('#intake [name=主技能]').value
 }
 function edit(){
  target.setCustomValidity('');buildDraft=readStudio();pauseBuild();syncDraft()
 }
 for(const btn of $$('#buildStudio [data-mode]'))btn.onclick=()=>{
  for(const b of $$('#buildStudio [data-mode]'))b.setAttribute('aria-pressed',String(btn===b));
  edit();target.focus()
 };
 el.oninput=edit;
 $('#buildGroup').onchange=()=>{$('#buildLoss').innerHTML=buildLoss(transitionCore.analyze(P,readStudio()));edit()};
 target.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#askBuild').click()}};
 syncDraft()
}
function buildStage(i,checked){
 const key=activeAdvice()?.time;if(!key)return;
 if(saved.planSteps?.time!==key)saved.planSteps={time:key};
 saved.planSteps[i]=checked;save()
}
function buildReport(report){
 if(!report)return '';
 const b=report.plan,e=cleanText,sel=buildKit.strategy(P,saved.strategy);
 if(!b)return '<section class="panel blueprint">本次 AI 仅返回简报。可查看下方分项建议，或重新生成详细攻略。</section>';
 const chain=buildKit.chain(P,sel,b.nodes);
 const done=saved.planSteps?.time===activeAdvice()?.time?saved.planSteps:{};
 const section=(heading,body)=>body?`<section><h3>${heading}</h3>${body}</section>`:'';
 const text=(title,v)=>v?`<p><b>${title}</b>　${e(v)}</p>`:'';
 const picks=upgradePlan().picks,target=activeAdvice()?.targetSkill;
 return `<section class="panel blueprint buildReport"><small>${buildKit.modes[sel.mode]}　/　${e(b.verdict)}</small>
 <h2>${e(b.title)}</h2><p>${e(b.decision)}</p>${text('当前短板',b.weakness)}
 <details id="fullPlan"><summary>详细攻略　·　装备、技能、天赋与实战</summary>
 ${section('路线比较',b.options.map((o,i)=>`<article><b>${i===0?'优先尝试　':''}${e(o.build)}</b><p>${e(o.fit)}</p>${text('投入',o.cost)}${text('取舍',o.tradeoff)}</article>`).join(''))}
 ${section('装备去留',b.items.map(o=>{
  const item=P.gear.find(g=>g.slot===o.slot);
  const index=picks.findIndex(x=>x.g.slot===o.slot&&x.ai);
  return `<article><b>${slots[o.slot]}　·　${o.action}</b>　${e(item?.base||item?.kind)}<p>${e(o.reason)}</p><small>${e(o.requirement)}</small>${index>=0?'　<button type="button" onclick="document.getElementById(\'plan'+index+'\')?.scrollIntoView({block:\'center\'})">查看市集条件 ↓</button>':''}</article>`
 }).join(''))}
 ${target?'<div class="targetFact">目标技能　'+dbLink(target.slug,target.name)+(target.facts?effectNotes(target.facts):'<small>　未取得分段数据，请在编年史核对。</small>')+'</div>':''}
 ${section('技能与辅助顺序',b.skills.map(o=>`<article><b>${lookupGem(o.skill)?dbGemLink(o.skill):e(o.skill)}　·　${e(o.role)}</b>${text('辅助',o.supports)}<p>${e(o.usage)}</p></article>`).join(''))}
 ${section('天赋与升华',(chain.length?chain.map((r,i)=>`<article><b>${i+1}　${e(r.path.at(-1).name)} · 新增 ${r.points} 点</b><p>${e(r.reason)}</p>
 <p>${[r.from,...r.path].map(n=>e(n.name)).join(' → ')}</p><small>累计 ${r.total} 点${r.left==null?'':r.left>=0?'　余 '+r.left+' 点':'　尚缺 '+(-r.left)+' 点'}</small>　<button onclick="viewTalent(${r.id},[${chain.slice(0,i).map(x=>x.id).join(',')}])">查看连线 →</button></article>`).join(''):'<p>本次没有可复核的新增路线。可在<a href="#talents">天赋路线</a>中查找节点。</p>')+text('调整顺序',b.respec)+text('升华',b.ascendancy))}
 ${section('分阶段执行',b.stages.map((o,i)=>`<article><label><input type="checkbox" ${done?.[i]?'checked':''} onchange="buildStage(${i},this.checked)"><b>${i+1}　${e(o.title)}</b></label><p>${e(o.action)}</p><small>验证　${e(o.verify)}</small></article>`).join(''))}
 ${section('实战与回退',text('操作',b.rotation)+text('未达预期',b.rollback))}
 </details></section>`
}

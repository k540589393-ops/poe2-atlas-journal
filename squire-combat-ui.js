'use strict';
const squireCombatUI=(()=>{
 const example='0 挥 #1\n120 击 #1\n370 击 #1\n620 击 #1\n870 击 #1\n1100 钟 1 中\n1300 挥 #2 空\n1300 敲 1 中\n1450 敲 1 中\n1600 敲 1 空\n1900 敲 1 中';
 const modes=['每次敲击都扣次数','仅触发时扣次数'];
 const types={fire:'火焰',cold:'冰霜',lightning:'闪电',chaos:'混沌'};
 const reasons={use:'旋风击出手',strike:'打击获得连击',swap:'换组清零',combo:'连击不足',duplicate:'编号重复',dropCooldown:'放钟冷却',limit:'超过并存上限',
  noBell:'没有这口钟',expired:'已到期',broken:'次数耗尽',impact:'落钟',wave:'产生震波',cooldown:'震波冷却中'};
 const join=arr=>arr.map(cleanText).join(' ');
 function panel(saved){
  const c=saved||{},r=c.replay||{},d=r.damage||{},text=cleanText;
  return `<details class="bellLab"><summary>旋风击与风雷钟 · 战斗回放</summary>
   <p>先看现有技能的触发条件。可修改间隔、目标与羁绊覆盖，或使用下方记录回放一段战斗。</p>
   <div class="sqGrid">
    <label>落钟后敲击间隔（毫秒）<input name="periodMs" type="number" min="10" max="6000" placeholder="留空对比五档" value="${text(c.periodMs??'')}"></label>
    <label>目标状态<select name="isolated"><option value="">未确认</option><option value="yes" ${c.isolated===true?'selected':''}>孤立，6 米内无友军</option><option value="no" ${c.isolated===false?'selected':''}>非孤立</option></select></label>
    <label>元素军械生效前元素伤害占比 %<input name="elementalPct" type="number" min="0" max="100" step="any" placeholder="未知留空" value="${text(c.elementalPct??'')}"></label>
    <label>圣焰羁绊覆盖侍从攻击比例 %<input name="linkPct" type="number" min="0" max="100" placeholder="未知留空" value="${text(c.linkPct??'')}"></label>
    <label>钟上异常元素<select name="bellElements"><option value="">未知，按无作参考</option>${['无','火','冰','电','火冰','火电','冰电','火冰电'].map(s=>'<option '+(c.bellElements===s?'selected':'')+'>'+s+'</option>').join('')}</select></label>
    <label>单次震波品质层数<input type="number" name="bellStacks" min="0" max="10" placeholder="默认 0，回放按每口钟另计" value="${text(c.bellStacks??'')}"></label>
   </div>
   <p>选择钟本身受到的异常。每种元素按一种异常试算，敌人感电或武器带电伤都不能证明钟上有感电。单次层数只用于候选杖分段对照。</p>
   <details><summary>侍从物理转伤 · 仅填已确认的全局效果</summary>
    <p>适用于侍从的旋风击、落钟、震波三段，四项合计不超过 100%。不填本体词缀、附加点伤或额外获得。留空按未转伤作参考。</p>
    <div class="sqGrid">${Object.entries(types).map(([k,label])=>'<label>物理转'+label+' %<input type="number" step="any" name="to_'+k+'" min="0" max="100" value="'+text(c.convert?.[k]??'')+'"></label>').join('')}</div>
   </details>
   <details><summary>按时间记录出手、命中、落钟和敲钟</summary>
    <p>从零连击开始，按先后顺序每行填一项，时间从 0 毫秒起算。「120 击」记第 120 毫秒旋风击对目标的一次有效命中。侍从换武器记「换组」。</p>
    <p>要看一次出手打中几次，可用「0 挥 #1」标记出手，再把每段命中分行记为「120 击 #1」「370 击 #1」。确认第二次没有打到敌人就写「1300 挥 #2 空」。每次出手换新编号（1 至 999）。只标出手、没写命中或空挥，会保留为待核。</p>
    <p>「钟 1」为第一口钟落地，「敲 1」为命中这口钟。新钟换新编号。后缀「中」或「空」记录落钟或震波是否打到敌人，留空表示未知。同一挥既打到敌人又敲到钟，分别记录两行。</p>
    <p>可在敲钟行末单独注明异常，如「1300 敲 1 中 火电」或「1600 敲 1 空 无」。只覆盖这一行，其余行沿用上方选择。</p>
    <label>事件记录<textarea name="bellEvents" maxlength="8000" rows="7" spellcheck="false" placeholder="${text(example)}">${text(r.log||'')}</textarea></label>
    <div class="sqGrid"><label>窗口时长（毫秒，含停手）<input name="durationMs" type="number" min="500" max="60000" value="${text(r.durationMs??8000)}"></label>
     ${[['strike','旋风击'],['impact','落钟'],['wave','震波']].map(([key,label])=>'<label>'+label+'平均最终命中伤害<input type="number" min="0" max="1000000000" step="any" name="avg'+key+'" placeholder="未知请留空" value="'+text(d[key]??'')+'"></label>').join('')}</div>
    <p>均伤需来自同一目标和增益条件，已含暴击、敌方减伤、辅助和品质。缺一项就全部留空。下方示例为合成数据。</p>
    <button id="bellExample" type="button" class="more">填入合成示例</button> <button id="bellClear" type="button" class="more">清空记录和均伤</button>
   </details>
   <button type="button" id="bellRun" class="gold">仅在本机试算</button>
   <p>此按钮不保存。使用表单底部的「保存校准并试算」后，AI 顾问可读取条件和汇总。原始事件记录只保留在本机。</p>
   <div id="bellView" aria-live="polite"></div></details>`
 }
 function config(el,val){
  const c=Object.fromEntries(['periodMs','elementalPct','linkPct'].map(k=>[k,val(k)]));
  if(el.isolated.value)c.isolated=el.isolated.value==='yes';
  if(el.bellElements?.value)c.bellElements=el.bellElements.value;
  if(el.bellStacks?.value)c.bellStacks=val('bellStacks');
  const convert=Object.fromEntries(Object.keys(types).filter(k=>el['to_'+k]?.value).map(k=>[k,val('to_'+k)]));
  if(Object.keys(convert).length)c.convert=convert;
  const log=el.bellEvents.value.trim();
  const avg=Object.fromEntries(['strike','impact','wave'].map(k=>[k,val('avg'+k)]));
  const any=Object.values(avg).some(n=>n!=null);
  if(any&&!log)throw Error('请先填写回放记录，再输入均伤。');
  if(log)c.replay={durationMs:val('durationMs'),log,...(any?{damage:avg}:{})};
  return c
 }
 function actionView(a){
  if(!a)return '';
  const format=n=>n??'待核';
  const stats=[['标记出手 / 确认空挥',format(a.marked)+' / '+format(a.confirmedMisses)],
   ['平均每次出手命中',format(a.hitsPerUse)],['每秒有效命中',format(a.hitsPerSecond)]];
  return '<div class="sqStats">'+stats.map(([label,n])=>'<div><small>'+label+'</small><strong>'+cleanText(n)+'</strong></div>').join('')+'</div>'+
   '<p>旋风击已记录 '+a.recordedHits+' 次有效命中。'+(a.marked==null?'未标记出手，无法区分多段命中与空挥。':
    (a.unresolved?'另有 '+a.unresolved+' 次出手结果待核。':'')+(a.unassignedHits?'有 '+a.unassignedHits+' 次命中未编号。':''))+'</p>'
 }
 function eventText(t){
  const landed=t.reason==='use'?(t.actionHits==null?'命中待核':t.actionHits===0?'空挥':t.actionHits+' 次有效命中'):
   t.landed===false?'空':t.landed===true?'中':'';
  const detail=t.wave?' · 钟上异常 '+cleanText(t.wave.elements??'待核')+' · 接触 '+t.wave.contacts+' / 计次 '+t.wave.spent:'';
  return '<td>'+cleanText(reasons[t.reason])+(landed?' · '+landed:'')+' · '+t.combo+' 连击'+detail+'</td>'
 }
 function trace(r){
  if(!r)return '';
  const rows=r.cases.map(({mode,totals:t,hit:h,unknown:u,windowDps},i)=>`<tr><td>${modes[i]}</td><td>${t.strike} / ${t.drop}</td><td>${t.touch} / ${t.wave}</td><td>${t.cooldown}</td><td>${h.impact} / ${h.wave}${u.impact+u.wave?'（部分待核）':''}</td><td>${windowDps??'未折算'}</td></tr>`);
  return `<h3>回放 · ${r.durationMs/1000} 秒，${r.rows} 条记录</h3>${actionView(r.actions)}
  <div class="sqScroll"><table><thead><tr><th>耐久假设</th><th>打击 / 落钟</th><th>敲钟 / 震波</th><th>冷却内</th><th>命中目标的落钟 / 震波</th><th>窗口每秒伤害</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
  ${r.cases.map((x,i)=>x.rhythm?'<p>'+modes[i]+'　每秒震波 '+x.rhythm.emittedPerSec+'，打中目标 '+(x.rhythm.landedPerSec??'待核')+'</p>':'').join('')}
  <p>${join(r.notes)}</p><small>${cleanText(r.scope)}</small>
  <details><summary>逐次核对触发结果</summary><div class="sqScroll bellTrace"><table><thead><tr><th>毫秒 / 编号</th><th>${modes[0]}</th><th>${modes[1]}</th></tr></thead><tbody>${r.cases[0].timeline.map((x,i)=>'<tr><td>'+x.ms+(x.actionId?' · 挥 #'+x.actionId:x.id?' · 钟 '+x.id:'')+'</td>'+r.cases.map(c=>eventText(c.timeline[i])).join('')+'</tr>').join('')}</tbody></table></div></details>`
 }
 function conditions(s){
  if(!s?.scenarios?.length)return '';
  const range=([a,b])=>a===b?'×'+a:'×'+a+' – '+b;
  const rows=s.scenarios.map(row=>'<tr'+(row.recent===s.recent?' class="bellActive"':'')+'><td>'+row.recent+' 种</td><td>'+range(row.grouped)+'</td><td>'+range(row.isolated)+'</td></tr>');
  return '<h3>同一击的条件对照</h3><div class="sqScroll"><table><thead><tr><th>过去 8 秒用过</th><th>敌人身边有友军</th><th>敌人孤立</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'+
   '<p>仅改变侍从使用的不同技能数和敌人周围 6 米内是否有其友军。'+
   (s.elemental&&s.fraction==null?'区间两端分别按 0% 和 100% 元素伤害计算，请在同一端比较。':'')+
   '这些假设不代表技能实际使用频率或整套伤害。</p>'
 }
 function view(c){
  if(!c)return '';
  const {whirling:w,bell:b,supports:s,holyflame:l}=c;
  const table=b?`<h3>单钟等间隔试验</h3>
    <p>每次从落地后一个间隔开始。存续 ${b.durationMs/1000} 秒，达到次数上限即停止。冷却中的敲击是否消耗耐久尚未实测，两种算法分别列出。</p>
    <div class="sqScroll"><table><thead><tr><th>敲击间隔</th><th>每次扣次数 · 震波数</th><th>仅触发扣次数 · 震波数</th></tr></thead>
    <tbody>${c.periods.map(p=>'<tr'+(p.ms===c.custom?.periodMs?' class="bellActive"':'')+'><td>'+p.ms+' 毫秒</td>'+[p.all,p.ready].map(n=>'<td><meter min="0" max="'+b.hitLimit+'" value="'+n+'"></meter> '+n+'</td>').join('')+'</tr>').join('')}</tbody></table></div>
    ${c.custom?'<p>按 '+c.custom.periodMs+' 毫秒敲钟，震波触发时刻（毫秒）</p>'+c.custom.cases.map((x,i)=>'<p>'+modes[i]+'　'+(x.times.join(' · ')||'无')+'</p>').join(''):''}
    <small>表中均为假设。敲钟频率需观察，不能由攻速直接推出。震波还要打中敌人才有伤害。</small>`:'';
  return trace(c.replay)+`<h3>现装技能 · 基础倍率</h3>
   <div class="sqStats">${[['旋风击',w?.attackPct],['落钟',b?.impactPct],['单次震波',b?.shockwavePct]].map(([name,n])=>'<div><small>'+name+'</small><strong>'+(n==null?'待核':n+'%')+'</strong></div>').join('')}</div>
   ${b?'<p>'+b.combo+' 连击可放钟，冷却 '+b.cooldownMs+' 毫秒，可同时存在 '+b.maxBells+' 口。每口承受 '+b.hitLimit+' 次击中，震波间隔至少 '+b.shockwaveCooldownMs+' 毫秒。'+(b.morePerHitPct==null?'品质未核实。':'普通品质的每次受击震波总增为 '+b.morePerHitPct+'%。')+'</p>':''}
   ${s?'<h3>已连接辅助与近期技能</h3><p>过去 8 秒假设使用 '+s.recent+' 种技能。'+(s.vorana?'沃拉娜仅在目标孤立时使击中总增 25%。':'')+(s.elemental?'元素军械 II 只使攻击的元素部分总增 25%。':'')+(s.feeding?'狂噬 II 使召唤伤害总增 35%，同时使召唤承伤总增 30%。':'')+'</p><p><b>条件倍率 '+(s.selected==null?s.low+' 至 '+s.high:s.selected)+' 倍</b>　侍从承伤系数 '+s.minionTaken+'。</p><small>'+cleanText(s.scope)+'</small>':''}
   ${l?'<h3>圣焰羁绊 · 连到侍从时</h3><p>'+l.level+' 级羁绊基础 '+l.base.join('–')+'，现装 '+l.life+' 生命再加 '+l.extra+'，合计附加 '+l.added.join('–')+' 火焰伤害。'+(l.mean==null?'覆盖率待核。':'按 '+l.linkPct+'% 覆盖，平均每击附加 '+l.mean+'。')+'</p><small>'+cleanText(l.scope)+'</small>':''}
   ${b&&c.wave?'<p>每种已选异常使震波额外获得物理伤害的 '+b.physicalAsExtraPerAilmentPct+'% 作为对应元素。当前按 '+textWave(c.wave)+' 试算。添加节杖候选后，可在换杖对照查看影响。</p>':''}
   ${conditions(s)}${table}<p>${join(c.notes)}</p>`
 }
 function textWave(w){
  const convert=Object.entries(w.convert).map(([k,v])=>'物理转'+types[k]+' '+v+'%');
  return cleanText([w.elements??'异常未知',w.stacks+' 层品质',...convert].join(' · '))
 }
 return {panel,config,view,example}
})();

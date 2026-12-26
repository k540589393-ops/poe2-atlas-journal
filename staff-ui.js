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
 const opponents={map:'普通怪',boss:'标准首领',custom:'自定敌人'};
 const enemyFields={armour:'护甲',fire:'火抗',cold:'冰抗',lightning:'电抗',chaos:'混抗'};
 const modes={fixed:'固定分享等级',extra:'分享未计杖',included:'分享已计原杖',observed:'实填等级'};
 const precisionKeys=['accuracy','bannerAccuracy','chance'];
 function precisionFields(suffix,x){
  return '<details '+(x?'open':'')+'><summary>侍从命中 · '+(suffix===''?'现用':'候选 '+(suffix+1))+'</summary>'+
   '<small>填这把杖下侍从的有效命中值，或只填固定命中率。已计距离和加成，有旗值留空时沿用无旗值。三段共用，未知可留空。</small>'+
   '<div class="staffTools">'+precisionKeys.map((key,i)=>'<label>'+['无旗命中值','有旗命中值','或固定命中率 %'][i]+
    '<input type="number" min="0" '+(i===2?'max="100" step="any"':'max="10000000"')+' name="staffPrecision_'+key+suffix+
    '" placeholder="可留空" value="'+esc(x?.[key])+'"></label>').join('')+'</div></details>'
 }
 const observedFields=(suffix,values)=>'<div class="staffTools">'+[['whirling','旋风击'],['bell','风雷钟']].map(([k,n])=>
  '<label>'+n+'有效等级<input type="number" min="1" max="40" name="staffLevel_'+k+suffix+'" placeholder="可留空" value="'+esc(values?.[k])+'"></label>').join('')+'</div>';
 function panel(saved={}){
  const candidates=saved.candidates||[];
  return `<details class="staffLab bellLab"><summary>侍从节杖 · 换杖对照与国服报价</summary>
   <p>在侍从装备栏悬停节杖，按 Ctrl+C，粘贴完整物品文字。保留当前镶嵌。只想看报价可以先留空。</p>
   <label>现用节杖<textarea name="staffCurrent" rows="4" maxlength="8192" spellcheck="false" placeholder="物品类别: 节杖">${esc(saved.current)}</textarea></label>
   <p>粘贴后可直接看旋风击、落钟和震波的武器基数。改动节杖原文会清空该杖的实填等级和命中数据。</p>
   ${observedFields('',saved.observed)}
   ${precisionFields('',saved.precision)}
   <details class="staffOpponent" ${saved.enemy||saved.targetLevel?'open':''}><summary>敌人防御 · 普通怪与标准首领</summary>
    <p>两组 PoB 预设共用怪物等级，默认跟随角色，最高 85。已知具体敌人的防御时可再加一组，不要填自己的抗性。</p>
    <div class="sqGrid"><label>对照怪物等级<input name="staffTargetLevel" type="number" min="1" max="85" placeholder="跟随角色" value="${esc(saved.targetLevel)}"></label>
     ${Object.entries(enemyFields).map(([k,label])=>'<label>自定敌人'+label+(k==='armour'?'':' %')+'<input name="staffEnemy_'+k+'" type="number" '+(k==='armour'?'min="0" max="10000000"':'min="-200" max="90"')+' placeholder="可留空" value="'+esc(saved.enemy?.[k])+'"></label>').join('')}</div>
    <label>自定敌人闪避值<input name="staffEnemyEvasion" type="number" min="0" max="10000000" placeholder="按命中值计算时填写" value="${esc(saved.enemyEvasion)}"></label>
    <small>自定护甲和四抗需全部填写，抗性填生效值。仅当填写侍从命中值时需要额外提供闪避值。</small>
   </details>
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
     ${observedFields(i,candidates[i]?.observed)}
     ${precisionFields(i,candidates[i]?.precision)}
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
  const levels=(suffix,text)=>{
   const observed={};
   for(const k of ['whirling','bell']){
    const name='staffLevel_'+k+suffix;
    if(!el[name]||el[name].value==='')continue;
    const n=val(name);
    if(!text||!Number.isInteger(n)||n<1||n>40)throw Error('请先粘贴对应节杖，再填 1 至 40 的侍从技能有效等级。');
    observed[k]=n
   }
   const precision={};
   for(const k of precisionKeys){
    const name='staffPrecision_'+k+suffix;
    if(!el[name]||el[name].value==='')continue;
    const n=val(name);
    if(!text||!Number.isFinite(n)||n<0||(k==='chance'?n>100:!Number.isInteger(n)||n>1e7))
     throw Error('请粘贴对应节杖，命中值须为 0 至 1000 万的整数，命中率须在 0 至 100 之间。');
    precision[k]=n
   }
   if(precision.chance!=null&&Object.keys(precision).length!==1)throw Error('同一把杖只能选择命中值或固定命中率。');
   if(precision.bannerAccuracy!=null&&precision.accuracy==null)throw Error('请同时提供无旗命中值。');
   return {...(Object.keys(observed).length?{observed}:{}),...(Object.keys(precision).length?{precision}:{})}
  };
  const read=levels('',current);
  if(el.staffTargetLevel?.value){
   read.targetLevel=val('staffTargetLevel');
   if(!Number.isInteger(read.targetLevel)||read.targetLevel<1||read.targetLevel>85)throw Error('对照怪物等级请填 1 至 85 的整数。')
  }
  const inputs=Object.keys(enemyFields);
  if(inputs.some(k=>el['staffEnemy_'+k]?.value)){
   read.enemy={};
   for(const k of inputs){
    const v=el['staffEnemy_'+k]&&val('staffEnemy_'+k);
    if(!Number.isInteger(v)||(k==='armour'?v<0||v>1e7:v< -200||v>90))throw Error('自定敌人请填全护甲和四抗。护甲为 0 至 1000 万，抗性为 -200 至 90，均取整数。');
    read.enemy[k]=v
   }
  }
  if(el.staffEnemyEvasion?.value){
   read.enemyEvasion=val('staffEnemyEvasion');
   if(!read.enemy||!Number.isInteger(read.enemyEvasion)||read.enemyEvasion<0||read.enemyEvasion>1e7)
    throw Error('请填全自定敌人，再提供 0 至 1000 万的整数闪避值。')
  }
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
   const actual=levels(i,text);
   return text?[{text,...actual,...(price!=null?{price,currency}:{})}]:[]
  });
  if(!current&&!read.targetLevel&&!read.enemy&&!Object.keys(panel).length&&!Object.keys(budget).length&&!candidates.length)return;
  return {...read,...(current?{current}:{}),...(Object.keys(panel).length?{panel}:{}),...(Object.keys(budget).length?{budget}:{}),candidates}
 }
 function hitView(basis,comparison){
  if(!basis||!basis.rows.some(r=>r.bell||r.whirling))return '';
  const grid=(header,rows)=>'<div class="sqScroll"><table><thead><tr>'+header.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const sections=['strike','impact','wave'];
  const rows=basis.rows.map(x=>[modes[x.mode],fmt(x.whirling)+' / '+fmt(x.bell),...sections.map(k=>fmt(x.mean[k]))]);
  const deltas=comparison?.rows||[];
  const replay=deltas.some(d=>d.replay);
  const labels={strike:'旋风击',impact:'落钟',wave:'震波',all:'回放（全部接触）',ready:'回放（仅触发）'};
  const flips=[...new Set(deltas.flatMap(d=>d.flips||[]))].map(k=>labels[k]).filter(Boolean);
  const rowsByEnemy=deltas.flatMap(d=>(d.vs||[]).map(x=>[modes[d.mode],opponents[x.id],...sections.map(k=>pct(x.gains[k])),
   ...(replay?[(x.replay||[]).map(h=>pct(h.pct)).join(' / ')]:[])]));
  const defence=rowsByEnemy.length?
   (flips.length?'<p class="staffCaution">换敌人后升降反转 · '+flips.join('、')+'。先按目标场景选杖。</p>':'')+
   '<details '+(flips.length?'open':'')+'><summary>敌人减伤后 · 非暴击武器基数变化</summary>'+
   grid(['等级条件','敌人','旋风击','落钟','震波',...(replay?['同段记录 · 双耐久假设']:[])],rowsByEnemy)+
   (comparison.unresolvedTarget?'<p class="staffCaution">部分结果待核。请检查现装与候选的元素分项及基准值。</p>':'')+
   '<small>各类型伤害上下限分别取整，再按单段物理均伤算护甲，元素和混沌各按对应抗性结算。未计其他增伤、转伤、破甲或穿透。不能与指数相乘。</small></details>':'';
  return '<div class="staffBasis"><b>每次命中的武器基数</b>　面板均值 '+fmt(basis.total)+'。仅乘技能倍率，不含其他加成和敌人减伤。'+
   grid(['等级条件','旋风 / 钟','旋风击','落钟','震波'],rows)+
   (basis.secondsPerUse?'<small>单看节杖攻速，旋风击每次 '+fmt(basis.secondsPerUse)+' 秒。一轮可多次命中，三种伤害不能直接相加。</small>':'')+
   (deltas.length?'<h4>相对现用杖 · 各段武器基数变化</h4>'+
    grid(['等级条件','旋风击','落钟','震波','含等级的旋风击指数',...(replay?['同段记录 · 双耐久假设']:[])],deltas.map(d=>
     [modes[d.mode],...sections.map(k=>pct(d.gains[k])),d.index?span({minPct:d.index.low,maxPct:d.index.high}):'待核',
      ...(replay?[(d.replay||[]).map(x=>pct(x.pct)).join(' / ')]:[])]))+
    (replay?'<small>只用已确认的击中数，按全部接触扣次数 / 仅触发扣次数排列。未使用手填均伤。</small>':'')+
    (comparison.uncertain?'<p class="staffCaution">等级假设会改变升级判断。先核实两把杖下旋风击的有效等级。</p>':''):'')+
   defence+'<small>分享未计杖时分别加各自的词缀，已计原杖时先扣原杖再加候选。实填等级不再叠加。以上均不代表实战 DPS。</small></div>'
 }
 function goalsView(goals){
  const lines=goals.rows.filter(x=>x.id!=='boss').map(x=>{
   const who=x.id==='custom'?'自定敌人':fmt(x.level)+' 级普通怪和标准首领';
   const input=x.current?'　现用杖无旗 / 有旗 '+x.current.map(n=>n==null?'待核':fmt(n)+'%').join(' / '):'';
   return '<p>'+who+' · 闪避 '+fmt(x.evasion)+'　90% 命中需 '+fmt(x.at90)+'　100% 命中需 '+fmt(x.at100)+input+'</p>'
  });
  return '<details><summary>侍从命中门槛 · 按敌人闪避换算</summary>'+lines.join('')+
   '<small>按 PoB2 显示百分比取整，假定目标不格挡。门槛是考虑距离等因素后的有效命中值。请在侍从节杖里填侍从自己的数据，不能照抄本体。</small></details>'
 }
 function expectationView(x,trial){
  if(!x)return '';
  if(x.unavailable)return '<p class="staffCaution">'+esc(x.unavailable)+'</p>';
  const range=(r,raw=false)=>!r?'待核':r[0]===r[1]?(raw?fmt(r[0])+'%':pct(r[0])):r.map(n=>raw?fmt(n)+'%':pct(n)).join(' 至 ');
  const assumed=['现用','候选'].filter((_,i)=>x.assumed[i]);
  const delta=[],details=[],waves=[],records=[];
  for(const m of x.rows)for(const t of m.targets){
   const pair=(v)=>v?v.map(r=>range(r,true)).join(' → '):'待核';
   const requirement=!t.count?'待核':t.failed===t.count?'全中也未超过':range(t.required,true)+(t.failed?' · 部分条件全中也未超过':'');
   delta.push([modes[m.mode],opponents[t.id],range(t.pace),requirement]);
   details.push([modes[m.mode],opponents[t.id],pair(t.hit),pair(t.confirmedCrit),...['strike','impact','wave'].map(k=>range(t.attempts?.[k]))])
   if(t.waveEffect)waves.push([modes[m.mode],opponents[t.id],range(t.waveEffect.without),range(t.attempts.wave),
    ...t.waveEffect.boost.map(r=>range(r)),t.waveEffect.flip?'有反转':'—']);
   if(trial?.cases)records.push([modes[m.mode],opponents[t.id],...trial.cases.map(c=>{
    const q=c.rows?.find(z=>z.mode===m.mode)?.targets.find(z=>z.id===t.id);
    return esc(c.unavailable??q?.unavailable??range(q?.pct))
   })])
  }
  const grid=(cols,rows)=>'<div class="sqScroll"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const changes=Object.entries(x.wave?.convert||{}).map(([k,v])=>'物理转'+({fire:'火',cold:'冰',lightning:'电',chaos:'混沌'})[k]+' '+v+'%');
  return '<div class="staffBasis"><h4>计入命中、暴击和敌人防御</h4>'+
   (assumed.length?'<p class="staffCaution">'+assumed.join('和')+'未填命中，按 100% 上界试算。不能据此认定实战全中。</p>':'')+
   (x.reversed||x.conflict?'<p class="staffCaution">命中试算与原指数或不同场景的升降结论有分歧，请先核对目标和有效命中。</p>':'')+
   grid(['等级条件','敌人','旋风击相对指数','候选超过现用所需命中率'],delta)+
   '<small>按'+(x.byTime?'所填站位时间加权':'四种站位分别试算')+'，计入旋风击出手频率。门槛按候选全程使用同一命中率，取严格超过现用的最小整数百分比。区间上端对应更难超过的条件。</small>'+
   '<details><summary>命中率、确认后暴击率和分段变化</summary>'+
   grid(['等级条件','敌人','命中率','命中后暴击率','旋风击','落钟','震波'],details)+
   '<small>箭头从现用指向候选。各段按一次攻击机会比较，未乘出手频率。未提供自定闪避时，命中值无法换算。按无格挡、普通版马雷格罗手套、常规暴击确认试算，不含实战多段次数。</small></details>'+
   '<p>'+esc(changes.join('、')||'未指定侍从转伤')+'　钟上异常 '+esc(x.wave?.elements??'未知，按无参考')+'　单次品质 '+(x.wave?.stacks??0)+' 层</p>'+
   (waves.length?'<details open><summary>钟上异常和品质对单次震波的影响</summary>'+
    grid(['等级条件','敌人','无异常零层换杖','设定条件换杖','现用自身增幅','候选自身增幅','方向'],waves)+
    '<small>前两项比较换杖前后，后两项对照同一把杖无异常、零层时的震波。不能重复相乘。</small></details>':'')+
   (trial?.unavailable?'<p>'+esc(trial.unavailable)+'</p>':records.length?'<details open><summary>按同一段命中记录换杖</summary>'+
    (trial.conflict||trial.reversed?'<p class="staffCaution">回放的升降方向有分歧，不能仅按旋风击指数换杖。</p>':'')+
    grid(['等级条件','敌人','每次接触扣次数','仅触发扣次数'],records)+
    '<small>'+esc(trial.scope)+'</small></details>':'')+'</div>'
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
    ${row?'<div class="staffGain"><b>'+(row.comparison?.uncertain?'升级结论取决于等级':row.comparison?.sensitive?'收益取决于敌人':row.expectation?.flip||row.bellTrial?.conflict||row.bellTrial?.reversed?'震波或回放需复核':row.expectation?.conflict||row.expectation?.reversed?'计入命中后需复核':outcomes[row.outcome])+'</b>　'+(x.ok?'固定等级旋风击指数 '+span(x):esc(x.reason))+'</div>':''}
    ${expectationView(row?.expectation,row?.bellTrial)}
    ${row?.outcome==='blocked'?'':hitView(s.basis,row?.comparison)}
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
  const enemies=(a.targets||[]).map(t=>opponents[t.id]+(t.level?' '+fmt(t.level)+' 级':'')+' · 护甲 '+fmt(t.armour)+' · 闪避 '+fmt(t.evasion)+' · 火 / 冰 / 电 / 混 '+[t.fire,t.cold,t.lightning,t.chaos].map(v=>fmt(v)+'%').join(' / '));
  return (d.rows.some(r=>r.comparison)&&enemies.length?'<div class="staffGain"><b>敌人假设 · PoB 0.28 预设与手填值</b><br>'+enemies.join('<br>')+'</div>':'')+(d.current?card(d.current,'现用'):'<p>缺少现用节杖，暂时只列候选面板和需求。</p>')+
   d.rows.map(r=>card(r.staff,live?'报价 '+r.id:'候选 '+(numbers[r.id-1]??r.id),r.price!=null?r.price+' '+coinNames[r.currency]:'价格未填',r,live)).join('')+
   '<details><summary>换杖对照的输入与边界</summary><p>伙伴额外冰霜 '+a.extraCold+'%，额外混沌 '+a.extraChaos+'%。元素军械为攻击元素部分提供 '+a.elementalMore+'% 总增。在场点伤均值 '+fmt(a.allyFlat)+'，其中元素 '+fmt(a.allyElemental)+'。'+
   (a.gloveCrit==null?'手套未核。':'手套暴击提高 '+a.gloveCrit+'%'+(a.gloveDefault?'（按低值假设）':'')+'。')+'条件或未识别词缀 '+a.ignored+' 条。</p>'+d.limits.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details>'
 }
 function init(form,config,stateKey){
  const el=form.elements,box=$('#staffMarket'),result=$('#staffResult');
  const clearLevels=suffix=>{
   for(const key of precisionKeys){
    const field=el['staffPrecision_'+key+suffix];
    if(field)field.value=''
   }
   for(const key of ['whirling','bell']){
    const field=el['staffLevel_'+key+suffix];
    if(field)field.value=''
   }
  };
  for(const suffix of ['',...ids])el[suffix===''?'staffCurrent':'staffItem'+suffix]?.addEventListener?.('input',()=>clearLevels(suffix));
  const renderManual=d=>view(d,ids.filter(i=>el['staffItem'+i].value.trim()).map(i=>i+1));
  let serial=0,busy=false;
  // Keep source identities only in this form, never in saved staff config,
  // joint comparisons or model input. Hand-edited rows lose their origin.
  const tracked=new Map(),sources=$('#staffSources');
  const reason={price:'价格或币种变化',item:'物品发生变化',gone:'挂单已失效'};
  const scope=()=>JSON.stringify([stateKey(),identity,hash,league(),saved.strategy,saved.price,
   ...precisionKeys.map(k=>el['staffPrecision_'+k]?.value),el.staffEnemyEvasion?.value,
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
     if(same==null)clearLevels(slot);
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
 return {panel,config,init,view,goalsView}
})();

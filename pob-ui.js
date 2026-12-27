'use strict';
let linkedPob=null;
function pobDamageMode(row){
 if(row.unsupported||row.squireGroup||row.triggerUnverified)return null;
 if(Number.isFinite(row.averageDamage)&&row.averageDamage>0){
  const name=row.statSet===2?'落钟冲击':row.statSet===3?'震波':'';
  return {label:name+'单次平均伤害',key:'averageDamage'}
 }
 if(!row.showAverage&&Number.isFinite(row.dps)&&row.dps>0)return {label:'主技能 DPS',key:'dps'};
 return null
}
function pobDamageText(row,fmt,change={},pct=()=>''){
 const mode=pobDamageMode(row);
 return mode?mode.label+' '+fmt(row[mode.key])+pct(change[mode.key+'Pct']):'伤害未覆盖'
}
function pobDamagePair(a,b,d,fmt,pct){
 const first=pobDamageMode(a),last=pobDamageMode(b);
 if(!first&&!last)return '伤害未覆盖';
 if(first?.label!==last?.label)return pobDamageText(a,fmt)+' → '+pobDamageText(b,fmt)+'（口径不同，未比较）';
 return first.label+'　'+fmt(a[first.key])+' → '+fmt(b[first.key])+pct(d[first.key+'Pct'])
}
function enemyDefenseText(enemies,fmt){
 if(!enemies)return [];
 const rows=[],types=[['fire','火'],['cold','冰'],['lightning','电'],['chaos','混']];
 const list=(record,keys,suffix)=>keys.filter(([key])=>Number.isFinite(record?.[key]))
  .map(([key,name])=>name+fmt(record[key])+suffix).join(' / ');
 let hits=false;
 function add(label,data){
  if(!data)return;
  const base=data.base||{},parts=[];
  if(Number.isFinite(data.level))parts.push(fmt(data.level)+' 级');
  if(Number.isFinite(base.armour))parts.push('基础护甲 '+fmt(base.armour));
  if(Number.isFinite(base.evasion))parts.push('基础闪避 '+fmt(base.evasion));
  if(Number.isFinite(base.physicalReduction))parts.push('配置物理减伤 '+fmt(base.physicalReduction)+'%');
  const raw=list(base,types,'%'),res=list(data.resist,types,'%');
  if(raw)parts.push('配置抗性 '+raw);
  if(res)parts.push('通用抗性 '+res);
  if(parts.length)rows.push(label+'　'+parts.join('　'));
  const hit=list(data.playerHit,[['physical','物理'],...types],' 倍');
  if(hit){hits=true;rows.push(label+'　本体非暴击命中倍率　'+hit)}
 }
 for(const [key,name] of [['map','普通怪'],['boss','标准首领']]){
  const a=enemies.before?.[key],b=enemies.after?.[key];
  if(JSON.stringify(a)===JSON.stringify(b))add(name,a);
  else{add(name+' · 改前',a);add(name+' · 改后',b)}
 }
 if(!rows.length)return [];
 return ['敌人防御 · PoB2 模拟。通用抗性已计减抗与上限，未计技能穿透。缺项未知。',...rows,
  ...(hits?['命中倍率包含减伤与易伤，已计入本体伤害。不要重复套用或用于侍从。']:[])]
}
function playerHitText(hits,fmt){
 if(!hits)return [];
 const rows=[],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function add(label,data){
  if(!data)return;
  for(const [key,title] of [['main','主手'],['off','副手'],['spell','法术']]){
   const h=data[key];
   if(!h)continue;
   const parts=[];
   if(Number.isFinite(h.accuracy))parts.push('命中值 '+fmt(h.accuracy));
   if(h.enemyBlockChance>0){
    if(Number.isFinite(h.accuracyHitChance))parts.push('格挡前命中 '+fmt(h.accuracyHitChance)+'%');
    parts.push('敌方格挡 '+fmt(h.enemyBlockChance)+'%')
   }
   parts.push((h.enemyBlockChance>0?'格挡后命中 ':'命中率 ')+fmt(h.hitChance)+'%');
   if(Number.isFinite(h.critChance)){
    if(Number.isFinite(h.preEffectiveCritChance)&&fmt(h.preEffectiveCritChance)!==fmt(h.critChance))
     parts.push('初判暴击 '+fmt(h.preEffectiveCritChance)+'%');
    parts.push('有效暴击 '+fmt(h.critChance)+'%')
   }
   if(Number.isFinite(h.critMultiplier))parts.push('暴击伤害 '+fmt(h.critMultiplier)+' 倍');
   rows.push(label+' · '+title+'　'+parts.join('　'))
  }
 }
 const both=['before','after'].every(k=>same(hits[k]?.map,hits[k]?.boss));
 const scenes=both?[['map','普通怪与标准首领']]:[['map','普通怪'],['boss','标准首领']];
 for(const [key,name] of scenes){
  const a=hits.before?.[key],b=hits.after?.[key];
  if(same(a,b))add(name,a);
  else{add(name+' · 改前',a);add(name+' · 改后',b)}
 }
 if(!rows.length)return [];
 return ['本体命中与暴击 · PoB2 模拟',...rows,
  '有效暴击按已命中的攻击或法术计算，已计入伤害。无法由此推断实战命中次数、触发频率或侍从暴击。']
}
function playerDamageText(damage,fmt){
 if(!damage)return [];
 const names={physical:'物理',fire:'火焰',cold:'冰霜',lightning:'闪电',chaos:'混沌'};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),rows=[],routes=[];
 const number=v=>v>0&&v<0.005?'<0.01':fmt(v);
 function add(label,data){
  if(!data)return;
  for(const [key,title] of [['main','主手'],['off','副手'],['spell','法术']]){
   const part=data[key];
   if(!part)continue;
   const pieces=Object.entries(part.byType).sort((a,b)=>b[1]-a[1])
    .map(([k,n])=>names[k]+' '+number(n)+'（'+number(n/part.averageHit*100)+'%）');
   rows.push(label+' · '+title+'　命中均伤 '+number(part.averageHit)+'　'+pieces.join(' / '));
   const path=part.conversions?.map(({from,to,pct})=>names[from]+'→'+names[to]+' '+pct+'%').join(' / ');
   routes.push({source:label+' · '+title,path})
  }
  if(data.dualMode)rows.push(label+'　计入未命中后双持'+(data.dualMode==='mean'?'平均 ':'合计 ')+number(data.averageDamage))
 }
 const both=['before','after'].every(k=>same(damage[k]?.map,damage[k]?.boss));
 const scenes=both?[['map','普通怪与标准首领']]:[['map','普通怪'],['boss','标准首领']];
 for(const [key,name] of scenes){
  const a=damage.before?.[key],b=damage.after?.[key];
  if(same(a,b))add(name,a);
  else{add(name+' · 改前',a);add(name+' · 改后',b)}
 }
 if(!rows.length)return [];
 if(routes.some(r=>r.path)){
  if(routes.every(r=>r.path===routes[0].path))rows.push('基础伤害转化　'+routes[0].path);
  else for(const r of routes)if(r.path)rows.push(r.source+'　基础伤害转化 '+r.path);
  rows.push('转化比例按来源基础伤害计算，括号内的占比按最终命中伤害计算。')
 }
 return ['本体命中伤害构成 · 成功命中的均伤已计暴击和敌方减伤，不含持续伤害。',...rows]
}
function currentPobKey(){
 return linkedPob&&linkedPob.id===identity&&linkedPob.hash===hash?linkedPob.key:undefined
}
function pobPanel(){
 const fields=[['life','生命',2000],['fire','火抗',150],['cold','冰抗',150],['light','电抗',150],['chaos','混抗',150]];
 return `<details id="pobTrial" class="panel" ontoggle="if(this.open)checkEngine(this.querySelector('form'))">
  <summary><strong>PoB2 构筑对比</strong>　普通怪与标准首领 · 试验功能</summary>
  <form onsubmit="runPobTrial(event)" oninput="this.querySelector('output').replaceChildren();checkSupportSelection(this)">
   <p>比较同一构筑的两种配置。可转换当前角色，或粘贴自己的 PoB2 导出码。不会覆盖角色或自动发送给 AI。</p>
   <label>本机计算环境<select name="engineVersion" onchange="this.form.engineChosen=true;switchEngine(this.form)">
    <option value="0.26.0">PoB2 0.26.0　旧版对照</option>
    <option value="0.28.0">PoB2 0.28.0　国服 1.0 任务与装备授予核对</option>
   </select></label>
   <p class="engineNote" aria-live="polite"></p>
   <fieldset class="trialAuras" hidden>
    <legend>精魂开关 · 仅在试算中关闭</legend>
    <p>WeGame 没有提供实际开关。两套配置都按同一选择试算，保留胸甲授予的不灭传承与战旗。仅勾选构筑里确实存在的独立技能。</p>
    <div>
     <label><input type="checkbox" value="OverwhelmingPresencePlayer"> 压迫气场</label>
     <label><input type="checkbox" value="MagmaBarrierPlayer"> 岩浆屏障</label>
     <label><input type="checkbox" value="TimeOfNeedPlayer"> 紧急时刻</label>
    </div>
   </fieldset>
   <button type="button" class="more" onclick="importPobProfile(this)" ${online&&hasSync?'':'disabled'}>从当前 WeGame 角色生成</button>
   <p>转换将重新核对 WeGame 分享数据，仅向本机离线转换器提供游戏属性。首次请在手记目录运行 <code>node tools/setup-converter.cjs</code>。演示档案不支持转换。</p>
   <div class="pobSource" aria-live="polite"></div>
   <label>PoB2 导出码或 XML<textarea name="code" rows="3" oninput="resetPobImport(this.form)" required maxlength="600000" spellcheck="false" autocomplete="off" placeholder="仅粘贴自己信任的构筑。数据只在本机计算，不保存到手记。"></textarea></label>
   <label><input class="unitSwitch" type="checkbox" onchange="choosePobUnit(this)"> 试算灵体的一种攻击或法术</label>
   <section class="unitOptions" aria-live="polite"></section>
   <details class="trialSupports">
    <summary>替换辅助宝石 · 可选</summary>
    <p>选好主技能或粘贴导出码后读取。灵体请先指定变体和动作。只在本机查询，不调用 AI。</p>
    <button type="button" class="more" id="loadSupports" onclick="loadPobSupports(this)">读取兼容辅助</button>
    <section aria-live="polite"></section>
   </details>
   <fieldset><legend>拟议改动</legend>
   <label><input type="checkbox" name="upgrade" checked> 主技能宝石升一级</label>
   <p>填写固定属性的净变化，减少请填负数。抗性填百分点。留空表示不变。</p>
   <div>${fields.map(([k,label,max])=>'<label>'+label+'<input name="'+k+'" type="number" min="-'+max+'" max="'+max+'" placeholder="0"></label>').join('')}</div>
   </fieldset>
   <button class="gold">比较伤害与生存</button>
   <output aria-live="polite"></output>
   <p>首次使用请在手记目录运行 <code>node tools/setup-pob.cjs</code> 安装可选引擎，需 Windows x64，下载约 428 MB。</p>
  </form></details>`
}
async function checkEngine(form){
 const v=form.elements.engineVersion.value,modern=v==='0.28.0',note=form.querySelector('.engineNote');
 const instructions=modern?'先装 0.26.0，再运行「安装新版计算组件.cmd」安装或刷新。':'请先运行「安装构筑计算组件.cmd」。';
 note.textContent='正在检查本机组件…';
 try{
  const res=await fetch('/api/pob/engines',{headers:{'X-Journal':'1'},signal:AbortSignal.timeout(5000)});
  const versions=(await res.json()).versions;
  if(v!==form.elements.engineVersion.value)return;
  form.hasNewEngine=versions.some(x=>x.version==='0.28.0'&&x.installed);
  const state=versions.find(x=>x.version===v);
  note.textContent=state?.installed?(modern?'已安装。转换 WeGame 时从任务记录恢复奖励，保留开关按导入值模拟。粘贴的导出码按原样计算。':'已安装。可手选旧版战役奖励。'):'未检测到可用的 '+v+'。'+instructions
 }catch{if(v===form.elements.engineVersion.value)note.textContent='无法检查本机组件。'+instructions}
}
function toggleRewards(form){
 const fieldset=form.querySelector('.trialAuras');
 fieldset.hidden=form.elements.engineVersion.value!=='0.28.0';
 for(const input of fieldset.querySelectorAll('input')){
  const name={OverwhelmingPresencePlayer:'Overwhelming Presence',MagmaBarrierPlayer:'Magma Barrier',TimeOfNeedPlayer:'Time of Need'}[input.value];
  input.parentNode.hidden=!!form.snapshot&&!form.snapshot.skills.includes(name);
  if(input.parentNode.hidden)input.checked=false
 }
 if(!fieldset.querySelector('label:not([hidden])'))fieldset.hidden=true;
 const detail=form.querySelector('.legacyRewards');
 if(!detail)return;
 detail.hidden=form.elements.engineVersion.value==='0.28.0';
 for(const field of detail.querySelectorAll('select'))field.disabled=detail.hidden
}
function disabledAuras(form){
 const ids=Array.from(form.querySelectorAll('.trialAuras:not([hidden]) label:not([hidden]) input:checked'),x=>x.value);
 return ids.length?ids:undefined
}
function switchEngine(form){
 linkedPob=null;
 clearUnit(form);
 form.planClear?.();
 toggleRewards(form);
 checkEngine(form)
}
function supportSelection(form){
 const e=form.elements,unit=form.querySelector('.unitSwitch').checked;
 return JSON.stringify([e.engineVersion.value,disabledAuras(form),e.group?.value,e.weaponSet?.value,unit,unit&&e.unit_id?.value,unit&&e.unit_action?.value])
}
function clearPobSupports(form){
 form.supports=null;
 form.querySelector('.trialSupports section').replaceChildren()
}
function checkSupportSelection(form){
 if(form.supports&&form.supports.selection!==supportSelection(form))clearPobSupports(form)
}
async function loadPobSupports(button){
 const form=button.form,e=form.elements,box=form.querySelector('.trialSupports section'),snapshot=form.snapshot;
 if(!e.code.reportValidity()||e.group&&!e.group.reportValidity()||e.weaponSet&&!e.weaponSet.reportValidity())return;
 const data={code:e.code.value,engineVersion:e.engineVersion.value,disabledAuras:disabledAuras(form)};
 if(snapshot)Object.assign(data,{source:{id:snapshot.id,hash:snapshot.hash},group:Number(e.group.value),weaponSet:Number(e.weaponSet.value)});
 if(form.querySelector('.unitSwitch').checked){
  if(!e.unit_action||!e.unit_id.reportValidity()||!e.unit_action.reportValidity())return;
  data.minion={id:e.unit_id.value,action:e.unit_action.value}
 }
 const selection=supportSelection(form);
 const stale=()=>!form.isConnected||form.snapshot!==snapshot||data.code!==e.code.value||selection!==supportSelection(form);
 clearPobSupports(form);
 form.querySelector('output').replaceChildren();
 button.disabled=true;box.textContent='PoB2 正在核对辅助与所选技能…';
 try{
  const response=await fetch('/api/pob/supports',{method:'POST',headers:{'Content-Type':'application/json','X-Journal':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(42000)});
  if(!response.ok)throw Error();
  const menu=await response.json();
  if(stale()){box.textContent='技能或构筑已变化，请重新读取。';return}
  if(menu.error){box.textContent=menu.error;return}
  const controls=[];
  const state={selection,menu,controls};
  form.supports=state;
  box.textContent=menu.current.length?menu.options.length+' 项候选。只换已有普通辅助，新宝石按 1 级、0 品质计算，最终以引擎生效结果为准。':'这组没有已启用的辅助，暂不模拟开孔。';
  const labels=new Map([...menu.current,...menu.options].map(x=>[x.name,x.label]));
  state.label=id=>labels.get(id)||id;
  const search=document.createElement('input'),status=document.createElement('small');
  search.type='search';search.placeholder='筛选辅助名称或家族，支持中英文';search.setAttribute('aria-label',search.placeholder);
  status.setAttribute('role','status');
  const names=menu.options.map(x=>[x.name,x.label,x.family].join(' ').toLowerCase());
  const filter=()=>{
   const q=search.value.trim().toLowerCase(),hits=names.map(n=>n.includes(q));
   for(const {select} of controls)Array.from(select.options).slice(1).forEach((opt,i)=>{opt.hidden=!hits[i]&&!opt.selected});
   status.textContent=q?'匹配 '+hits.filter(Boolean).length+' 项，已选项仍保留。筛选仅影响手动选择。':''
  };
  search.oninput=event=>{event.stopPropagation();filter()};
  search.onkeydown=event=>{if(event.key==='Enter')event.preventDefault()};
  state.resetSearch=()=>{search.value='';filter()};
  if(menu.current.some(g=>g.editable)&&names.length)box.append(search,status);
  for(const gem of menu.current){
   const label=document.createElement('label'),select=document.createElement('select');
   label.textContent='第 '+gem.index+' 颗 · '+gem.label+(gem.quality?'　品质 '+gem.quality:'')+(gem.applied?'':'　未在所选动作中生效');
   box.append(label);
   if(!gem.editable){label.append('（保留）');continue}
   select.dataset.support=gem.index;select.add(new Option('保留原辅助',''));
   for(const x of menu.options)select.add(new Option(x.label+' · T'+x.tier+(x.family===gem.family?' · 同族':'')+(x.label!==x.name?'　'+x.name:''),x.name));
   select.onchange=filter;label.append(select);controls.push({gem,select})
  }
  if(controls.length&&menu.key){
   const label=document.createElement('label'),allow=document.createElement('input');
   allow.type='checkbox';allow.className='allowSupports';
   label.append(allow,' 下一次 AI 联合规划也可替换本组辅助。会发送辅助目录和所选动作，覆盖上方手动选择。');
   box.append(label);state.allow=allow
  }
  state.read=()=>{
   const list=controls.filter(c=>c.select.value).map(({gem,select})=>({index:gem.index,from:gem.name,to:select.value}));
   return list.length?list:undefined
  }
 }catch{box.textContent='辅助目录加载失败，请核对本机引擎是否已更新。'}
 finally{button.disabled=false}
}
function clearUnit(form){
 clearPobSupports(form);
 form.querySelector('.unitSwitch').checked=false;
 form.querySelector('.unitOptions').replaceChildren();
 form.querySelector('output').replaceChildren()
}
async function choosePobUnit(toggle){
 const form=toggle.form,box=form.querySelector('.unitOptions');
 if(!toggle.checked){clearUnit(form);return}
 const status=document.createElement('p');
 status.textContent='正在读取本机 PoB2 灵体目录…';box.replaceChildren(status);
 try{
  const res=await fetch('/api/pob/units?engineVersion='+form.elements.engineVersion.value,{headers:{'X-Journal':'1'},signal:AbortSignal.timeout(39000)});
  const {units,error}=await res.json();
  if(!status.isConnected)return;
  if(error||!units?.length){toggle.checked=false;status.textContent=error||'目录不可用。';return}
  box.innerHTML=`<fieldset><legend>灵体动作假设</legend>
   <p>同名灵体的技能可能不同。目录仅列出 PoB2 能识别的动作。无法确定时取消勾选，仍可对比防御。</p>
   <label>筛选目录<input type="search" placeholder="英文名、动作或混沌狂热者"></label>
   <label>变体<select name="unit_id" required></select></label>
   <label>动作<select name="unit_action" required></select></label>
   <div><label>现有数量<input type="number" min="1" max="100" name="unit_count" placeholder="未知"></label>
   <label>改后数量<input type="number" min="1" max="100" name="unit_nextCount" placeholder="不变"></label>
   <label>有效输出时间 %<input type="number" min="0" max="100" step="any" name="unit_uptime" placeholder="未知"></label></div>
   <p>填实战中每只灵体用这个动作输出的时间占比。缺少数量或时间时只估单只，保留按 1 只或填写的数量模拟。</p>
  </fieldset>`;
  const search=box.querySelector('input'),unit=form.elements.unit_id,action=form.elements.unit_action;
  if(form.elements.group?.selectedOptions[0]?.text.includes('混沌狂热者'))search.value='混沌狂热者';
  const actions=()=>{
   action.replaceChildren(new Option('请选择要比较的动作',''));
   for(const a of units.find(u=>u.id===unit.value)?.actions||[])action.add(new Option(a.name+' · '+a.id,a.id))
  };
  const filter=()=>{
   const q=search.value.trim().replace('混沌狂热者','Chaos Zealot').toLowerCase();
   const choices=units.filter(u=>[u.name,u.id,...u.actions.flatMap(a=>[a.name,a.id])].some(x=>x?.toLowerCase().includes(q)));
   unit.replaceChildren(new Option('请选择变体（'+choices.length+' 个候选）',''));
   for(const u of choices)unit.add(new Option(u.name+' · '+u.actions.map(a=>a.name).join(' / ')+' · '+u.id.split('/').slice(-2).join('/'),u.id));
   actions()
  };
  unit.onchange=actions;search.oninput=filter;filter()
 }catch{if(status.isConnected){toggle.checked=false;status.textContent='未能加载目录，请检查计算组件。'}}
}
function resetPobImport(form){
 clearUnit(form);
 if(form.planClear)form.removeEventListener('input',form.planClear);
 form.readRoute=null;
 form.readRunes=null;form.autoRunes=null;form.chooseRoute=null;
 form.gear=null;
 form.snapshot=null;form.querySelector('.pobSource').replaceChildren();form.querySelector('output').replaceChildren();
 for(const el of form.querySelectorAll('.trialAuras input'))el.checked=false;
 toggleRewards(form)
}
function pobRouteControls(form,box){
 const tree=buildKit.summary(P,'auto'),initial=form.pendingNode;
 if(!tree.ids.length||tree.stale)return;
 const settings=buildKit.strategy(P,saved.strategy);
 const details=document.createElement('details');
 details.className='trialRoute';
 details.innerHTML=`<summary>加入天赋路线 · 可选</summary>
  <p>从两套武器共用的节点出发，只新增普通天赋。不会洗点或改动武器专精。</p>
  <label>搜索节点<input type="search" maxlength="70" placeholder="名称、效果或编号"></label>
  <label>目标天赋<select class="routeTarget"></select></label>
  <section></section>
  <label>可用普通天赋点<input type="number" min="0" max="150" placeholder="留空时 AI 不加点"></label>`;
 const [search,budget]=details.querySelectorAll('input'),target=details.querySelector('select'),preview=details.querySelector('section');
 const nearby=buildKit.candidates(P,tree,settings,settings.target||saved.interview?.主技能||'');
 budget.value=(initial?initial.points:settings.available)??'';
 let nodes=[],companion=null;
 const remove=document.createElement('button'),notice=document.createElement('p');
 notice.setAttribute('role','status');
 remove.type='button';remove.textContent='清除侍从路线';
 function previewRoute(){
  companion?.option.remove();companion=null;remove.className='';remove.hidden=true;notice.textContent='';
  nodes=[];preview.replaceChildren();target.setCustomValidity('');
  budget.required=false;budget.min=0;
  if(!target.value)return;
  const r=buildKit.route(P,tree.ids,Number(target.value));
  if(!r.ok||!r.points||r.points>30){
   preview.textContent=!r.ok?r.reason:!r.points?'已连通，请换一个目标。':'单次最多新增 30 点，请选更近的节点。';
   target.setCustomValidity(preview.textContent);return
  }
  budget.required=true;budget.min=r.points;
  const list=document.createElement('ol');
  preview.append('从 '+r.from.name+' 出发，新增 '+r.points+' 点。',list);
  for(const n of r.path){
   const item=document.createElement('li'),label=document.createElement('label');
   label.textContent=n.name+' #'+n.id;
   item.append(label);list.append(item);
   let choice;
   if(n.attribute){
    choice=document.createElement('select');choice.required=true;choice.dataset.attr=n.id;
    for(const [value,text] of [['','选择属性'],['str','力量'],['dex','敏捷'],['int','智慧']])choice.add(new Option(text,value));
    label.append(choice)
   }else if(n.stats?.length)item.append('　'+n.stats.join(' · '));
   nodes.push({id:n.id,choice})
  }
 }
 function results(){
  const query=search.value.trim(),options=query?passiveCore.search(query,40,P.role):nearby;
  target.replaceChildren(new Option('不改天赋',''));
  for(const n of options)target.add(new Option(n.name+' #'+n.id+(n.points?' · '+n.points+' 点':''),n.id));
  previewRoute();
  if(!options.length)preview.textContent='未找到匹配项，可输入其他名称或节点编号。'
 }
 function clearRoute(){
  if(companion&&budget.value===String(companion.available))budget.value=companion.before;
  target.value='';previewRoute()
 }
 search.oninput=results;target.onchange=()=>target.value?previewRoute():clearRoute();
 if(initial){details.open=true;search.value=initial.id}
 results();
 if(initial){
  target.value=initial.id;
  if(target.value)previewRoute();
  else preview.textContent='未能带入目标，请重新选择。'
 }
 if(document.getElementById('growthView')){
  const use=document.createElement('button');
  use.type='button';use.className='more';use.textContent='带入上方侍从路线';
  use.onclick=()=>{
   const pick=squireUI.route();
   if(!pick){notice.textContent='未带入新路线，当前选择保留。请先在上方天赋与技能区填入剩余点数并比较路线。';return}
   const before=companion?.before??budget.value;
   search.value='';results();
   const option=new Option('已复制侍从路线 · '+pick.ids.length+' 点','squire');
   target.add(option);target.value=option.value;option.disabled=true;
   companion={option,before,available:pick.available};nodes=pick.ids.map(id=>({id}));
   remove.className='more';remove.hidden=false;
   budget.required=true;budget.min=nodes.length;budget.value=pick.available;
   preview.textContent='按所选顺序投入 '+nodes.length+' 点。'+pick.ids.map(id=>(passiveCore.lookup(id,P.role)?.name||'节点')+' #'+id).join('、')+'。只带入普通天赋，技能等级与来源需另行核实。';
   notice.textContent='已复制本次路线。上方改动不会自动同步，请重新带入或清除。';
   budget.dispatchEvent(new Event('input',{bubbles:true}))
  };
  remove.onclick=()=>{
   clearRoute();notice.textContent='已清除复制的侍从路线，本次试算不新增天赋。';
   budget.dispatchEvent(new Event('input',{bubbles:true}))
  };
  for(const el of [use,remove,notice])details.insertBefore(el,preview)
 }
 form.readRoute=()=>target.value||companion?{available:Number(budget.value),nodes:nodes.map(({id,choice})=>choice?{id,attribute:choice.value}:{id})}:undefined;
 form.chooseRoute=plan=>{
  if(plan.target&&!details.open)details.open=true;
  search.value=plan.target||'';results();
  target.value=plan.target||'';previewRoute();
  if(plan.target&&(!target.value||nodes.length!==plan.nodes.length||nodes.some((n,i)=>n.id!==plan.nodes[i].id)))throw Error('天赋路线变化，请重新核对。');
  nodes.forEach((n,i)=>{if(n.choice)n.choice.value=plan.nodes[i].attribute})
 };
 box.append(details)
}
function pobPlanningControls(form,box,menu){
 const blocked=new Set([...buildKit.strategy(P,saved.strategy).locked,...P.gear.filter(g=>protect(g)).map(g=>g.slot),
  ...(form.pendingTiers||[]).flatMap(x=>x.items.map(i=>i.slot))]);
 const holes=(menu?.sockets||[]).filter(s=>!blocked.has(s.slot));
 const section=document.createElement('details'),head=document.createElement('summary'),note=document.createElement('p');
 head.textContent='调整防具符文 · '+holes.length+' 个可核对的孔';
 note.textContent='只试已有孔位。保留锁定件、机制装备、腐化件及各套会换下的装备。请核实能否替换和材料成本。';
 section.append(head,note);
 const labelAuto=document.createElement('label'),auto=document.createElement('input');
 auto.type='checkbox';auto.className='autoRunes';
 labelAuto.append(auto,' 自动补抗并复验 · 0.28.0');
 const tip=document.createElement('p');
 tip.textContent='用真实孔位和各元素抗性上限搜索，先填空孔，再考虑替换已有三色抗性符文。按每套装备分别复验，不改游戏。请留空手动符文和面板差值。';
 section.append(labelAuto,tip);
 form.autoRunes=()=>auto.checked?{locked:[...blocked].filter(slot=>['Helm','BodyArmour','Gloves','Boots','Offhand'].includes(slot))}:undefined;
 form.runeLabels=new Map([['None','空孔'],...(menu?.options||[]).map(o=>[o.id,o.name])]);
 const controls=holes.map(s=>{
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=slots[s.slot]+' · 第 '+s.index+' 孔　'+s.label;
  select.dataset.rune=s.slot+'-'+s.index;
  select.add(new Option('保留原状',''));
  for(const o of menu.options)if(o.id!==s.from)select.add(new Option(o.name+' · '+o.effect,o.id));
  label.append(select);section.append(label);return {s,select}
 });
 form.readRunes=()=>{
  const rows=controls.filter(c=>c.select.value).map(({s,select})=>({slot:s.slot,index:s.index,from:s.from,to:select.value}));
  return rows.length?rows:undefined
 };
 const ask=document.createElement('button'),info=document.createElement('p'),message=document.createElement('p');
 ask.type='button';ask.id='planPob';ask.className='more';ask.textContent='让 AI 选天赋、符文和宝石升级并试算';
 info.textContent='可先在「加入天赋路线」填剩余普通点数。默认调用所选模型一次，发送脱敏构筑、攻略、近期回答和试穿词缀。将替换本表的天赋、符文和升一级选择。只在本机验算，不操作游戏。';
 message.setAttribute('role','status');
 const advanced=document.createElement('label'),deep=document.createElement('input'),trace=document.createElement('div');
 deep.type='checkbox';deep.id='planResearch';
 advanced.append(deep,' 多轮验算 · 最多 3 次模型调用。允许用本机宝石资料和 PoB2 核对两次提案，回传模拟摘要与共同假设，再由模型选择或放弃。可能需要几分钟。');
 trace.className='pobResearch';
 deep.onchange=()=>{ask.textContent=deep.checked?'让 AI 对比两套改动并复核':'让 AI 选天赋、符文和宝石升级并试算'};
 box.append(section,info,advanced,ask,message,trace);
 const clear=()=>{message.textContent='';trace.replaceChildren()};
 form.planClear=clear;form.addEventListener('input',clear);
 ask.onclick=async()=>{
  checkSupportSelection(form);
  if(form.querySelector('#loadSupports').disabled){message.textContent='请等待辅助目录加载。';return}
  const supportKey=form.supports?.allow?.checked?form.supports.menu.key:undefined;
  const group=form.elements.group,weapon=form.elements.weaponSet,points=box.querySelector('.trialRoute input[type=number]');
  if(!group.reportValidity()||!weapon.reportValidity())return;
  if(!['responses','chat'].includes(aiSettingsUI.mode())){message.textContent='请先配置 AI 模型接口。';return}
  const available=points?.value?points.valueAsNumber:0;
  if(!Number.isInteger(available)||available<0||available>150){message.textContent='请核对剩余普通点数。';return}
  const snapshot=form.snapshot,choice=form.elements.gearKey?.checked;
  const planKeys=choice?(form.querySelector('.compareTiers')?.checked?form.pendingTiers:[form.gear]).map(x=>x.gearKey):[];
  const key=liveKey();
  const stale=()=>!ask.isConnected||form.snapshot!==snapshot||!hasSync||key!==liveKey()||identity!==snapshot.id||hash!==snapshot.hash||
   choice&&(form.gear!==liveState.verified||liveState.key!==key);
  if(stale()){message.textContent='角色或方案已变化，请重新生成。';return}
  const {strategy,settingsRevision,targets,answers,guide,dialog}=coachInput();
  const engineVersion=form.elements.engineVersion.value;
  const off=disabledAuras(form);
  const experiment=deep.checked?{code:form.elements.code.value,engineVersion,disabledAuras:off}:undefined;
  if(experiment){
   if(!form.reportValidity())return;
   if(form.querySelector('.unitSwitch').checked&&!form.elements.unit_id){message.textContent='请等待灵体目录加载。';return}
   for(const [k,v] of new FormData(form)){
    if(k.startsWith('reward_')&&v)(experiment.rewards??={})[k.slice(7)]=Number(v);
    if(k.startsWith('unit_')&&v)(experiment.minion??={})[k.slice(5)]=['unit_id','unit_action'].includes(k)?v:Number(v);
    if(['life','fire','cold','light','chaos'].includes(k)&&v)experiment[k]=Number(v)
   }
   if(!supportKey&&form.supports)experiment.supports=form.supports.read()
  }
  const body=JSON.stringify({engineVersion,disabledAuras:off,strategy,settingsRevision,targets,answers,guide,dialog,hash,available,group:Number(group.value),weaponSet:Number(weapon.value),gearKeys:planKeys,protectedSlots:[...blocked],supportKey,experiment});
  const controlsBefore=Array.from(form.elements).filter(el=>!el.disabled&&el.tagName!=='FIELDSET'&&el.tagName!=='OUTPUT');
  controlsBefore.forEach(el=>el.disabled=true);form.querySelector('output').replaceChildren();
  clear();
  message.textContent=experiment?'正在比较两套改动。每次提案后核对属性、资源和首领伤害…':'正在对照已选技能、可用点数与现有符文…';
  let ready=false;
  try{
   const response=await fetch('/api/pob/plan/'+snapshot.id,{method:'POST',headers:{'X-Journal':'1','Content-Type':'application/json'},body,signal:AbortSignal.timeout(experiment?900000:165000)});
   if(!response.ok)throw Error('联合规划接口不可用。');
   const result=await response.json();
   if(stale())throw Error('资料已变化，建议已丢弃。');
   if(experiment&&result.attempts){
    const heading=document.createElement('strong');heading.textContent='复核记录 · '+result.calls+' 次模型调用';trace.append(heading);
    for(const row of result.attempts){
     const el=document.createElement('article'),title=document.createElement('b'),why=document.createElement('p'),numbers=document.createElement('small');
     const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:1}):'未覆盖';
     title.textContent=(row.index===1?'方案 A':'方案 B')+(row.tier?' · '+row.tier:'')+(result.pick===row.index?' · 已选':row.error||row.gaps?.length?' · 未通过':'');
     why.textContent=row.reason||'';
     const b=row.boss,stats=b?[b.hitDps!=null?'首领单只命中 DPS '+fmt(b.hitDps):'首领'+pobDamageText(b,fmt),'EHP '+fmt(b.ehp),'剩余精魂 '+fmt(row.freeSpirit),'单次魔耗 '+fmt(row.manaCost)]:[];
     numbers.textContent=[row.error,...stats,...(row.gaps||[]),row.conflict?'国服与模拟精魂保留不符':null,row.checks?.length?'MCP 查证 '+row.checks.join('、'):null].filter(Boolean).join('　');
     el.append(title,why,numbers);trace.append(el)
    }
   }
   if(result.error)throw Error(result.error);
   if(result.keep){message.textContent='保留当前手动设置。'+result.reason+'　'+result.tradeoff;return}
   const edits=result.runes.map(x=>({x,c:controls.find(({s})=>s.slot===x.slot&&s.index===x.index&&s.from===x.from)}));
   if(edits.some(({x,c})=>!c||!Array.from(c.select.options).some(o=>o.value&&o.value===x.to))||result.target&&!form.chooseRoute)throw Error('路线或符文孔位无法核对，请手动试算。');
   form.chooseRoute?.(result);
   controls.forEach(({select})=>select.value='');
   edits.forEach(({x,c})=>c.select.value=x.to);
   const replacedAuto=edits.length&&auto.checked;
   if(edits.length){section.open=true;auto.checked=false}
   form.elements.upgrade.checked=result.upgrade;
   if(supportKey){
    form.supports.resetSearch();
    form.supports.allow.checked=false;
    for(const {gem,select} of form.supports.controls)select.value=result.supports.find(x=>x.index===gem.index)?.to||'';
    form.querySelector('.trialSupports').open=true
   }
   message.textContent='AI 试算方案　'+result.reason+'　需核对　'+result.tradeoff+(replacedAuto?'　已关闭自动补抗，按 AI 选定的符文试算。':'');
   ready=true
  }catch(e){message.textContent=e.name==='TimeoutError'?'接口超时，未应用建议。':e.message}
  finally{controlsBefore.forEach(el=>el.disabled=false)}
  if(ready)form.requestSubmit()
 }
}
async function importPobProfile(button){
 const form=button.form,box=form.querySelector('.pobSource'),code=form.elements.code;
 const start=hash,id=identity;
 if(button.disabled||!online||!hasSync)return;
 if(code.value&&!confirm('生成成功后将替换这里的 PoB2 导出码，继续吗？'))return;
 button.disabled=true;code.readOnly=true;form.querySelector('.gold').disabled=true;
 const status=document.createElement('p');status.textContent='正在核对 WeGame 角色与珠宝，并在本机转换…';box.prepend(status);
 try{
  const res=await fetch('/api/pob/wegame/'+id,{method:'POST',headers:{'X-Journal':'1','Content-Type':'application/json'},body:JSON.stringify({hash:start}),signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Error();
  const r=await res.json();
  if(!form.isConnected)return;
  if(r.error){status.textContent=r.error;return}
  if(!hasSync||id!==identity||start!==hash||r.hash!==hash){status.textContent='角色状态已变化，请重新同步。';return}
  resetPobImport(form);
  linkedPob=null;
  form.snapshot={id,hash:start,skills:r.groups.filter(g=>g.enabled).map(g=>g.name),life:P.life,es:P.es,mana:P.mana,str:P.str,dex:P.dex,int:P.int,spirit:P.spirit,res:[...P.res]};
  code.value=r.code;
  form.elements.upgrade.checked=false;
  if(!form.engineChosen&&form.hasNewEngine&&r.groups.some(x=>x.enabled&&x.name==='Enduring Legacy')){
   form.elements.engineVersion.value='0.28.0';
   checkEngine(form)
  }
  const {counts:c,actual:a}=r;
  const info=document.createElement('p');
  info.textContent=r.level+' 级 · '+r.converter+'　装备 '+c.gear+'/'+a.gear+'　技能组 '+c.groups+'/'+a.groups+'　宝石 '+c.gems+'/'+a.gems+'　天赋 '+c.tree+' ＋ 任务 '+(c.quest??'未知')+' / '+a.tree;
  box.append(info);
  if(form.pendingGear){
   const choice=form.pendingGear;
   form.gear=choice;
   const label=document.createElement('label'),toggle=document.createElement('input'),note=document.createElement('p');
   toggle.type='checkbox';toggle.name='gearKey';toggle.value=choice.gearKey;toggle.checked=true;
   label.append(toggle,' 试穿市集组合 · '+coinText(choice.paid));
   note.textContent=choice.items.map(x=>slots[x.slot]+'「'+(x.name||x.base)+'」').join('、')+'。只看换装收益时请保留其他改动为空。报价可能变化，购买前回市集刷新。';
   box.append(label,note);
   if(form.pendingTiers?.length){
    const line=document.createElement('label'),multi=document.createElement('input');
    multi.type='checkbox';multi.className='compareTiers';multi.checked=form.pendingTiers.length>1;
    toggle.onchange=()=>{multi.disabled=!toggle.checked};
    line.append(multi,' 同时比较保留现装与 '+form.pendingTiers.length+' 套市集方案。各套使用相同加点、技能及手动改动。');
    box.append(line)
   }
  }
  function select(key,title,options,parent=box){
   const label=document.createElement('label'),el=document.createElement('select');
   label.textContent=title;el.name=key;el.required=true;
   for(const [name,value] of options)el.add(new Option(name,String(value)));
   label.append(el);parent.append(label);return el
  }
  select('group','主技能组',[['请选择用于比较的技能',''],...r.groups.filter(g=>g.enabled&&g.name).map(g=>[g.index+' · '+g.name+'（'+g.gems+' 颗）',g.index])]).onchange=()=>clearUnit(form);
  select('weaponSet','武器组',r.swap?[['请选择实际使用的武器组',''],['第一组',1],['第二组',2]]:[['第一组',1]]);
  const note=document.createElement('p');
  note.textContent='选择主技能后可直接核对面板，留空不做改动。'+(r.groups.some(g=>g.spectre)?'指定灵体变体和动作后可单独试算其命中伤害。':'')+
   (r.groups.some(g=>g.enabled&&g.name==='Enduring Legacy')?'检测到不灭传承。选 0.28.0 可单独核对旗帜抗性和精魂。':'请核对光环和战役奖励。');
  box.append(note);
  pobRouteControls(form,box);
  pobPlanningControls(form,box,r.runeMenu);
  form.pendingNode=null;
  if(r.rewards.length){
   const detail=document.createElement('details'),heading=document.createElement('summary');
   heading.textContent='核对战役奖励 · 只填写已确认的选择';detail.append(heading);
   for(const reward of r.rewards){
    select('reward_'+reward.key,reward.label,[['未知或未完成',''],...reward.options.map((o,i)=>[o,i+1])],detail).required=false
   }
   detail.className='legacyRewards';box.append(detail)
  }
  toggleRewards(form);
  if(r.warnings.length){
   const detail=document.createElement('details'),heading=document.createElement('summary');
   heading.textContent='转换提示（'+r.warnings.length+'）';detail.append(heading);
   for(const warning of r.warnings){const p=document.createElement('p');p.textContent=warning;detail.append(p)}
   box.append(detail)
  }
 }catch{status.textContent='转换请求未完成，请检查本机服务和可选转换器。'}
 finally{button.disabled=false;code.readOnly=false;form.querySelector('.gold').disabled=false}
}
function attributeText(a,base,after){
 if(!a)return [];
 const keys=['Str','Dex','Int'],labels=['力量','敏捷','智慧'],slots={'Weapon 1':'主手','Weapon 2':'副手','Weapon 1 Swap':'第二组主手','Weapon 2 Swap':'第二组副手','Helmet':'头部','Body Armour':'胸甲','Belt':'腰带','Boots':'鞋子','Gloves':'手套','Ring 1':'左戒','Ring 2':'右戒','Amulet':'项链'};
 const text=x=>keys.map(k=>x?.[k]??'待核').join(' / ');
 const src=x=>x?.kind==='item'?slots[x.slot]||x.slot:x?.kind==='supports'?'辅助宝石合计':x?.kind==='gem'?x.name+'（引擎组 '+x.group+'）':'';
 const result=['本体穿戴与技能需求 · 力量 / 敏捷 / 智慧'];
 if(a.split){
  const c=a.companion;
  result.push('原始合并门槛 '+text(a.before.raw)+'　分开核算 '+text(a.before.owner),
   '侍从已知敏捷 '+c.known.Dex+'、智慧 '+c.known.Int+'　'+c.linked.map(x=>x.name+' Lv.'+x.level+' 需 '+x.needs.Dex+' 敏 / '+x.needs.Int+' 智').join('，'))
 }
 const show=(label,scene,x)=>{
  const current=scene.sheet;
  result.push(label+'本体　'+keys.map((k,i)=>{
   const spare=current[k]-x.owner[k],from=src(x.sources[k]);
   return labels[i]+' '+current[k]+' / '+x.owner[k]+(from?' · '+from:'')+(spare<0?'（缺 '+(-spare)+'）':'（余 '+spare+'）')
  }).join('　'));
  if(x.gems)result.push(label+'本体宝石需求 '+text(x.gems)+'，已排除装备自身的穿戴要求。');
  if(x.supports)result.push(label+'辅助宝石合计门槛 '+text(x.supports)+'，与其他门槛逐项取高。')
 };
 show('改前',base,a.before);
 if(JSON.stringify(a.before)!==JSON.stringify(a.after)||keys.some(k=>base.sheet[k]!==after.sheet[k]))show('改后',after,a.after);
 if(a.hasPair)result.push(a.scope);
 return result
}
function levelText(scene){
 const req=scene?.levelRequirements;
 return req?'角色 '+req.character+' 级　宝石需求 '+(req.gem??'待核')+'　装备需求 '+(req.item??'待核'):'等级需求待核'
}
function pobGaps(row,snapshot){
 const p=row.pools,entries=[['生命',snapshot.life,p.Life],['护盾',snapshot.es,p.EnergyShield],['魔力',snapshot.mana,p.Mana],
  ...['Str','Dex','Int','Spirit'].map((k,i)=>[['力量','敏捷','智慧','精魂'][i],snapshot[k.toLowerCase()],row.sheet?.[k]]),
  ...['Fire','Cold','Lightning','Chaos'].map((k,i)=>[['火抗','冰抗','电抗','混抗'][i],snapshot.res[i],row.sheet?.[k+'Resist']])];
 return entries.map(([k,w,e])=>k+' '+w+' / '+(Number.isFinite(e)?e+'（'+(e>w?'+':'')+(e-w)+'）':'未知')).join('　')
}
function tierReadback(row,fmt){
 const lines=[];
 if(row.totalResist)lines.push('总抗 · 火 / 冰 / 电 / 混　'+['Fire','Cold','Lightning','Chaos'].map(k=>fmt(row.totalResist[k+'Resist'])).join(' / ')+' %');
 if(row.banner)lines.push('战旗条件对照 · 火 / 冰 / 电生效抗性　'+row.banner.off.effective.join(' / ')+' → '+row.banner.on.effective.join(' / ')+' %。仅比较抗性，勿叠加。');
 if(row.spiritScenario)lines.push('按模拟开关剩余精魂 '+fmt(row.spiritScenario.remaining)+'，未核实游戏内开关。');
 if(Number.isFinite(row.manaCost)&&Number.isFinite(row.payable))lines.push('单次魔耗 '+fmt(row.manaCost)+'　可支付池 '+fmt(row.payable));
 if('payable' in row.boss)lines.push('首领单次魔耗 '+fmt(row.boss.manaCost)+'　可支付池 '+fmt(row.boss.payable));
 for(const [key,name] of [['boss','首领'],['map','普通怪']]){
  const hit=row[key].maximumHit;
  if(hit)lines.push(name+'单次最大承伤　'+Object.entries({Physical:'物理',Fire:'火',Cold:'冰',Lightning:'电',Chaos:'混沌'})
   .map(([k,label])=>label+' '+fmt(hit[k])).join('　'))
 }
 const after=field=>({after:{map:row.map[field],boss:row.boss[field]}});
 return [...lines,...playerHitText(after('playerHitStats'),fmt),...playerDamageText(after('playerHitDamage'),fmt),...enemyDefenseText(after('enemyDefense'),fmt)]
}
function renderPobTiers(form,tiers,fmt,pct){
 const box=document.createElement('section'),heading=document.createElement('strong'),note=document.createElement('p'),cards=document.createElement('div');
 box.className='pobTiers';
 heading.textContent='各档对照 · 相同加点和技能';
 note.textContent='保留现装也应用下方选择的改动。各档百分比只比较换装的额外收益。价格仅计本次市集装备，不含其他投入。';
 box.append(heading,note,cards);
 for(const row of tiers.rows){
  const card=document.createElement('article');
  cards.append(card);
  const add=(text,tag='p')=>{const el=document.createElement(tag);el.textContent=text;card.append(el)};
  const option=form.pendingTiers[row.index-1];
  add((row.index?row.index+' · ':'')+row.tier+(row.index===tiers.selected?'　下方详解':''),'strong');
  add(row.index?coinText(row.paid):'无需购买装备','b');
  if(option)add(option.items.map(x=>slots[x.slot]+' · '+(x.name||x.base)).join(' / '),'small');
  if(row.error){card.className='tierGap';add('未计算　'+row.error);continue}
  add(levelText(row),'small');
  if(row.gaps.length){card.className='tierGap';add('仅理论值　'+row.gaps.join('，'))}
  else if(row.intermediate.length)add('中途有缺口，请先核对顺序。');
  for(const [key,name] of [['boss','首领'],['map','普通怪']]){
   const x=row[key],change=row.index?x.fromRetained:{};
   const damage='hitDps' in x?'单只命中 DPS '+fmt(x.hitDps)+pct(change.unitPct):pobDamageText(x,fmt,change,pct);
   add(name+'　'+damage+'\nEHP '+fmt(x.ehp)+pct(change.ehpPct))
  }
  add('生命 '+fmt(row.life)+'　护盾 '+fmt(row.es)+'　剩余精魂 '+fmt(row.freeSpirit),'small');
  add('生效抗性 · 火 / 冰 / 电 / 混　'+['Fire','Cold','Lightning','Chaos'].map(k=>fmt(row.sheet[k+'Resist'])).join(' / ')+' %','small');
  const lines=tierReadback(row,fmt);
  if(lines.length){
   const detail=document.createElement('details'),label=document.createElement('summary');
   label.textContent='查看本档承伤和技能明细';detail.append(label);
   for(const line of lines){const el=document.createElement('small');el.textContent=line;detail.append(el)}
   card.append(detail)
  }
 }
 const tip=document.createElement('p');
 tip.textContent='详情对应当前所选方案。若转换失败，顺延至可计算的一套。回到市集可切换方案、查看官方搜索并刷新库存。';
 box.append(tip);
 return box
}
function renderRuneTrial(r,fmt){
 const t=r.runeTrial,box=document.createElement('section');
 box.className='sqProof';
 const line=(text,tag='p')=>{
  const n=document.createElement(tag);n.textContent=text;box.append(n)
 };
 const trio=v=>v?.length===3?v.map(fmt).join(' / ')+'%':'未核实';
 const detail=labels=>labels.map(x=>(slots[x.slot]||x.slot)+' 第 '+x.index+' 孔　'+x.from+' → '+x.to+'（'+x.toEffect+'）').join('，');
 line('防具符文复验 · 火 / 冰 / 电','h3');
 if(t.source)line('原装分享 '+trio(t.source.shared)+'　引擎'+(t.banner?'开旗':'')+'生效 '+trio(t.source.effective)+'　上限 '+trio(t.source.caps));
 if(t.warning)line(t.warning,'strong');
 if(r.tiers)line('以下详解对应「'+r.tiers.rows.find(x=>x.index===r.tiers.selected)?.tier+'」。其他档位的复验结果见下方。');
 if(t.off)line('未开旗总抗 '+trio(t.off.total)+'　上限 '+trio(t.off.caps));
 if(t.before)line((t.banner?'开旗情景':'当前方案')+'总抗 '+trio(t.before.total)+'　上限 '+trio(t.before.caps)+'　缺口 '+trio(t.before.gaps));
 if(t.reason)line(t.reason);
 if(t.blocked?.length)line(t.blocked.map(x=>(slots[x.slot]||x.slot)+' 第 '+x.index+' 孔 · '+x.reason).join('，'));
 for(const plan of t.plans){
  line('试算 '+plan.changes+' 孔　剩余缺口 '+trio(plan.after.gaps),'b');
  line(detail(plan.labels));
  if(plan.warning)line(plan.warning)
 }
 const p=t.proof;
 if(p?.ok){
  line('引擎复验 '+p.used+' 孔　生效 '+trio(p.actual.effective)+'　总抗 '+trio(p.actual.total),'strong');
  if(p.off)line('改后未开旗生效 '+trio(p.off.effective));
  const cap=v=>['Fire','Cold','Lightning'].map(k=>fmt(v?.[k])).join(' / ');
  line('标准首领单次最大承伤 '+cap(r.after.boss.maximumHit)+' → '+cap(p.boss.maximumHit)+'。'+(t.banner?'承伤按未放置旗帜的引擎状态。':''));
  if(p.boss.dps!=null&&r.after.boss.dps!=null)line('本体首领场景 DPS '+fmt(r.after.boss.dps)+' → '+fmt(p.boss.dps))
 }else if(p)line('复验未通过，勿按预估值购买。'+p.reason,'strong');
 if(p?.gaps?.length||t.gaps?.length)line('仍须复核　'+[...new Set([...(t.gaps||[]),...(p?.gaps||[])])].join('，'));
 if(r.tiers)for(const row of r.tiers.rows){
  if(row.index===r.tiers.selected)continue;
  const v=row.runeTrial;
  line(row.tier+'　'+(v?.verified?detail(v.edits)+'，复验后缺口 '+trio(v.verified.gaps):v?.reason||row.error||'缺少证据'));
  if(v?.resourceGaps?.length)line(v.resourceGaps.join('，'))
 }
 line(t.note+' 以下主报告仍保留未自动换符文的结果。','small');
 return box
}
async function runPobTrial(event){
 event.preventDefault();
 const form=event.target,out=form.querySelector('output'),button=form.querySelector('.gold'),load=form.querySelector('button[type=button]');
 if(button.disabled)return;
 const snapshot=form.snapshot;
 checkSupportSelection(form);
 const loader=form.querySelector('#loadSupports');
 if(loader.disabled){out.textContent='请等待辅助目录加载。';return}
 const stale=()=>snapshot&&(!hasSync||hash!==snapshot.hash||identity!==snapshot.id||
  form.elements.gearKey?.checked&&(form.gear!==liveState.verified||liveState.key!==liveKey()));
 if(stale()){out.textContent='导入后角色或同步状态已改变，请重新生成构筑。';return}
 if(form.querySelector('.unitSwitch').checked&&!form.elements.unit_id){out.textContent='请等灵体目录加载完成。';return}
 const read=()=>{
  const data={disabledAuras:disabledAuras(form)};
  if(snapshot){data.source={hash:snapshot.hash,id:snapshot.id};data.checkRewards=true}
  for(const [k,v] of new FormData(form)){
   if(k.startsWith('reward_')){if(v)(data.rewards??={})[k.slice(7)]=Number(v)}
   else if(k.startsWith('unit_')){if(v)(data.minion??={})[k.slice(5)]=['unit_id','unit_action'].includes(k)?v:Number(v)}
   else data[k]=k==='code'||k==='gearKey'||k==='engineVersion'?v:k==='upgrade'?true:Number(v)
  }
  if(snapshot&&form.readRoute)data.passives=form.readRoute();
  if(snapshot&&form.readRunes)data.runes=form.readRunes();
  if(snapshot&&form.autoRunes)data.autoRunes=form.autoRunes();
  if(form.supports)data.supports=form.supports.read();
  if(data.gearKey&&form.querySelector('.compareTiers')?.checked){
   delete data.gearKey;
   data.gearKeys=form.pendingTiers.map(x=>x.gearKey)
  }
  return JSON.stringify(data)
 };
 const body=read();
 button.disabled=true;load.disabled=true;loader.disabled=true;
 const planner=form.querySelector('#planPob');if(planner)planner.disabled=true;
 const multi=!!JSON.parse(body).gearKeys,auto=!!JSON.parse(body).autoRunes;
 out.textContent=multi?'正在逐套模拟保留现装和市集组合，核对普通怪与首领的收益…':form.elements.gearKey?.checked?'正在转换候选装备并核验整套换装…':'PoB2 正在比较普通怪与标准首领两个场景…';
 try{
  if(auto)out.textContent='正在逐套核对防具孔位、战旗和抗性上限。可改善的组合会用同一引擎再次计算…';
  const res=await fetch('/api/pob/compare',{method:'POST',headers:{'Content-Type':'application/json','X-Journal':'1'},body,signal:AbortSignal.timeout((multi?260000:72000)*(auto?2:1))});
  if(!res.ok)throw Error();
  const r=await res.json();
  if(!form.isConnected||body!==read())return;
  if(stale()){out.textContent='角色已变化，结果已丢弃。';return}
  if(r.error){out.textContent=r.error;return}
  const base=r.before.map,fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:2}):'未覆盖';
  const pct=n=>Number.isFinite(n)?'（'+(n>0?'+':'')+fmt(n)+'%）':'';
  const rows=[(r.example?'内置测试样本 · ':'')+r.level+' 级 '+r.className+' · '+base.skill+' · 武器组 '+base.weaponSet+' · 天赋 '+(base.tree||'未知'),
   r.upgrade?'主动宝石 '+r.upgrade.from+' → '+r.upgrade.to+' 级':'宝石等级不变'];
  rows.push('等级核验　'+levelText(base));
  if(r.audit28){
   const a=r.audit28;
   rows.push('引擎回读　输入组 '+a.inputGroup+' → 引擎组 '+a.engineGroup+'　'+(a.quests?.summary||'按导出码原有任务节点计算。'));
   if(a.tree)rows.push('保留原节点 '+a.tree.retained+'　选项 '+a.tree.variants+'　珠宝孔 '+a.tree.sockets+(a.tree.oilLines?'　涂油文本 '+a.tree.oilLines+' 条':''));
   if(a.tree?.granted?.length)rows.push('引擎确认已分配的涂油　'+a.tree.granted.map(x=>(passiveCore.lookup(x.id,P.role)?.name||x.name)+' #'+x.id).join('、'));
   if(a.tree?.unconfirmed)rows.push('还有 '+a.tree.unconfirmed+' 条涂油未确认生效，暂不据此判断收益。');
   rows.push(...attributeText(a.attributes,base,r.after.map));
   rows.push(...enemyDefenseText(a.enemies,fmt));
   rows.push(...playerHitText(a.hits,fmt));
   rows.push(...playerDamageText(a.damage,fmt));
   if(a.banner){
    rows.push('战旗条件对照 · 火 / 冰 / 电。常驻效果用放置条件单独模拟，只看抗性。');
    const show=x=>x.effective.join(' / ')+'　总抗 '+x.total.join(' / ');
    const add=(name,x)=>rows.push(name+'未触发条件　'+show(x.off),name+'旗帜条件生效　'+show(x.on));
    add('改前',a.banner.before);
    if(a.bannerDifference)rows.push(a.bannerDifference.note);
    if(JSON.stringify(a.banner.before)!==JSON.stringify(a.banner.after))add('改后',a.banner.after);
    rows.push('下方主结果未开启放置条件。请勿将总抗或加成再次叠加到角色面板。')
   }
   if(a.scenario){
    rows.push('精魂模拟 · 已核对胸甲与旗帜连接。技能开关未经实测。');
    const show=(s,i)=>(i?'改后':'改前')+'　总量 '+s.total+'　保留 '+s.reserved+'　'+(s.remaining<0?'超出 '+(-s.remaining):'剩余 '+s.remaining);
    rows.push(...a.scenario.map(show));
    for(const [i,s] of a.scenario.entries()){
     if(s.costs?.length&&(!i||JSON.stringify(s.costs)!==JSON.stringify(a.scenario[0].costs)))
      rows.push((i?'改后':'改前')+'明细　'+s.costs.map(x=>(x.label||x.name)+(x.grantedByItem?'（装备授予）':'')+' '+x.amount).join(' ＋ '))
    }
   }
  }
  if(levelText(base)!==levelText(r.after.map))rows.push('改动后　'+levelText(r.after.map));
  if(r.baseline?.length)rows.push('两套均计入的战役奖励　'+r.baseline.join('、'));
  if(r.equipped)rows.push('已试穿 '+r.equipped+' 件　'+coinText(r.changes.paid)+'（联查时）',
    r.changes.equipment.map(x=>slots[x.slot]+'「'+x.base+'」'+x.count+' 条词缀').join('　'));
  if(r.passives){
   const a=r.passives,attrs={Strength:'力量',Dexterity:'敏捷',Intelligence:'智慧'};
   rows.push('新增普通天赋 '+a.nodes.length+' 点，余 '+a.left+' 点',
    a.nodes.map(n=>(passiveCore.lookup(n.id,P.role)?.name||n.name)+' #'+n.id+(n.attribute?'（'+attrs[n.attribute]+'）':'')).join(' → '))
  }
  if(r.changes.runes){
   const name=id=>form.runeLabels?.get(id)||id;
   rows.push('符文试算 · 材料另计',...r.changes.runes.map(x=>slots[x.slot]+' 第 '+x.index+' 孔　'+name(x.from)+' → '+name(x.to)));
   const pos=r.steps.findIndex(s=>s.kind==='runes'),prev=r.steps[pos-1]?.sheet||base.sheet,next=r.steps[pos].sheet;
   const values=Object.entries({Str:'力量',Dex:'敏捷',Int:'智慧',FireResist:'火抗',ColdResist:'冰抗',LightningResist:'电抗',ChaosResist:'混抗'})
    .filter(([k])=>Number.isFinite(prev[k])&&Number.isFinite(next[k])&&prev[k]!==next[k])
    .map(([k,t])=>t+' '+fmt(prev[k])+' → '+fmt(next[k])+(k.endsWith('Resist')?'%':''));
   if(values.length)rows.push('只看符文这一步　'+values.join('　'))
  }
  if(r.changes.supports){
   const name=id=>form.supports?.label(id)||id;
   const pos=r.steps.findIndex(s=>s.kind==='supports'),prev=r.steps[pos-1]||base,next=r.steps[pos];
   rows.push('辅助替换 · 组内序号包含主动宝石',...r.changes.supports.map(x=>'第 '+x.index+' 颗　'+name(x.from)+' → '+name(x.to)),
    '只看辅助这一步　剩余精魂 '+fmt(prev.freeSpirit)+' → '+fmt(next.freeSpirit));
   if(!base.unit)rows.push('单次魔耗 '+fmt(prev.manaCost)+' → '+fmt(next.manaCost)+'　每秒魔耗 '+fmt(prev.manaRate)+' → '+fmt(next.manaRate))
  }
  if(r.audit28||r.equipped||r.passives||r.changes.runes||r.changes.supports||r.gaps?.length){
   const next=r.after.map;
   rows.push('以下均为引擎模拟值。基准与国服不同的项目会标出原面板。',
    ...['Str','Dex','Int','FireResist','ColdResist','LightningResist','ChaosResist'].map((k,i)=>
     ['力量','敏捷','智慧','火抗','冰抗','电抗','混抗'][i]+'　'+fmt(base.sheet[k])+(i>=3?'%':'')+' → '+fmt(next.sheet[k])+(i<3?'　引擎需求 '+fmt(next.requirements?.[k]):'%')+
     (r.panelDifferences[k]?'（国服原面板 '+fmt(base.sheet[k]-r.panelDifferences[k])+(i>=3?'%':'')+'）':'')),
    '剩余精魂　'+fmt(base.freeSpirit)+' → '+fmt(next.freeSpirit));
   const res=['FireResist','ColdResist','LightningResist','ChaosResist'];
   if([base,next].some(x=>res.some(k=>Number.isFinite(x.pools[k])))){
    const totals=x=>res.map(k=>fmt(x.pools[k])).join(' / ');
    rows.push('总抗 · 火 / 冰 / 电 / 混　'+totals(base)+' → '+totals(next)+' %（上方为生效抗性）')
   }
   if([base,next].every(x=>!x.unsupported&&Number.isFinite(x.manaCost)&&Number.isFinite(x.payable)))
    rows.push('单次魔耗 / 可支付池　'+fmt(base.manaCost)+' / '+fmt(base.payable)+' → '+fmt(next.manaCost)+' / '+fmt(next.payable)+'。不含持续回复。');
   if(r.beforeGaps?.length)rows.push('引擎基准已有缺口　'+r.beforeGaps.join('，')+'。请先核对战役奖励和装备转换。');
   if(r.gaps?.length)rows.push('改后缺口或待核项　'+r.gaps.join('，')+'。以下结果仅为理论试算，核对后再考虑购买。')
  }
  if(r.calibration){
   const {tested,matched,hints}=r.calibration;
   rows.push('第四章奖励核对　'+tested+' 种假设中，'+matched+' 种与可见面板相符（生命容差 1）。建议核对 '+hints.join('、')+'。这只是推测，未自动勾选。')
  }
  if(snapshot){
   if(base.skillId==='SummonSpectrePlayer')rows[0]=rows[0].replace(base.skill,()=>form.elements.group.selectedOptions[0].text);
   rows.push('基准核对　WeGame / PoB2（引擎差值）',pobGaps(base,snapshot),'这里比较生效抗性。差异未核对前，请只参考相对变化。')
  }
  if(base.unit){
   const u=base.unit,v=r.after.map.unit,s=r.reservation,m=r.changes.minion;
   rows.push('灵体假设　'+u.name+' · '+u.actionName+'　'+u.id,
    '有效宝石等级 '+fmt(u.gemLevel)+' → '+fmt(v.gemLevel)+'　灵体等级 '+fmt(u.level)+' → '+fmt(v.level),
    'PoB2 模拟 '+u.count+' → '+v.count+' 只'+(m.count===undefined?'（数量未知，仅模拟一只）':'')+'　此组保留 '+fmt(u.spiritCost)+' → '+fmt(v.spiritCost)+'　剩余精魂 '+fmt(u.free)+' → '+fmt(v.free));
   if(snapshot)rows.push('WeGame 保留字段 '+fmt(s.wegame)+' / PoB2 单只模拟 '+fmt(s.engine)+(s.conflict?'。无法核对保留口径，不建议据此增召。':'。数值一致仍需在游戏内确认。'));
   if(m.uptime!==undefined)rows.push('该动作有效输出时间假设 '+fmt(m.uptime)+'%')
  }
  if(r.steps?.length>1){
   const labels={equipment:'整套换装',passives:'新增天赋',runes:'调整符文',upgrade:'主技能升级',supports:'替换辅助',mods:'手动净变化',quantity:'调整灵体数量'};
   rows.push('','逐步试算 · 相对上一步的变化，出现缺口时请勿照此顺序操作');
   for(const [i,step] of r.steps.entries()){
    rows.push((i+1)+'　'+labels[step.kind]+(step.gaps.length?'（'+step.gaps.join('，')+'）':''));
    for(const [key,title] of [['map','普通怪'],['boss','首领']]){
     const s=step[key],value=base.unit?'单只命中 DPS '+fmt(s.hitDps)+pct(s.unitPct)+(s.total!=null?'　整组估算 '+fmt(s.total)+pct(s.sustainedPct):''):pobDamageText(s,fmt,s,pct);
     rows.push(title+'　'+value+'　EHP '+fmt(s.ehp)+pct(s.ehpPct))
    }
   }
   rows.push('','整套变化 · 相对原构筑')
  }
  for(const [scene,label] of [['map','普通怪'],['boss','标准首领']]){
   const a=r.before[scene],b=r.after[scene],d=r.delta[scene];
   if(a.unit){
    const estimate=u=>u.reason||fmt(u.scenario?.total);
    rows.push(label+'　单只命中 DPS　'+fmt(a.unit.hitDps)+' → '+fmt(b.unit.hitDps)+pct(d.unitPct),
     '整组动作估算　'+estimate(a.unit)+(a.unit.reason&&a.unit.reason===b.unit.reason?'':' → '+estimate(b.unit)+pct(d.sustainedPct)))
   }else rows.push(label+'　'+pobDamagePair(a,b,d,fmt,pct));
   rows.push('有效生命 EHP　'+fmt(a.pools.TotalEHP)+' → '+fmt(b.pools.TotalEHP)+pct(d.ehpPct),
    '可承受单次伤害　'+Object.entries({Physical:'物理',Fire:'火',Cold:'冰',Lightning:'电',Chaos:'混沌'}).map(([k,n])=>n+' '+fmt(a.maximumHit?.[k])+' → '+fmt(b.maximumHit?.[k])).join('　'))
  }
  rows.push('生命 '+fmt(base.pools.Life)+' → '+fmt(r.after.map.pools.Life)+'　能量护盾 '+fmt(base.pools.EnergyShield)+' → '+fmt(r.after.map.pools.EnergyShield));
  if(r.hasCustomMods)rows.push('原构筑含自定义修正，已保留。');
  if(base.squireGroup)rows.push('侍从独立武器未进入此处的伤害计算。请到侍从节杖对照及战斗回放查看。');
  else if(base.unsupported&&!base.unit)rows.push('未指定灵体动作的召唤、触发等特殊输出只比较防御。');
  rows.push(r.limits,r.engine);out.textContent=rows.join('\n')
  if(r.tiers)out.prepend(renderPobTiers(form,r.tiers,fmt,pct));
  if(r.runeTrial)out.prepend(renderRuneTrial(r,fmt));
  if(snapshot&&r.evidenceKey){
   linkedPob=null;
   const action=document.createElement('button');
   action.type='button';action.className='more';action.textContent='附到 AI 顾问 · 手动提交时发送试算摘要';
   action.onclick=()=>{
    if(stale()||body!==read()){out.textContent='输入已变化，请重新计算。';return}
    linkedPob={id:identity,hash,key:r.evidenceKey,quoted:!!(r.equipped||r.tiers)};
    location.hash='coach'
   };
   out.append(document.createElement('br'),action)
  }
 }catch{if(body===read())out.textContent='引擎未响应，请检查安装并重启手记。'}
 finally{button.disabled=false;load.disabled=!online||!hasSync;loader.disabled=false;if(planner)planner.disabled=false}
}

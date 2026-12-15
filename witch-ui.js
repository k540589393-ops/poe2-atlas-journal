'use strict';
function witchPanel(){
 if(!online||!['Witch','Lich','Infernalist','Blood Mage','Abyssal Lich','女巫','驱炎使','巫妖','血法师','深渊巫妖'].includes(P.role))return '';
 return `<section class="panel content witchLab">
 <div class="head"><h2>女巫研究室</h2><button class="more" type="button" onclick="openAISettings()">模型设置</button></div>
 <p>从一套装备出发，研究 CoA、CoC、双触发或召唤生物死亡触发。也能保留主技能，做双辅助对照。第二轮会根据第一轮的实算结果修正方向。</p>
 <div class="witchActions"><button type="button" class="more" id="witchImport">读取当前 BD</button><button type="button" class="more" id="witchHistory">研究记录</button></div>
 <div id="witchOptions" hidden></div><p id="witchStatus" role="status"></p><div id="witchReports"></div></section>`
}
function initWitch(){
 const root=document.querySelector('.witchLab');if(!root)return;
 const id=identity,start=hash,url='/api/pob/witch/'+id,history=root.querySelector('#witchReports');
 const status=root.querySelector('#witchStatus'),opts=root.querySelector('#witchOptions');
 const el=(tag,label,cls)=>{const node=document.createElement(tag);if(label!=null)node.textContent=label;if(cls)node.className=cls;return node};
 const num=n=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:1}):'未覆盖';
 const pct=n=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(2)+'%':'未覆盖';
 const button=(label,action)=>{const b=el('button',label,'more');b.type='button';b.onclick=action;return b};
 let loading=false;
 async function request(endpoint,body){
  const res=await fetch(endpoint,{headers:{'X-Journal':'1','Content-Type':'application/json'},method:body?'POST':'GET',body:body&&JSON.stringify(body),signal:AbortSignal.timeout(950000)});
  if(!res.ok)throw Error('研究接口不可用，请检查本机版本。');
  const result=await res.json();
  if(result.error)throw Error(result.error);
  if(id!==identity||start!==hash||!root.isConnected)throw Error('角色已变化，请重新打开记录。');
  return result
 }
 async function run(label,task){
  if(loading)return;
  loading=true;status.textContent=label;root.setAttribute('aria-busy','true');
  const controls=[...root.querySelectorAll('button,input,select')].filter(x=>!x.disabled);
  controls.forEach(x=>x.disabled=true);
  try{await task()}catch(e){status.textContent=e.name==='TimeoutError'?'请求超时，请检查模型或引擎。':e.message}
  finally{loading=false;root.removeAttribute('aria-busy');controls.forEach(x=>x.disabled=false)}
 }
 function timing(r){
  const detail=el('details'),form=el('form','', 'witchControls');
  detail.append(el('summary','记录实战耗时 · 原装与候选各三次'));
  const select=el('select');
  for(const row of r.rows.filter(x=>x.both||x.route))select.add(new Option('方案 '+row.id,row.id));
  if(!select.options.length)return detail;
  const input=(label,placeholder)=>{
   const field=el('label',label),v=el('input');v.placeholder=placeholder;v.required=true;v.maxLength=70;field.append(v);form.append(field);return v
  };
  form.append(select);
  const boss=input('首领与地图条件','同难度、词缀、站位与灵体数量'),a=input('原装耗时（秒）','32 31 35'),b=input('候选耗时（秒）','29 27 30');
  const numbers=x=>x.value.trim().split(/[,，、\s]+/).map(Number);
  form.append(el('button','保存实测','more'));
  form.onsubmit=e=>{
   e.preventDefault();run('正在保存…',async()=>render(await request(url,{op:'timing',id:r.id,rowId:Number(select.value),boss:boss.value,baseline:numbers(a),trial:numbers(b)})))
  };
  detail.append(el('p','建议交替测试。仅比较三次耗时的中位数，计时不等同于 DPS。'),form);
  return detail
 }
 function sample(report,row){
  const d=el('details'),f=el('form',null,'witchControls');
  d.append(el('summary','记录触发次数'),el('small','同一首领、相同站位，按录像计数。没有触发填 0；不能确认时请暂不提交。'));
  const field=(label,value,min=0)=>{
   const l=el('label',label),v=el('input');v.type='number';v.required=true;v.min=min;v.max=5000;v.value=value;l.append(v);f.append(l);return v
  };
  const seconds=field('时长（秒）','20',1),casts=field('手动起手次数','',1);
  seconds.max=600;
  const counts=row.route.sockets.map(x=>field(x.name+' '+x.target+' 次数',''));
  f.append(el('button','保存触发样本','more'));d.append(f);
  f.onsubmit=e=>{
   e.preventDefault();run('正在记录…',async()=>render(await request(url,{op:'sample',id:report.id,rowId:row.id,duration:seconds.valueAsNumber,casts:casts.valueAsNumber,triggers:counts.map(x=>x.valueAsNumber)})))
  };
  return d
 }
 function item(row,report){
  const article=el('article'),label=row.issues.length?'未通过':'可复测';
  article.append(el('strong','方案 '+row.id+' · '+label),el('p',row.reason));
  for(const m of row.swaps||[])article.append(el('div',m.index+'　'+m.from+' → '+m.to,'witchGem'));
  if(row.route){
   const t=row.route;
   article.append(el('div',t.driver+' → '+t.mode,'witchGem'));
   if(t.mode==='CoMD')article.append(el('small','另加入 1 只常驻魔侍神射手，死亡频率未知。'));
   for(const x of t.sockets){
    article.append(el('p',x.meta+' → '+x.target),el('small','基础能量门槛 '+x.energy+' · 单次魔耗 '+num(x.mana)+(x.cooldown?' · 基础冷却 '+x.cooldown+' 秒':'')))
   }
   article.append(el('p','剩余精魂 '+t.free+' / '+t.spirit+'　起手 '+num(t.entry)+' 魔力 · 各一次共 '+num(t.cost)+' / '+num(t.mana)),el('p','转型准备　'+row.adapt),el('p','先测　'+row.firstTest))
  }
  if(row.route){
   for(const s of (report.samples||[]).filter(x=>x.rowId===row.id)){
    article.append(el('p',s.duration+' 秒 · 起手 '+s.casts+' 次 · '+row.route.sockets.map((x,i)=>x.name+' '+s.triggers[i]+' 次').join(' / ')+' · 估算消耗 '+num(s.rate)+' 魔力/秒，未扣回复。'+(s.idle.length?s.idle.join('、')+' 未触发。':'')))
   }
   article.append(sample(report,row))
  }
  if(row.both){
   const b=row.both,table=el('table');
   const line=(...values)=>{const tr=el('tr');for(const v of values)tr.append(el('td',v));table.append(tr)};
   line('改动','普通怪','首领');
   line('原装',num(b.map.before),num(b.boss.before));
   for(const [title,m] of [['仅第 1 处',row.a],['仅第 2 处',row.b],['同时替换',b]])line(title,pct(m.map.pct),pct(m.boss.pct));
   line('双换后',num(b.map.after),num(b.boss.after));
   article.append(table);
   if(Number.isFinite(b.boss.extra))article.append(el('small','首领双换相比两项独立相乘　'+pct(b.boss.extra)+'。接近 0 时未发现额外联动。'));
   if(b.cost)article.append(el('p','单只模拟保留　'+b.cost.join(' → ')));
   if(b.reservation?.conflict)article.append(el('p','保留不一致　WeGame '+(b.reservation.wegame??'未知')+' / 引擎 '+(b.reservation.engine??'未知')+'。不推算整队。','witchWarn'));
   if(!b.cost)article.append(el('p','单次魔耗　'+b.mana.map(num).join(' → ')));
   for(const x of row.secondary)article.append(el('div',x.action+'　首领 '+pct(x.boss?.pct),'witchOther'))
  }
  if(row.risk)article.append(el('p','可能的代价　'+row.risk));
  if(row.issues.length)article.append(el('p',row.issues.join(' · '),'witchWarn'));
  for(const ref of row.evidence||[]){
   if(!ref.url.startsWith('https://poe2db.tw/cn/'))continue;
   const link=el('a',ref.name+' ↗ ');link.href=ref.url;link.target='_blank';link.rel='noopener noreferrer';article.append(link)
  }
  return article
 }
 function render({reports}){
  status.textContent=reports.length?'最近 '+reports.length+' 份记录 · 仅保存在本机，最多保留 12 份。':'暂无研究记录。';
  history.replaceChildren();
  for(const [index,r] of reports.entries()){
   const detail=el('details');detail.open=index===0;
   detail.append(el('summary',new Date(r.time).toLocaleString('zh-CN')+'　'+r.skill+' · '+(r.current?'当前快照':'历史快照')));
   detail.append(el('small',r.engine+' · '+r.provider+' · '+r.calls+' 次模型调用 · 武器组 '+r.weaponSet),el('p',r.goal));
   detail.append(el('b',r.kind==='trigger'?'资源试算 · 触发频率与总伤待实测':r.unit?'单只灵体 · '+r.unit.action+' 命中 DPS':'主技能 · '+r.focus+' 理论 DPS'));
   const cards=el('div',null,'witchCards');for(const row of r.rows)cards.append(item(row,r));detail.append(cards);
   detail.append(el('p',(r.pick?'优先实测方案 '+r.pick:'保留现装')+'　'+r.reason));
   if(r.falsify)detail.append(el('p','如何证伪　'+r.falsify));
   if(r.search)detail.append(el('p','查重关键词　'+r.search));
   detail.append(el('small',r.caution));
   for(const t of r.runs||[])detail.append(el('p',t.boss+' · 方案 '+t.rowId+'　中位耗时节省 '+pct(t.saved)+'　'+t.baseline.join('/')+' → '+t.trial.join('/')+' 秒'));
   detail.append(timing(r),button('导出这份记录',()=>{
    const {id,current,...data}=r;
    const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='witch-'+r.time+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
   }));
   history.append(detail)
  }
 }
 const refresh=()=>run('读取记录…',async()=>render(await request(url)));
 root.querySelector('#witchHistory').onclick=refresh;
 root.querySelector('#witchImport').onclick=()=>run('核对 WeGame 与本机计算组件…',async()=>{
  if(!hasSync)throw Error('请先同步角色。');
  opts.hidden=true;opts.replaceChildren();
  const data=await request('/api/pob/wegame/'+id,{hash:start});
  const choices=data.groups.filter(g=>g.enabled&&g.gems>=3);

  const fields=el('div',null,'witchControls');
  const add=(label,tag='select')=>{const l=el('label',label),v=el(tag);l.append(v);fields.append(l);return v};
  const mode=add('研究方向'),weapon=add('实际武器组'),group=add('主技能');
  if(data.level>=72)mode.add(new Option('跨 BD · 法术触发','trigger'));
  if(choices.length)mode.add(new Option('现有 BD · 双辅助对照','supports'));
  if(!mode.options.length)throw Error('触发研究需 72 级。辅助对照至少需要两颗可换辅助。');
  for(const g of choices)group.add(new Option(g.name+' · 第 '+g.index+' 组',g.index));
  const primary=choices.find(g=>g.spectre&&g.name.includes('混沌狂热者'));if(primary)group.value=primary.index;
  weapon.add(new Option('第一组','1'));if(data.swap)weapon.add(new Option('第二组','2'));
  const units=choices.some(g=>g.spectre)?(await request('/api/pob/units')).units:[];
  const unit=add('灵体变体假设'),action=add('动作假设');
  function actions(){
   action.replaceChildren();
   for(const a of units.find(u=>u.id===unit.value)?.actions||[])action.add(new Option(a.name+' · '+a.id,a.id));
   if([...action.options].some(o=>o.value==='VaalZealotLightningSpark'))action.value='VaalZealotLightningSpark'
  }
  function select(){
   const g=choices.find(g=>g.index===+group.value);
   group.parentElement.hidden=mode.value==='trigger';
   unit.parentElement.hidden=action.parentElement.hidden=group.parentElement.hidden||!g?.spectre;
   unit.replaceChildren(new Option('请选择变体',''));
   if(g?.spectre)for(const u of units)unit.add(new Option(u.name+' · '+u.id.split('/').pop(),u.id));
   const match=units.find(u=>u.name==='Chaos Zealot'&&u.actions.some(a=>a.id==='VaalZealotLightningSpark'));
   if(g?.spectre&&g.name.includes('混沌狂热者')&&match)unit.value=match.id;
   actions()
  }
  unit.onchange=actions;group.onchange=select;select();
  const goal=add('要验证的想法','input');goal.maxLength=150;goal.value='提高首领输出，避免损失清图能力和精魂';
  const intro=el('p');
  mode.onchange=()=>{
   select();
   intro.textContent=mode.value==='trigger'?'独立模拟会移除原非装备技能。统一用 17 级、零品质、无辅助的起手与触发技能，保留你当前天赋和装备。':'灵体变体为模拟假设，请核对。仅替换两颗辅助，其余保持原样。';
  };
  mode.onchange();
  const study=button('开始 AI 研究',()=>run('正在提出假设、分别试算并复核。可能需要几分钟…',async()=>{
   const args={op:'study',hash:start,code:data.code,settingsRevision:aiSettingsRevision(),group:+group.value,weaponSet:+weapon.value,goal:goal.value};
   if(mode.value==='trigger'){args.kind='trigger';delete args.group}
   if(!unit.parentElement.hidden){
    if(!unit.value||!action.value)throw Error('请选择灵体变体和动作。');
    args.minion={id:unit.value,action:action.value}
   }
   render(await request(url,args))
  }));
  opts.append(fields,intro,el('p','使用当前模型，最多 3 次调用。会发送目标、职业面板、技能、装备词缀、试算摘要和同档历史对照数据。不传分享码、导出码或角色名，不更改游戏。'),study);opts.hidden=false;
  status.textContent='已载入 '+data.level+' 级构筑。'
 });
 refresh()
}

'use strict';
function onAISettingsChanged(){
 clearTimeout(coachTimer);
 coachError='';coachTried='';
 if($('#introSettings')){
  $('#introSettings').innerHTML=aiSettingsPanel()+'<p role="status">已保存本机 AI 接口设置。</p>';
  return
 }
 saved.autoCoach=false;saved.lastAIHash=hash;
 if(coachDraft)coachDraft.auto=false;
 save();draft=null;render(true);
 notifySync('AI 接口设置已保存。先手动生成一次方案，可按需重新开启自动分析。')
}
const dbRoot='https://poe2db.tw/cn/';
const dbAttr={int:'智慧',str:'力量',dex:'敏捷',lv:'人物等级'};
let updatingDB=false,olderService=false;
const serviceNotice='本机服务仍在运行旧版本。请关闭手记的启动窗口，重新运行「启动异界手记.cmd」并刷新此页。';
async function loadDB(refresh=false){
 if(!online)return false;
 const r=await fetch('/api/poe2db',{method:refresh?'POST':'GET',redirect:'error',cache:'no-store',
 headers:refresh?{...linkHeaders,'Content-Type':'application/json'}:linkHeaders,
 body:refresh?'{}':undefined,signal:AbortSignal.timeout(refresh?116000:3500)});
 if(!r.ok)throw Error();
 const d=await r.json();
 if(d.error)throw Error(d.error);
 if(!/^[a-f0-9]{16}$/.test(d.revision)||!d.skills?.['束缚灵体']?.rows?.[20])throw Error();
 olderService=!r.headers.get('X-Atlas-Version')||!d.skills['充能挥砍']?.facts?.parts?.length;
 if(olderService){
  if(refresh)throw Error(serviceNotice);
  return false
 }
 const changed=d.revision!==db.revision;
 setDB(d);
 if(changed){draft=null;clearTimeout(coachTimer)}
 return changed
}
function dbTime(){return new Date(db.checked).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})}
function dbHeader(){
 const matches=P.skills.filter(g=>gemFacts(g)).length;
 return `<div class="dbBar"><div><b>PoE2DB · 流亡 2 编年史</b><small>当前构筑匹配 ${matches} 张技能等级表　·　${dbTime()} 核对</small></div><button type="button" onclick="openDB()">查看资料${online?'与更新':''} ${icon('next')}</button></div>`
}
function dbLink(slug,name){
 return /^[a-zA-Z0-9_-]+$/.test(slug)?external(dbRoot+slug,cleanText(name)):cleanText(name)
}
function dbGemLink(name,support){
 const s=lookupGem(name,support)||lookupGem(name);
 if(!s)return cleanText(name);
 return `<a href="${dbRoot+encodeURIComponent(s.slug)}" rel="noreferrer noopener" target="_blank" title="PoE2DB${s.attr?' · '+dbAttr[s.attr]:''}">${cleanText(name)}</a>`
}
function effectNotes(facts,row){
 if(!facts?.parts?.length)return '';
 const parts=facts.parts.map(part=>{
  const pct=row?.damagePct?.[part.name];
  const convert=part.stats.filter(x=>/转化|转换为|转为/.test(x));
  const note=[...convert,...part.stats.filter(x=>x.includes('无法感电'))].join(' · ');
  const other=part.stats.filter(x=>!convert.includes(x)&&!x.includes('无法感电')).join(' · ');
  return '<div><b>'+cleanText(part.name)+(pct?' · 攻击倍率 '+Number(pct)+'%':'')+'</b>'+
   (note?'<p>'+cleanText(note)+'</p>':'')+(other?'<small>'+cleanText(other)+'</small>':'')+'</div>'
 }).join('');
 return '<details class="effectNotes"><summary>技能机制与分段</summary>'+parts+'</details>'
}
function skillEvidence(name,remote){
 const g=P.skills.find(s=>s.name===name);
 if(!g)return '';
 const skill=Object.hasOwn(db.skills,name)?db.skills[name]:null;
 const facts=skill?.facts||(remote?.name===name?remote:null),row=skill?.rows?.[g.level];
 const link=lookupGem(name);
 if(!facts)return link&&online&&!/^灵体[：:]/.test(name)?'<div class="skillRef">'+dbLink(link.slug,'PoE2DB · '+name)+'<small>生成方案时会尝试读取公开技能页。未收录的机制将标记为未知。</small></div>':'';
 const notes=facts.parts.map(p=>{
  const conversion=p.stats.filter(x=>/转化|转换为|转为/.test(x));
  const other=p.stats.filter(x=>/无法感电/.test(x));
  return conversion.length?'<div><b>'+cleanText(p.name)+'</b><span>'+cleanText([...conversion,...other].join(' · '))+'</span></div>':''
 }).join('');
 const info=[facts.weapons.join(' / '),row?.mana!=null?'基础耗魔 '+row.mana:'',!notes?facts.tags.join(' · '):''].filter(Boolean);
 return '<div class="skillRef">'+dbLink(facts.slug,'PoE2DB · '+name+' · '+g.level+' 级')+'<small>'+cleanText(info.join('　'))+'</small>'+notes+
 (notes?'<small>转化比例只针对对应伤害来源，最终伤害构成还受装备与辅助影响。</small>':effectNotes(facts,row))+'</div>'
}
function dbSkill(g){
 const fact=gemFacts(g);
 if(!fact){
  const found=lookupGem(g.name);
  return found?`<div class="dbDetail">${dbLink(found.slug,'PoE2DB · 查看原文')}</div>`:''
 }
 const {name,level,next,current,slug,deficits,granted}=fact;
 const nextNeeds=Object.entries(deficits).map(([k,n])=>dbAttr[k]+'差 '+n).join('，');
 const rows=[[level,current],...(next?[[level+1,next]]:[])];
 const body=rows.map(([tier,row])=>{
  const needs=Object.entries(dbAttr).filter(([k])=>row[k]!=null).map(([k,l])=>l+' '+row[k]).join(' · ');
  return `<div><b>Lv. ${tier}</b><span>${needs}</span></div>`
 }).join('');
 const mana=next&&next.mana!==current.mana&&current.mana!=null&&next.mana!=null?'表列魔力 '+current.mana+' → '+next.mana+'。':'';
 const label=granted?'仅供核对，等级来源请在游戏中确认。':!next?'已到本表收录上限。':nextNeeds?'升到 '+(level+1)+' 级，'+nextNeeds+'。':'已满足下一级的人物等级与属性要求。';
 return `<div class="dbDetail"><div class="dbLine">${dbLink(slug,'PoE2DB · '+name)}<small>基础等级</small></div>${body}<p>${label}${mana}</p>${effectNotes(db.skills[name]?.facts,current)}</div>`
}
function dbMatches(q=''){
 const match=q.trim().toLowerCase(),list=[];
 for(const [key,label] of [['active','技能'],['supports','辅助']]){
  for(const [n,x] of Object.entries(db[key])){
   if(!match||(!n.toLowerCase().includes(match)&&!x.slug.toLowerCase().replaceAll('_',' ').includes(match)))continue;
   list.push([n===match?0:n.startsWith(match)?1:2,n,x,label])
  }
 }
 if(!match)return '';
 const top=list.sort((a,b)=>a[0]-b[0]).slice(0,12);
 return top.length?top.map(([,n,x,l])=>`<div class="dbLine">${dbLink(x.slug,n)}<small>${l}${x.attr?' · '+dbAttr[x.attr]:''}</small></div>`).join(''):'<p>索引未匹配，试试宝石的简体中文名或英文名。</p>'
}
function openDB(message=''){
 const {counts,other}=supportStats();
 const summary=Object.entries(counts).map(([k,n])=>dbAttr[k]+' '+n+' 颗').join('　');
 const count=Object.keys(db.skills).length;
 show(`<div id="dbDialog"><h2>PoE2DB · 流亡 2 编年史</h2>
 <p>简体中文资料　/　${dbTime()} 核对</p>
 <div class="dbMetrics">${[[Object.keys(db.active).length,'技能索引'],[Object.keys(db.supports).length,'辅助索引'],[count,'技能等级表']].map(([n,t])=>`<div><strong>${num(n)}</strong>${t}</div>`).join('')}</div>
 <label class="dbSearch">查询宝石<input type="search" placeholder="输入技能或辅助名，如肉盾、Frost Bomb" maxlength="60"></label>
 <div id="dbMatches" aria-live="polite"></div>
 <h3>已装辅助</h3>
 <p>${summary}${other?'。另有 '+other+' 个插槽内容未归入三色辅助。':''}</p>
 <small>按已识别的辅助颜色统计。普通辅助通常每颗需要 5 点对应属性，特殊宝石请核对原文。</small>
 <h3>技能等级与属性门槛</h3>
 <div class="sources">${Object.values(db.skills).map(s=>dbLink(s.slug,s.name)).join('')}</div>
 <p>技能页对照当前和下一级。灵体表参与智慧目标与市集筛选，AI 仅接收本构筑匹配的条目。主技能未收录机制时，生成建议会尝试读取对应的公开技能页。仅发送索引中的技能路径。</p>
 <div class="sources">${dbLink('Skill_Gems','技能索引')}${dbLink('Support_Gems','辅助索引')}${dbLink('Support_Gem_Requirements','属性规则')}${dbLink('Atlas_passive_skill','异界天赋')}${dbLink('Conquerors_of_Wraeclast_league','征服者赛季')}</div>
 <hr><small>手动更新仅下载公开的技能和辅助数据，不提交角色、分享链接或密钥。异界、赛季攻略独立维护。</small>
 ${online?`<button id="refreshDB" class="gold" ${updatingDB?'disabled':''}>${updatingDB?'正在核对资料…':'更新 PoE2DB 数据'}</button>`:'<p>当前使用内置资料，启动本机同步版可在线更新。</p>'}
 <p id="dbStatus" role="status">${cleanText(message)}</p></div>`);
 const input=$('#dbDialog input');
 input.oninput=()=>{$('#dbMatches').innerHTML=dbMatches(input.value)};
 if($('#refreshDB'))$('#refreshDB').onclick=refreshDBData
}
async function refreshDBData(){
 if(updatingDB)return;
 updatingDB=true;$('#refreshDB').disabled=true;$('#dbStatus').textContent='正在核对宝石索引、技能机制与等级表…';
 let message;
 try{
  const changed=await loadDB(true);
  message=changed?'资料已更新，本地建议已重算。':'已核对，内容没有变化。';
  if(changed)render(true)
 }catch(e){message=e.message?.startsWith('刚刚')?e.message:'更新失败，保留原有资料。请稍后重试。'}
 finally{updatingDB=false}
 if(modal.open&&$('#dbDialog'))openDB(message);else notifySync(message)
}

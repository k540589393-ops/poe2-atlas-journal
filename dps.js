'use strict';
// Single-source sustained damage, with no implicit multipliers or inferred unit count.
const atlasDamage = (() => {
 const limits={dps:1e12,hit:1e12,rate:1000,units:1000,uptime:100};
 const labels={dps:'单体每秒伤害',hit:'平均每次命中伤害',rate:'每秒有效命中次数',units:'输出单位数',uptime:'有效输出时间 %'};
 const fields=mode=>mode==='hit'?['hit','rate','units','uptime']:['dps','units','uptime'];
 const fmt=n=>n.toLocaleString('zh-CN',{maximumFractionDigits:2});
 const signed=n=>(n>0?'+':'')+fmt(n);
 function parse(raw,k){
  if(raw==null||!['string','number'].includes(typeof raw)||String(raw).trim()==='')return null;
  const n=Number(raw);
  if(!Number.isFinite(n)||n<0||n>limits[k]||(k==='units'&&(!Number.isInteger(n)||n===0)))return null;
  return n
 }
 function scenario(raw,mode='dps'){
  if(!raw||!['dps','hit'].includes(mode))return null;
  const v={};
  for(const k of fields(mode)){
   v[k]=parse(raw[k],k);if(v[k]===null)return null
  }
  const single=mode==='hit'?v.hit*v.rate:v.dps;
  const peak=single*v.units,total=peak*v.uptime/100;
  if(!Number.isFinite(total)||peak>Number.MAX_SAFE_INTEGER)return null;
  return {single,units:v.units,uptime:v.uptime,peak,total}
 }
 function compare(a,b){
  if(!a||!b)return null;
  const difference=b.total-a.total;
  const pct=a.total>0?100*difference/a.total:null;
  const even=b.peak>0?100*a.total/b.peak:null;
  return {difference,changePct:Number.isFinite(pct)?pct:null,breakEven:Number.isFinite(even)?even:null}
 }
 function stamp(p){
  const raw=JSON.stringify([p.role,p.level,p.str,p.dex,p.int,p.spirit,
   p.skills.map(s=>[s.name,s.level,s.supports,s.count]),
   p.gear.map(g=>[g.slot,g.name,g.base,g.props,g.mods,g.runes])]);
  let hash=2166136261;
  for(let i=0;i<raw.length;i++)hash=Math.imul(hash^raw.charCodeAt(i),16777619);
  return (hash>>>0).toString(36)
 }
 function load(){
  const state=saved.dpsTrial;
  if(state?.current&&state.candidate)return state;
  const main=P.skills.findIndex(g=>g.name.includes('混沌狂热者'));
  return {mode:'dps',skillIndex:main,stamp:stamp(P),current:{},candidate:{},compare:false}
 }
 function hasValues(state){return [state.current,state.candidate].some(s=>Object.values(s).some(v=>v!==''))}
 function evaluate(state,p){
  const stale=state.stamp!==stamp(p)&&hasValues(state);
  const a=scenario(state.current,state.mode),b=state.compare?scenario(state.candidate,state.mode):null;
  const delta=compare(a,b);
  const advice=!stale&&a&&(!state.compare||b)?{
   skillIndex:Number.isInteger(state.skillIndex)&&p.skills[state.skillIndex]?state.skillIndex:-1,
   current:a.total,candidate:b?.total??null,changePct:delta?.changePct??null,
   currentUnits:a.units,candidateUnits:b?.units??null,
   currentUptime:a.uptime,candidateUptime:b?.uptime??null
  }:null;
  return {stale,a,b,delta,advice}
 }
 function summary(d){
  if(!d)return '';
  const change=d.changePct==null?'':'（'+signed(d.changePct)+'%）';
  return '手动试算 · 持续 DPS '+fmt(d.current)+(d.candidate==null?'':' → '+fmt(d.candidate)+change)
 }
 function tips(a,b,delta){
  const t=[];
  if(b&&delta){
   if(delta.difference<0&&delta.breakEven>100)t.push('即使全程输出，候选仍差 '+fmt(a.total-b.peak)+' DPS。先保留当前方案。');
   else if(delta.breakEven!=null&&delta.breakEven>0)t.push('候选要追平当前输出，有效输出时间至少要达到 '+fmt(Math.ceil(delta.breakEven*100)/100)+'%。');
   else if(b.peak===0&&a.total>0)t.push('候选伤害为零。检查伤害与命中频率，再判断是否调整。');
   if(b.single>a.single&&b.total<=a.total)t.push('单体伤害提高，但单位数或输出时间抵消了收益。优先复核实战存活和停手时间。');
  }
  if(a.peak>0&&a.uptime<100){
   const step=Math.min(100,a.uptime+10);
   t.push('当前有效输出时间从 '+fmt(a.uptime)+'% 提到 '+fmt(step)+'%，每秒可多打 '+fmt(a.peak*(step-a.uptime)/100)+'。先复测同一首领战中的走位与停手时间。')
  }
  if(a.units>1&&a.total>0)t.push('若精魂和数量上限允许，多一只同样的召唤物可多 '+fmt(a.total/a.units)+' DPS（+'+fmt(100/a.units)+'%）。前提是它能同样稳定命中。');
  if(!t.length)t.push(a.total>0?'按相同目标、增益与持续时间，填入换装或换辅助后的数据对照。':'当前持续输出为零，请核对伤害、频率与有效输出时间。');
  return t.join(' ')
 }
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 function inputBlock(state,side){
  const label=side==='current'?'当前':'候选';
  return `<fieldset><legend>${label}方案</legend><div class="dpsInputs">${fields(state.mode).map(k=>`<label>${labels[k]}<input type="number" inputmode="${k==='units'?'numeric':'decimal'}" data-side="${side}" data-dps="${k}" aria-label="${label}${labels[k]}" min="${k==='units'?1:0}" max="${limits[k]}" required step="${k==='units'?1:'any'}" value="${esc(state[side][k])}"></label>`).join('')}</div></fieldset>`
 }
 function result(s){
  const {stale,a,b,delta}=evaluate(s,P);
  if(stale)return '<p class="dpsWarn">角色数据或所选技能已变化。旧输入暂停用于建议，请重新核对数值。</p><button type="button" onclick="atlasDamage.action(\'confirm\')">已核对，使用这些数值</button>';
  const invalid=[s.current,...(s.compare?[s.candidate]:[])].some(slot=>fields(s.mode).some(k=>slot[k]!=null&&slot[k]!==''&&parse(slot[k],k)===null));
  if(invalid)return '<p class="dpsWarn">请填写有效数值。伤害应在 0 至 1 万亿之间，命中频率不超过 1,000，单位数为 1 至 1,000 的整数，输出时间为 0 至 100%。</p>';
  if(!a)return '<p>请填写当前方案的全部数值。切换装备或辅助后，可复制当前方案，只改发生变化的部分。</p>';
  const pct=delta?.changePct;
  const diff=delta?signed(delta.difference)+' DPS'+(pct==null?'':'（'+signed(pct)+'%）'):'';
  return `<div class="dpsValues"><span>当前持续 DPS<b>${fmt(a.total)}</b></span>${b?`<span>候选持续 DPS<b>${fmt(b.total)}</b></span><span>预计变化<b class="${delta.difference<0?'dpsWarn':'dpsGood'}">${diff}</b></span>`:''}</div>
   ${s.compare&&!b?'<p>补齐候选方案后再比较。当前试算尚未送入顾问。</p>':`<p>${tips(a,b,delta)}</p><small>下一次生成 AI 方案时会带上这组估算。</small>`}`
 }
 function body(s){
  const names=P.skills.map((g,i)=>`<option value="${i}" ${i===s.skillIndex?'selected':''}>${esc(g.name)}</option>`).join('');
  return `<div class="dpsBody">
   <div class="dpsOptions"><label>输出来源<select onchange="atlasDamage.action('skill',this.value)"><option value="-1">其他单一来源</option>${names}</select></label>
   <label>输入方式<select onchange="atlasDamage.action('mode',this.value)"><option value="dps">每个单位的 DPS</option><option value="hit" ${s.mode==='hit'?'selected':''}>平均命中伤害 × 每秒命中次数</option></select></label></div>
   <p>按同一目标、同一增益条件比较。填写持续攻击时${s.mode==='hit'?'每个单位平均每次命中的伤害和每秒命中次数。次数只算打中目标的部分。':'单个单位的每秒伤害。若输入整队合计或角色自身 DPS，单位数填 1。'}有效输出时间填战斗中实际攻击的时间占比。伤害已含停手时间时填 100%。</p>
   ${inputBlock(s,'current')}${s.compare?inputBlock(s,'candidate'):''}
   <div class="dpsActions"><button type="button" onclick="atlasDamage.action('copy')">${s.compare?'用当前值覆盖候选':'复制当前值并比较'}</button>
   ${s.compare?'<button type="button" onclick="atlasDamage.action(\'hide\')">取消比较</button>':''}
   <button type="button" onclick="atlasDamage.action('clear')">清空数值</button></div>
   <div class="dpsOutput" aria-live="polite">${result(s)}</div>
   <small>持续 DPS ＝ 单个单位每秒伤害 × 单位数 × 有效输出时间比例。只计算选中来源，不额外叠加抗性、暴击、投射物或召唤物等级。</small></div>`
 }
 function title(s){
  const d=evaluate(s,P);
  return d.stale?'角色已变化，请复核':summary(d.advice)||'手动填数 · 对照换装前后'
 }
 function panel(){
  const s=load();
  return `<details id="dpsTrial" class="panel" oninput="atlasDamage.input(event.target)"><summary><strong>DPS 试算</strong><span>${title(s)}</span></summary>${body(s)}</details>`
 }
 function refresh(s,all){
  const root=document.getElementById('dpsTrial');
  saved.dpsTrial=s;saved.autoCoach=false;
  if(typeof coachDraft!=='undefined'&&coachDraft)coachDraft.auto=false;
  save();
  root.querySelector('summary span').textContent=title(s);
  if(all)root.querySelector('.dpsBody').outerHTML=body(s);
  else root.querySelector('.dpsOutput').innerHTML=result(s)
 }
 function input(el){
  const {side,dps}=el.dataset;
  if(!['current','candidate'].includes(side)||!Object.hasOwn(labels,dps))return;
  const s=load();
  if(!hasValues(s))s.stamp=stamp(P);
  s[side][dps]=el.value;
  refresh(s,false)
 }
 function action(key,val){
  const s=load();
  if(key==='clear'){s.current={};s.candidate={};s.compare=false;s.stamp=stamp(P)}
  if(key==='skill'){if(hasValues(s))s.stamp='';s.skillIndex=Number(val)}
  if(key==='mode')s.mode=val;
  if(key==='copy'){s.candidate={...s.current};s.compare=true}
  if(key==='hide')s.compare=false;
  if(key==='confirm')s.stamp=stamp(P);
  refresh(s,true)
 }
 return {scenario,compare,stamp,evaluate,summary,panel,input,action,load}
})();
function dpsPanel(){return atlasDamage.panel()}
function dpsAdvice(){return atlasDamage.evaluate(atlasDamage.load(),P).advice}
function dpsSummary(){return atlasDamage.summary(dpsAdvice())}
if(typeof module!=='undefined')module.exports=atlasDamage;

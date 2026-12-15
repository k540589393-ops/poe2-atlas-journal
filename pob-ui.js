'use strict';
function pobPanel(){
 const fields=[['life','生命',2000],['fire','火抗',150],['cold','冰抗',150],['light','电抗',150],['chaos','混抗',150]];
 return `<details id="pobTrial" class="panel">
  <summary><strong>PoB2 构筑对比</strong>　普通怪与标准首领 · 试验功能</summary>
  <form onsubmit="runPobTrial(event)" oninput="this.querySelector('output').replaceChildren()">
   <p>此项单独使用 PoB2 v0.26.0。请在 PoB2 选好主技能、武器组和常驻增益，再导出构筑。这里不会读取或覆盖当前 WeGame 角色。</p>
   <label>PoB2 导出码或 XML<textarea name="code" rows="3" required maxlength="600000" spellcheck="false" autocomplete="off" placeholder="仅粘贴自己信任的构筑。数据只在本机计算，不保存到手记。"></textarea></label>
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
async function runPobTrial(event){
 event.preventDefault();
 const form=event.target,out=form.querySelector('output'),button=form.querySelector('button');
 if(button.disabled)return;
 const read=()=>JSON.stringify(Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,k==='code'?v:k==='upgrade'?true:Number(v)])));
 const body=read();
 button.disabled=true;
 out.textContent='PoB2 正在用相同装备和增益比较两个场景…';
 try{
  const res=await fetch('/api/pob/compare',{method:'POST',headers:{'Content-Type':'application/json','X-Journal':'1'},body,signal:AbortSignal.timeout(42000)});
  if(!res.ok)throw Error();
  const r=await res.json();
  if(!form.isConnected||body!==read())return;
  if(r.error){out.textContent=r.error;return}
  const base=r.before.map,fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN',{maximumFractionDigits:2}):'未覆盖';
  const pct=n=>Number.isFinite(n)?'（'+(n>0?'+':'')+fmt(n)+'%）':'';
  const rows=[(r.example?'内置测试样本 · ':'')+r.level+' 级 '+r.className+' · '+base.skill+' · 武器组 '+base.weaponSet+' · 天赋 '+(base.tree||'未知'),
   r.upgrade?'主动宝石 '+r.upgrade.from+' → '+r.upgrade.to+' 级':'宝石等级不变'];
  for(const [scene,label] of [['map','普通怪'],['boss','标准首领']]){
   const a=r.before[scene],b=r.after[scene],d=r.delta[scene];
   rows.push(label+'　主技能 DPS　'+fmt(a.dps)+' → '+fmt(b.dps)+pct(d.dpsPct),
    '有效生命 EHP　'+fmt(a.pools.TotalEHP)+' → '+fmt(b.pools.TotalEHP)+pct(d.ehpPct),
    '可承受单次伤害　'+Object.entries({Physical:'物理',Fire:'火',Cold:'冰',Lightning:'电',Chaos:'混沌'}).map(([k,n])=>n+' '+fmt(a.maximumHit?.[k])+' → '+fmt(b.maximumHit?.[k])).join('　'))
  }
  rows.push('生命 '+fmt(base.pools.Life)+' → '+fmt(r.after.map.pools.Life)+'　能量护盾 '+fmt(base.pools.EnergyShield)+' → '+fmt(r.after.map.pools.EnergyShield));
  if(r.hasCustomMods)rows.push('原构筑含自定义修正，已保留。');
  if(base.unsupported)rows.push('召唤、触发等特殊输出只比较防御。');
  rows.push(r.limits,r.engine);out.textContent=rows.join('\n')
 }catch{if(body===read())out.textContent='引擎未响应，请检查安装并重启手记。'}
 finally{button.disabled=false}
}

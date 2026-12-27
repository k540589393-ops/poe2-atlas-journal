'use strict';
const jointUI=(()=>{
 const body=['Ring','Ring2','Belt','Boots','Gloves','Helm','Amulet','BodyArmour','Offhand'];
 const join=x=>x.join(' / '),escape=x=>cleanText(String(x??''));
 const sign=n=>n==null?'待核':(n>0?'+':'')+Number(n.toFixed(3))+'%';
 const tags={higher:'指数上升',lower:'指数下降',mixed:'视条件而定',equal:'指数持平',unknown:'缺少输入'};
 const slot=k=>k==='SquireWeapon'?'侍从节杖':slots[k]||k;
 const options=(names,selected,show)=>names.map(k=>'<option value="'+k+'" '+(selected===k?'selected':'')+'>'+escape(show(k))+'</option>').join('');
 const range=r=>!r?'待核':sign(r[0])+(r[1]===r[0]?'':' 至 '+sign(r[1]));
 const enemy={map:'普通怪',boss:'标准首领',custom:'自定敌人'};
 function lineTable(entries){
  const lines=[];
  for(const [label,result] of entries){
   if(!result)continue;
   if(result.unavailable){lines.push('<tr><td>'+label+'</td><td colspan="5">'+escape(result.unavailable)+'</td></tr>');continue}
   for(const row of result.rows)lines.push('<tr><td>'+label+(result.assumed?' *':'')+'</td><td>'+enemy[row.id]+'</td><td>'+range(row.pace)+'</td><td>'+range(row.impact)+'</td><td>'+range(row.wave)+'</td><td>'+('window' in row?range(row.window):'未录入')+'</td></tr>')
  }
  if(!lines.length)return '';
  return '<div class="sqScroll"><table><thead><tr><th>相对原装</th><th>目标</th><th>旋风击指数</th><th>落钟</th><th>单次震波</th><th>同段命中</th></tr></thead><tbody>'+lines.join('')+'</tbody></table></div>'+
   '<small>* 命中未填的那侧按全中上界。用完整实填等级或分享等级的可算范围。落钟和震波按一次机会，同段命中保持打中次数不变。各列独立，不能相加。</small>'
 }
 const reference=r=>r?.unavailable?'<p>'+escape(r.unavailable)+'</p>':r?lineTable([['只加天赋',r.passives],['只改技能',r.skills],['天赋与技能',r.both]]):'';
 function growth(g){
  if(!g)return '';
  const card=x=>{
   const ids=x.nodes.map(n=>n.id).join(','),picked=g.selectedPath?.join(',')===ids;
   const enough=x.points<=g.settings?.available;
   const chosen=g.settings?.path?.join(',')===ids;
   return '<article class="staffCard"><b>'+x.points+' 点'+(picked?' · 本次采用':'')+'　减伤前 '+range([x.min,x.max])+'</b>'+
    (x.perPoint?'<p>平均每点 '+range(x.perPoint)+'　过路 '+x.travel.length+' 点　核心 '+x.notables.length+' 点</p>':'')+
    '<ol>'+x.nodes.map(n=>'<li>从 #'+n.from+' 连到 '+escape(n.name)+' #'+n.id+(n.step==='travel'?' · 过路':'')+'　'+n.stats.map(escape).join('，')+'</li>').join('')+'</ol>'+
    (enough?'<button type="button" data-growth-path="'+ids+'" class="more" '+(chosen?'disabled':'')+'>'+(chosen?'已指定路线':'指定这条路线')+'</button>':'')+'</article>'
  };
  const path=g.routes.map(card).join('')+(g.alternatives?.length?'<details><summary>比较其他路线 · '+g.alternatives.length+' 条</summary>'+g.alternatives.map(card).join('')+'</details>':'');
  const names={attackPct:'旋风击',impactPct:'落钟',shockwavePct:'单次震波'};
  const applied=g.skills.selected?.length||g.skills.unavailable?.length;
  const gems=(applied?g.skills.selected:g.skills.next).flatMap(gem=>gem.segments.map(v=>'<div><small>'+names[v.key]+' '+gem.level+' → '+gem.next+' 级</small><strong>'+sign(v.gain)+'</strong><small>'+(gem.observed?'实填等级':'分享等级')+' · 倍率 '+v.from+'% → '+v.to+'%</small></div>'));
  const support=g.skills.supports.map(s=>'<p>'+escape(s.name)+(s.seen?' · 已连接':' · 未确认连接')+'　'+escape(s.scope)+'，对应伤害总增 '+s.more+'%</p>').join('');
  return '<h3>沿当前天赋树加点</h3><p>每一档都从原装出发，不能把各档叠加。只计算伙伴和在场友军的伤害提高，未计入本体的条件增伤。</p>'+
   (g.reason?'<p>'+escape(g.reason)+'</p>':'')+path+
   '<h3>'+(applied?'所选技能等级变化':'技能有效等级再升一级')+'</h3>'+(gems.length?'<div class="sqStats">'+gems.join('')+'</div>':applied?'':'<p>技能等级不足以对照或已达表上限。</p>')+
   (g.skills.unavailable||[]).map(x=>'<p>'+escape(x)+'</p>').join('')+
   '<small>只看技能基础倍率。需要确认实际等级来源和穿戴需求，无法据此确定宝石价格或总伤。</small>'+support+
   (g.skills.rotation?'<p>过去 8 秒内，侍从用过一种技能时总增 20%，两种时总增 40%。可先看首领战中它是否有机会放钟。</p>':'')+
   reference(g.reference)+'<small>'+escape(g.limits)+'</small>'
 }
 function row(x={}){
  return `<article class="staffCard" data-piece>
   <div class="staffTools"><b data-number></b><label>部位<select data-slot>${options(body,x.slot,slot)}</select></label>
   <label>单价<input type="number" data-price min=".001" step=".001" max="99999" value="${escape(x.price)}"></label>
   <label>通货<select data-coin>${options(Object.keys(coinNames),x.currency??'divine',k=>coinNames[k])}</select></label>
   <button class="more" type="button" data-drop>移除</button></div>
   <div class="sqGrid"><label>实际词缀 · 每行一条<textarea rows="3" data-mods spellcheck="false" placeholder="含保留的符文">${escape(x.mods?.join('\n'))}</textarea></label>
   <div><label>穿戴需求<input type="text" data-req maxlength="300" placeholder="等级 72，敏捷 80" value="${escape(x.req)}"></label>
   <label>装备面板<input type="text" data-props maxlength="260" placeholder="能量护盾 135，可留空" value="${escape(x.props)}"></label>
   <label>同一物品编号<input type="number" data-ref min="0" max="99999" placeholder="一枚戒指试两边时填相同编号" value="${escape(x.ref)}"></label></div></div></article>`
 }
 function panel(saved){
  return `<details class="staffLab bellLab sqJoint" id="jointPanel" ${saved?'open':''}>
   <summary>本体与侍从联合试穿${saved?' · 已保存':''}</summary>
   <p>上方填好现用节杖和卸杖属性。想同时换杖再填候选与价格。这里填一至三个本体部位，每个部位最多八件。保留某件旧装备也会参与比较。单独试权杖请用下方「整套试穿」。</p>
   <div class="sqGrid">${Object.entries(coinNames).map(([k,v])=>'<label>整套'+v+'预算<input name="joint_'+k+'" type="number" min="0" max="99999" placeholder="未启用" value="'+escape(saved?.wallet[k])+'"></label>').join('')}</div>
   <div id="jointItems">${(saved?.items||[{}]).map(row).join('')}</div>
   <div class="staffTools"><button class="more" id="jointAdd" type="button">＋ 本体候选</button>
   <button class="more" type="button" id="jointImport">载入本次市集联查</button>
   <button class="more" type="button" id="jointPaste">载入下方试穿词缀</button></div>
   <small>市集只读取同档案本次通过复核的组合。载入后保留属性与原价，库存需另查。整套预算和节杖上限同时生效。</small>
   <label>全部本体候选换上后的生命上限实测<input type="number" name="jointLife" min="1" max="10000000" value="${escape(saved?.jointLife)}" placeholder="可留空，只在每个部位各一件时使用"></label>
   <p>确认前后圣焰羁绊来源相同才使用实测。缺少换后生命时，受影响的方案会标注未计羁绊。清空此栏可重跑。</p>
   <div class="staffTools"><button type="button" class="gold" id="jointRun">比较所有组合</button>
    <button type="button" class="more" id="jointSave">保存校准与组合供 AI 分析</button>
    <button type="button" class="more" id="jointForget">移除已存组合</button></div>
   <small>预览只在本机试算。保存后进入 <a href="#coach">AI 顾问</a> 生成建议，模型只读取本组的数值摘要。单独保存普通校准会移除已存组合。</small>
   <p id="jointMessage" role="status"></p><div id="jointResult"></div></details>`
 }
 function result(d){
  const {summary:s,baseline:b,items}=d;
  const title=x=>[...x.ids.map(i=>slot(items[i].slot)+' #'+i),x.staffId?'杖 '+x.staffId:'原杖'].join(' ＋ ');
  const head=`<h3>联合试穿 · ${s.total} 种搭配</h3>
   <div class="sqStats"><div><small>通过已核条件</small><strong>${s.passed}</strong></div><div><small>固定等级指数上升</small><strong>${s.outcomes.higher}</strong></div><div><small>待定或缺输入</small><strong>${s.outcomes.mixed+s.outcomes.unknown}</strong></div><div><small>拦截</small><strong>${s.total-s.passed}</strong></div></div>
   <p>不换装　${escape(b.source)}　火冰电 ${join(b.totals)}%，上限 ${join(b.caps)}%。现用节杖秒伤 ${b.staffDps}。</p>
   <p>当前精魂上限 ${b.spirit}，旗帜基础保留 ${b.flagBase}，开旗后剩余 ${b.measured.on??'待测'}，实测占用 ${b.measured.reserved??'待测'}。${Object.values(b.points).some(Boolean)?'已应用本体天赋属性净变化 '+join(Object.values(b.points))+'。':''}</p>`;
  const overview=(d.pobNote?'<p>'+escape(d.pobNote)+'</p>':'')+reference(d.reference)+
   '<h3>按币种比较投入与收益</h3><p>通过校验的组合里，有 '+s.evidence.higher+' 套在本次计算的各项均上升，'+s.evidence.mixed+' 套需要看具体条件，'+s.evidence.unknown+' 套还缺数据。</p>'+
   (d.tiers.length?d.tiers.map(v=>'<article class="staffCard"><b>'+v.labels.join(' · ')+'　'+escape(title(v))+'</b><p>'+escape(coinText(v.paid))+'　各项最低增幅 '+sign(v.low)+(v.needsCheck?'　待核，请先查看条件':'')+'</p></article>').join(''):
     '<p>没有足够证据分档。请查看下方各套的命中、等级、转伤或回放条件。混用多种通货的方案仍可单独查看。</p>')+
   '<small>每种通货独立比较，先取未达目标项数最少的一组。低预算看最低价，性价比看每单位通货的最低增幅，长期先看地图减抗下的最大缺口，再看最低增幅。未填命中时不分档。</small>';
  const blocked=Object.entries(s.rejected).map(([k,n])=>'<p>'+escape(k)+' · '+n+' 套。'+escape(title(s.examples[k]))+'　'+escape(s.examples[k].message)+'</p>').join('');
  const cards=d.samples.map(x=>{
   const score=x.coverage?(x.byTime?'按时间加权 ':'四种站位 ')+sign(x.low)+(x.low===x.high?'':' 至 '+sign(x.high)):'无法比较指数';
   const cost=coinText(x.paid);
   const m=x.marginal;
   const byLevel=(x.levels||[]).map(v=>'<p>整套旋风击指数 · '+({extra:'分享未计杖',included:'分享已计原杖',observed:'实填等级'})[v.mode]+
    '　'+v.whirling.join(' → ')+' 级　'+sign(v.low)+(v.low===v.high?'':' 至 '+sign(v.high))+'</p>').join('');
   const check=x.expectation;
   const conditions=check?.rows?.flatMap(r=>r.targets.map(t=>{
    const target={map:'普通怪',boss:'标准首领',custom:'自定敌人'}[t.id],mode={fixed:'固定分享等级',extra:'分享未计杖',included:'分享已计原杖',observed:'实填等级'}[r.mode];
    const value=t.pace?sign(t.pace[0])+(t.pace[0]===t.pace[1]?'':' 至 '+sign(t.pace[1])):'待核';
    return '<p>'+mode+' · '+target+'　'+value+'</p>'
   })).join('');
   return `<details class="jointPick"><summary><span>${escape(title(x))}　${escape(cost)}</span> <b class="${x.evidence.state}">${({higher:'各项上升',lower:'各项下降',mixed:'需分情况',equal:'持平',unknown:'部分待核'})[x.evidence.state]} · 旋风击 ${range(x.evidence.pace)}</b>${x.needsCheck?'　待核':''}</summary>
    ${lineTable([['只改装备',x.view],['装备与所选调整',x.growthTrial]])}
    ${x.bellTrial?.scope?'<p>'+escape(x.bellTrial.scope)+'</p>':''}
    <p>固定等级 ${tags[x.outcome]} · ${score}</p>
    ${m?'<p class="staffGain">其他装备相同，再花 '+m.price+' '+coinNames[m.currency]+' 换杖，指数变化 '+sign(m.low)+(m.low===m.high?'':' 至 '+sign(m.high))+'。'+(!m.levelComparable?'节杖技能等级差异未计入。':'')+'</p>':''}
    ${byLevel}
    ${conditions?'<details><summary>整套旋风击 · 计入命中、暴击与减伤</summary>'+conditions+'<small>保留设定的命中条件。未填命中时该侧仅为全中上界。只比较同等攻击机会的相对指数，未计多段次数和异常。</small></details>':''}
    <p>试算总抗　火 / 冰 / 电 / 混　${join(['fire','ice','light','chaos'].map(k=>x.after[k]))}%，元素上限 ${join(x.caps)}%。额外地图惩罚下缺 ${join(x.stress||['待核'])}。</p>
    <p>固定生命词缀净变化 ${x.loss.life||0}，装备护盾净变化 ${x.loss.es||0}。${x.lifeAfter?'实测生命 '+x.lifeAfter+'。':''}</p>
    <ol>${x.sequence.map(v=>'<li>'+escape(slot(v.slot))+'　力敏智 '+join([v.str,v.dex,v.int])+(v.squireStr==null?'':'，卸杖力量 '+v.squireStr)+'</li>').join('')}</ol>
    ${x.cases.map(v=>'<p>'+(v.linkPct==null?'未计羁绊':'羁绊 '+v.linkPct+'%')+'　站位区间 '+sign(v.minPct)+' 至 '+sign(v.maxPct)+(v.weightedPct==null?'':'，加权 '+sign(v.weightedPct))+'</p>').join('')}
    ${Object.keys(x.missing).length?'<p>未达到的目标　'+Object.entries(x.missing).map(([k,n])=>escape(tradeNames[k]||k)+' 缺 '+n).join('　')+'</p>':''}
    ${x.notes.length?'<p class="staffCaution">'+x.notes.map(escape).join('。')+'</p>':''}</details>`
  }).join('');
  return head+overview+(blocked?'<details '+(!cards?'open':'')+'><summary>拦截原因及示例</summary>'+blocked+'</details>':'')+
   '<small>点开每套看穿戴顺序、总抗和换杖多花的钱。固定等级指数未计命中与风雷钟，分段表和回放另算。价格为输入快照，购买前请复核库存。每套只列首个拦截原因。</small>'+(s.shown<s.passed?'<p>展示 '+s.shown+' 套有代表性的结果。没有按不同币种折价排名。</p>':'')+cards
 }
 function snapshots(source){
  const refs=new Map(),seen=new Set(),rows=[];
  for(const plan of source)for(const item of plan.items||[]){
   if(!body.includes(item.slot)||!item.listing||!item.mods?.length)continue;
   if(!refs.has(item.listing))refs.set(item.listing,refs.size);
   const ref=refs.get(item.listing),key=item.slot+'-'+ref;
   if(seen.has(key))continue;
   seen.add(key);const {slot,price,currency,req,props,mods}=item;
   rows.push({ref,slot,price,currency,req,props,mods})
  }
  return rows
 }
 function init(form,config,stamp,remember){
  const el=form.elements,box=$('#jointItems'),out=$('#jointResult'),msg=$('#jointMessage');
  let serial=0;
  const rows=()=>Array.from(box.querySelectorAll('[data-piece]'));
  const proof=()=>typeof currentPobKey==='function'?currentPobKey():undefined;
  let protectedKit=!!saved.squire?.kit?.requiresEvidence,proofGroup=saved.squire?.kit?.proofGroup;
  const number=()=>rows().forEach((r,i)=>r.querySelector('[data-number]').textContent='本体 #'+i);
  number();
  const clear=()=>{++serial;out.replaceChildren()};
  form.addEventListener('staffCandidateChanged',()=>{clear();msg.textContent='节杖候选已变化，请重新试算。'});
  function changed(){form.oninput();el.jointLife.value='';number()}
  function filled(r){
   return ['[data-price]','[data-mods]','[data-req]','[data-props]','[data-ref]'].some(k=>r.querySelector(k).value.trim())
  }
  function load(list,needsProof=false){
   if(rows().some(filled)){msg.textContent='请先移除已填写的本体候选，再载入其他来源。';return}
   if(!list.length){msg.textContent='没有可载入的本体候选。';return}
   protectedKit=needsProof;proofGroup=undefined;box.innerHTML=list.map(row).join('');changed();msg.textContent='已载入 '+list.length+' 件，请核对预算与价格。'
  }
  $('#jointPaste').onclick=()=>load(Array.from(form.querySelectorAll('#sqTrial textarea')).filter(t=>body.includes(t.name)&&t.value.trim())
   .map(t=>({slot:t.name,req:el['req'+t.name].value,mods:t.value.trim().split(/\r?\n/)})));
  $('#jointImport').onclick=()=>{
   const f=liveState;
   if(f.busy||!f.verified||!f.confirmed?.length||f.key!==liveKey()){msg.textContent='请先用当前档案完成本体市集联查和库存复核。';return}
   load(snapshots(f.confirmed),!!livePobKey())
  };
  $('#jointAdd').onclick=()=>{
   if(rows().length>=24){msg.textContent='每轮最多 24 件本体候选。';return}
   box.insertAdjacentHTML('beforeend',row());changed()
  };
  box.onclick=e=>{if(e.target.hasAttribute('data-drop')){e.target.closest('[data-piece]').remove();changed()}};
  box.oninput=()=>{el.jointLife.value=''};
  const key=()=>stamp();
  function read(){
   const wallet=Object.fromEntries(Object.keys(coinNames).map(k=>[k,Number(el['joint_'+k].value)]));
   const items=rows().map((r,i)=>{
    const v=k=>r.querySelector('[data-'+k+']').value.trim();
    if(!v('mods')||!Number(v('price')))throw Error('请填写本体 #'+i+' 的词缀与单价，或移除空行。');
    return {slot:v('slot'),price:Number(v('price')),currency:v('coin'),mods:v('mods').split(/\r?\n/).map(s=>s.trim()).filter(Boolean),
     req:v('req'),props:v('props'),...(v('ref')?{ref:Number(v('ref'))}:{})}
   });
   if(!items.length)throw Error('请至少添加一件本体装备。');
   if(!Object.values(wallet).some(n=>n>0))throw Error('请填写整套预算。');
   return {items,wallet,...(el.jointLife.value?{jointLife:Number(el.jointLife.value)}:{})}
  }
  async function compare(keep){
   clear();const before=key(),turn=serial,still=()=>turn===serial&&form.isConnected&&key()===before;
   try{
    const kit=read(),squire=config();
    if(!squire.staff?.current)throw Error('请先在上方节杖对照中填入现用杖。');
    if(squire.staff.candidates?.some((x,i)=>x.text!==el['staffItem'+i].value.trim()))throw Error('请从候选 1 开始连续填写，避免节杖编号混淆。');
    if(keep&&squire.combat?.replay?.log===squireCombatUI.example)throw Error('请先清空合成回放示例再保存。');
    msg.textContent='正在逐步检查各套属性、抗性和合计花费…';
    const {strategy,points,targets}=coachInput(),pobKey=proof();
    if(protectedKit&&!pobKey)throw Error('这组候选用过 PoB2 宝石需求，请重新附加现装试算。');
    if(protectedKit){kit.requiresEvidence=true;kit.proofGroup=proofGroup}
    const response=await fetch('/api/squire/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},
     body:JSON.stringify({hash,kit,squire,strategy,points,targets,pobKey})});
    if(!response.ok)throw Error('试算请求失败，请刷新手记并核对输入长度。');
    const data=await response.json();
    if(!still())return;
    if(pobKey!==proof())throw Error('试穿过程中附加的 PoB2 试算已变化，请重试。');
    if(data.error)throw Error(data.error);
    if(data.proofGroup){kit.requiresEvidence=true;kit.proofGroup=data.proofGroup}
    out.innerHTML=result(data);
    if(keep)remember(squire,kit);
    msg.textContent=keep?'已保存到当前档案。生成新建议时 AI 会收到本机重算的组合摘要。':'预览完成，本次未保存。'
   }catch(e){if(still())msg.textContent=e.message}
  }
  $('#jointRun').onclick=()=>compare(false);
  $('#jointSave').onclick=()=>compare(true);
  $('#jointForget').onclick=()=>{clear();if(saved.squire){delete saved.squire.kit;delete saved.squire.kitStamp;save()}
   msg.textContent='已移除本机保存的联合试穿数据，保留普通校准。'};
  return {reset(removed){clear();msg.textContent=removed?'普通校准已保存，AI 将不再使用旧组合。':'输入已变更，请重新试算。AI 只读取已保存的组合。'}}
 }
 return {panel,init,result,snapshots,growth}
})();

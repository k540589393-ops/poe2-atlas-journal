'use strict';
const squireUI=(()=>{
 const enabled=()=>online&&P.skills?.some(s=>s.name==='召唤侍从'&&s.supports.includes('旋风击'));
 const stateKey=()=>[hash,saved.strategy?.weaponSet||'auto'].join('/');
 const route=()=>{
  const view=document.getElementById('growthView'),pick=view?.verifiedRoute;
  return pick&&pick.stamp===stateKey()?structuredClone(pick):null
 };
 const input=()=>enabled()&&saved.squire?.stamp===stateKey()?saved.squire.data:undefined;
 const kitStamp=()=>JSON.stringify([stateKey(),saved.strategy,saved.price,pointCounts()]);
 const kit=()=>input()&&saved.squire.kitStamp===kitStamp()?saved.squire.kit:undefined;
 const fmt=v=>v==null?'未核实':v.join(' / ')+'%';
 const signed=n=>n>0?'+'+n:String(n);
 const names={minionDamage:'召唤伤害',minionSpeed:'召唤攻速',minionCrit:'召唤暴击率提高',allyDamage:'友军伤害',allySpeed:'友军攻速',allyCrit:'友军暴击率提高',allyFlat:'友军攻击平均点伤'};
 const metrics=out=>Object.entries(names).map(([k,label])=>`<div><small>${label}</small><strong>${out.before[k]}${out.delta[k]?' → '+out.after[k]:''}${k==='allyFlat'?'':'%'}</strong></div>`).join('');
 function scenes(s){
  if(!s)return '';
  const e=s.settings,k=s.skill,w=s.coverage;
  return `<section class="sqProof"><h3>异界环境试算 · 火 / 冰 / 电</h3>
  <p>额外减抗 ${e.penalty} 个百分点，抗性上限降低 ${e.maxPenalty} 个百分点。每种元素单独承受 ${e.hit} 点伤害。</p>
  <div class="sqScroll"><table><thead><tr><th>场景</th><th>生效抗性</th><th>过抗性后伤害</th></tr></thead><tbody>
  ${s.stages.map(x=>'<tr><td>'+cleanText(x.label)+'</td><td>'+fmt(x.effective)+'</td><td>'+x.taken.join(' / ')+'</td></tr>').join('')}</tbody></table></div>
  <p>${k.base?'旋风击 '+k.level+' 级，基础攻击伤害倍率 '+k.base+'%。'+(k.goal!==k.level?'试算 '+k.goal+' 级为 '+k.projected+'%，仅倍率变化 '+signed(k.gainPct)+'%。':''):''}过去 8 秒假设使用 ${k.recent} 种不同技能，对应总增 ${k.morePct}%。</p>
  ${s.attack.length?'<div class="sqScroll"><table><thead><tr><th>侍从位置</th><th>同杖攻击指数</th><th>换装</th><th>含等级变化</th></tr></thead><tbody>'+s.attack.map(x=>'<tr><td>'+cleanText(x.label)+'</td><td>'+x.before+' → '+x.after+'</td><td>'+signed(x.changePct)+'%</td><td>'+(x.withLevelPct==null?'待核':signed(x.withLevelPct)+'%')+'</td></tr>').join('')+'</tbody></table></div>':''}
  ${w?.ok?'<p><b>仅换装 · 站位变化范围 '+signed(w.minPct)+'% 至 '+signed(w.maxPct)+'%</b>　'+(w.weightedPct==null?'未填站位时间，未计算加权收益。':'按 '+w.weights.join(' / ')+' 的时间占比，攻击指数 '+w.before+' → '+w.after+'，变化 '+signed(w.weightedPct)+'%。')+'</p>':''}
  <p>${s.cautions.map(cleanText).join(' ')}</p><small>${cleanText(s.scope)}</small></section>`
 }
 function detail({resist:r,output:o,simulation}){
  const v=o.estimate,miss=r.gap.some(Boolean),delta=Object.keys(names).filter(k=>o.delta[k]).map(k=>names[k]+' '+signed(o.delta[k])+(k==='allyFlat'?'':'%'));
  return `<div class="sqReview"><b>${cleanText(r.source)}　${fmt(r.total)}</b>
   <p>${miss?'火 / 冰 / 电缺口 '+fmt(r.gap):'高于目标 '+fmt(r.excess)} · ${r.capConfirmed?'自定上限':'估算上限'} ${fmt(r.caps)}</p>${scenes(simulation)}
   ${r.neutralAfter?'<p>未计旗帜的装备基线 '+fmt(r.neutralAfter)+'</p>':''}${!r.confirmed?'<p>估算值需核对异界面板，不代表实测满抗。</p>':''}
   <p>${delta.join('　')||'已识别的侍从攻击词缀无变化'}</p>
   ${v.ok?`<b>同杖攻击指数变化 · 在场 ${signed(v.inside.gainPct)}%　离场 ${signed(v.outside.gainPct)}%</b>`:'<b>只比较词缀，未算实战总 DPS</b>'}
   <p>${o.weaker?'已识别的输出词缀只有损失，建议保留现装。':o.mixed?'输出有得有失，请结合侍从节杖与实际覆盖率验证。':''}</p>
   <details><summary>计算条件和未计入项</summary><p>${v.limits.map(cleanText).join(' ')}</p>
    <p>${[...new Set([...o.before.ignored,...o.after.ignored])].map(cleanText).join(' · ')}</p></details></div>`
 }
 function ownerView(a){
  if(!a)return '';
  const h=a.spirit,esc=cleanText,number=x=>x??'待核';
  const labels={blocked:'保留现装',pending:'有条件待核',conditional:'通过已核条件'};
  const skills=a.skills.map(x=>esc(x.name)+' '+number(x.from)+' → '+number(x.to)+' 级 · '+
   ({same:'保留',changed:'等级变化',unknown:'来源待核',lost:'失去',added:'新增'})[x.status]);
  const attack=a.attack;
  return `<section class="sqProof" id="sqOwnerResult"><h3>本体权杖 · ${labels[a.state]}</h3>
   <p>权杖精魂 ${number(h.printed)} → ${h.candidate}　换后上限 ${number(h.ceiling)}　${h.left==null?'剩余精魂待测':h.left<0?'还缺 '+(-h.left)+' 精魂':'原开关不变时预计剩余 '+h.left+' 精魂'}</p>
   <p>${skills.join('　')||'未确认授予技能'}　插槽 ${number(a.sockets)}　装备在场范围提高 ${a.presence.join('% → ')}%</p>
   ${a.order?'<p>按属性需求可依次替换　'+a.order.map(k=>esc(slots[k]||k)).join(' → ')+'</p>':''}
   ${attack&&attack.outcome!=='unknown'?'<p>同节杖旋风击指数变化　'+signed(attack.low)+'% 至 '+signed(attack.high)+'%　'+(attack.byTime?'已按站位时间加权':'比较四种站位')+'。未算风雷钟与敌人减伤。</p>':''}
   ${a.blocked.map(x=>'<p><b>'+esc(x)+'</b></p>').join('')}
   ${a.unknown.map(x=>'<p>'+esc(x)+'</p>').join('')}
   <small>${a.warnings.map(esc).join(' ')} 试算未查库存、标价或购买。</small></section>`
 }
 function foundationView(d){
  const {tree:t,basis:b,resistance:r}=d,flag=t.banner,sp=b.spirit,esc=cleanText;
  const ally=d.companion,stats=v=>v?[v.str,v.dex,v.int].join(' / '):'待核实';
  const lines=a=>a.map(esc).join('、');
  const pct=v=>v==null?'待核对':v+'%';
  const p=flag.effects||{},l=b.ledger,q=t.campaign;
  const foot=b.jewels.items.map(j=>'<p><b>'+esc(j.name)+'</b>　'+lines(j.mods)+(j.notables?.length?'<br>覆盖 '+lines(j.notables):'')+'</p>').join('');
  return '<div class="sqProof"><b>'+ (r.permanent?'溃灭之阵 · 不灭传承 '+(sp.legacyLevel||'未知')+' 级 · 按常驻试算':'未计常驻战旗')+'</b>'+
   (r.permanent?'<p>'+lines(sp.flags)+'。传承光环强度 '+pct(flag.more)+'，已识别增幅 '+pct(flag.increased)+'。'+(flag.perBanner!=null?'领袖英姿每旗 '+flag.perBanner+'%，逐旗向下取整合计 '+flag.floorPerBannerTotal+'%。':'')+'</p>'+
   '<p>战旗攻击伤害总增 '+pct(p.attackDamageMore)+'，攻速提高 '+pct(p.attackSpeed)+'。恐怖战旗元素抗性上限增量 '+pct(p.maxEleRes)+'，均为取整前估算。</p>':'')+
   '<p>'+({verified:'胸甲与授予技能已对上',inferred:'授予来源待核',absent:'未见不灭传承',conflict:'授予关系冲突'})[sp.source]+'。传承内旗帜基础保留 '+sp.flagBase+'，辅助标注 '+sp.extra+'。开旗剩余 '+(sp.measured?.on??'待测')+'，关旗剩余 '+(sp.measured?.off??'待测')+'，实测占用 '+(sp.measured?.reserved??'待测')+'。</p>'+
   (sp.sceptre?.printed!=null?'<p>本体权杖精魂 '+sp.sceptre.printed+'　'+(sp.sceptre.minimum==null?'缺可靠的开旗余量，搜索先保留现有精魂。':'原开关与授予技能不变时至少需 '+sp.sceptre.minimum+'，市集从 '+sp.sceptre.searchMin+' 精魂起搜。')+'</p>':'')+'</div>'+
   (sp.reference?'<details><summary>PoB2 0.28.0 合成对照 · 传承组 '+sp.reference.reserved+' 精魂'+(sp.reference.delta==null?' · 现装待测':' · 实测差值 '+signed(sp.reference.delta))+'</summary>'+
    '<p>三旗基础 '+sp.flagBase+'，强控按旗额外保留 '+sp.reference.extra.join(' + ')+'。'+(sp.reference.unknownQuality.length?lines(sp.reference.unknownQuality)+'品质未回传，样本按 0。':'')+'</p><small>'+esc(sp.reference.scope)+'</small></details>':'')+
   (sp.details.length?'<details><summary>每面旗的保留效能与基础半径</summary>'+sp.details.map(g=>'<p>'+esc(g.name)+'　'+(g.level??'待核')+' 级　普通品质保留效能 '+pct(g.efficiencyPct)+'　基础半径 '+(g.rawRadiusM==null?'待核':g.rawRadiusM+' 米')+'</p>').join('')+
    '<small>半径尚未计入传承和范围修正。各旗的品质不直接相加，侍从能否吃到战旗还要看站位。</small></details>':'')+
   (d.calibration?.prediction?'<p>现装常驻总抗估算 '+fmt(d.calibration.prediction)+(d.calibration.delta?'　实测 '+fmt(d.calibration.observed)+'　实测减估算 '+d.calibration.delta.map(signed).join(' / ')+' 个百分点。':'　等待实测对照。')+'</p>':'')+
   (d.hitGoals?.rows?.length?staffUI.goalsView(d.hitGoals):'')+
   (ally?'<details><summary>侍从 '+(ally.level??'未知')+' 级 · '+(d.trial.length?'试穿后':'当前')+'已知力敏智 '+stats(ally.known)+'</summary>'+
    '<p>每项基础 '+(ally.base??'待核实')+'　品质每项 '+(ally.qualityBonus??'待核实')+'（'+esc(ally.qualitySource)+'）　继承力量 '+(ally.inheritedStr??'待核实')+'</p>'+
    '<p>镶嵌技能提供 '+stats(ally.fromGems)+'。'+ally.gems.map(g=>esc(g.name)+' '+(g.bonus==null?'需求待核':g.keys.map(k=>({str:'力量',dex:'敏捷',int:'智慧'})[k]+' +'+g.bonus).join('、'))).join('　')+'</p>'+
    (ally.checks||[]).map(x=>'<p>'+esc(x.name)+'　侍从属性需求 '+Object.entries(x.needs).map(([k,n])=>({str:'力量',dex:'敏捷',int:'智慧'})[k]+' '+n).join(' / ')+
     (x.covered===true?'　已知小计覆盖':x.covered===false?'　小计不足，需核对侍从自身装备':'　资料不全')+'</p>').join('')+
    '<p>'+ally.notes.map(esc).join(' ')+'</p></details>':'')+
   '<details><summary>国服规则与来源核对 · 现装精魂 '+l.spiritKnown+' / '+sp.ceiling+' · 剧情奖励 '+q.rows.length+'</summary>'+
   '<p>精魂来源　剧情 '+(q.sum.spirit||0)+'　'+l.gear.filter(x=>x.spirit).map(x=>esc(slots[x.slot]||x.slot)+' '+x.spirit).join('　')+'。'+(l.spiritGap?'待解释差额 '+signed(l.spiritGap):'已与分享上限对齐')+'。</p>'+
   '<p>固定火 / 冰 / 电抗性　装备 '+fmt(l.gearRes)+'　剧情 '+fmt(l.storyRes)+'。分项仅供追溯，不再加到导入面板。</p>'+
   l.purity.map(x=>'<p>'+esc(slots[x.slot]||x.slot)+'授予 '+x.level+' 级'+esc(x.name)+'，基础 +'+x.base+'%。换武器需重新核对。</p>').join('')+
   '<p>已识别力 / 敏 / 智增幅 '+fmt([d.rates.str,d.rates.dex,d.rates.int])+'，对固定数值净变化向下取整。'+(l.squireBase?'侍从技能每项基础属性 +'+l.squireBase+'，镶嵌与装备另算。':'')+'</p>'+
   '<p>剧情记录　'+lines(q.rows.map(x=>x.name+(x.id?'':'（分支待确认）')))+'。</p>'+
   '<p>本版按国服 1.0 客户端静态表与 PoB2 0.26.0 校对。每次计算只读取当前快照，不实时连接游戏。</p></details>'+
   '<details><summary>现装授予技能、镶嵌物与全部技能组</summary>'+
   b.sources.map(g=>'<p><b>'+esc(slots[g.slot]||g.slot)+' · '+esc(g.name)+'</b>　'+lines([...g.grants,...g.runes])+'</p>').join('')+
   b.groups.map(g=>'<p><b>'+esc(g.name)+' '+esc(g.level||'')+'</b>　'+(g.source?esc(slots[g.source]||g.source)+'授予　':'')+(g.reservation?'基础保留 '+g.reservation+'　':'')+g.linked.map(x=>esc(x.name)+(x.level?' '+x.level+'级':'')+(x.quality!=null?' '+x.quality+'%品':'')).join(' · ')+'</p>').join('')+
   '<p>辅助红 / 绿 / 蓝 '+[b.counts.str,b.counts.dex,b.counts.int].join(' / ')+'，未分类 '+b.counts.unknown+'。嵌入的主动技能不计入颜色。</p></details>'+
   '<details><summary>天赋 '+t.nodeCount+' · 涂油 '+(lines(t.anoints)||'未核实')+' · 珠宝 '+(b.jewels.known?b.jewels.items.length:'未核实')+'</summary>'+
   '<p>顽强的战友传递力量 '+(t.companionStrength??'未核实')+'，未换算伤害。天赋在场范围提高 '+t.presence+'%，装备提高 '+t.gearPresence+'%。</p>'+
   '<p>天赋及已计入的范围珠宝提供伙伴与召唤伤害提高 '+t.mods.minionDamage+'%，攻速提高 '+t.mods.minionSpeed+'%，暴击率提高 '+t.mods.minionCrit+'%，在场友军伤害提高 '+t.mods.allyDamage+'%。</p>'+
   '<p>额外冰霜 '+t.extraCold+'%，额外混沌 '+t.extraChaos+'%，独立于伤害提高。</p>'+
   '<p>节点选择 '+(lines(t.overrides.map(x=>x.name))||'未见')+'。未映射 '+t.unknown.length+' 项。</p>'+
   foot+[...b.jewels.notes,...t.limits].map(n=>'<p>'+esc(n)+'</p>').join('')+
   '<details><summary>天赋逐条依据</summary>'+t.contributions.map(x=>'<p>'+esc(x.name)+'　'+esc(x.stat)+'</p>').join('')+'</details></details>'
 }
 function panel(){
  if(!enabled())return '';
  const a=input()||{},esc=cleanText;
  const triple=(k,label)=>`<fieldset class="sqTriple"><legend>${label}</legend>${['火','冰','电'].map((l,i)=>`<label>${l}<input type="number" name="${k}${i}" value="${esc(a[k]?.[i]??'')}" min="${k==='caps'?75:-200}" max="${k==='caps'?90:2000}" placeholder="${k==='caps'?'75':'待测'}"></label>`).join('')}</fieldset>`;
  const weapon=[['dps','节杖总秒伤'],['aps','每秒攻击次数'],['crit','暴击率 %']].map(([k,label])=>`<label>${label}<input type="number" name="${k}" value="${esc(a.weapon?.[k]??'')}" step="any" min="0"></label>`).join('');
  return `<section class="panel content sqPanel"><div class="head"><h2>旋风击 · 骑士侍从</h2><a class="more" href="https://docs.qq.com/doc/DWlVoeVNLa09UcFln" target="_blank" rel="noopener noreferrer">原攻略第三部分 ↗</a></div>
   <div id="sqNow"></div>
   <form id="sqForm">
   <details class="bellLab" id="growthPanel"><summary>先看天赋和技能 · 不换装备</summary>
    <p>沿现有天赋找最多六个普通点，包含过路点和可核实的核心天赋。填写剩余点数后可指定路线，在联合试穿或下方 PoB2 试算里复核。</p>
    <div class="sqGrid">
     <label>剩余普通天赋点<input type="number" name="growthPoints" min="0" max="150" placeholder="未知留空" value="${esc(a.growth?.available??'')}"></label>
     <label>旋风击额外有效等级<input type="number" name="growthStrike" min="0" max="5" placeholder="0" value="${esc(a.growth?.whirling??'')}"></label>
     <label>风雷钟额外有效等级<input type="number" name="growthWave" min="0" max="5" placeholder="0" value="${esc(a.growth?.bell??'')}"></label>
    </div>
    <p>额外等级只填装备候选之外的变化。不要重复填杖上的技能等级。想计入敌人防御和回放，请在下方填现用节杖、手套及战斗条件。</p>
    <button class="gold" type="button" id="growthRun">比较天赋与技能</button>
    <button type="button" class="more" id="growthAuto">恢复自动选路</button>
    <div id="growthView" aria-live="polite"></div>
   </details>
   <details><summary>校准异界抗性与侍从节杖${a.neutral?' · 已记录无旗面板':''}</summary>
   <p>同一武器组、无减抗词缀的异界，填未触发咒符时括号里的总抗。每行填三项或全部留空。有常驻实测时直接用，只有无旗总抗时按不灭传承与天赋试算。</p>
   <div class="sqGrid">${triple('neutral','未计旗帜 · 火冰电')+triple('map','常驻战旗 · 火冰电')+triple('caps','常驻抗性上限')}</div>
   <button type="button" class="more" id="sqCopy">分享值填入无旗栏</button>
   <button type="button" class="more" id="sqMap">分享值已含常驻战旗</button>
   <p><label><input type="checkbox" name="disableFlags" ${a.disableFlags?'checked':''}> 不启用不灭传承，按无旗状态试算</label></p>
   <div class="sqGrid"><label>开旗后剩余精魂<input type="number" name="freeSpirit" min="0" max="${P.spirit}" value="${esc(a.freeSpirit??'')}" placeholder="可留空"></label><label>关旗后剩余精魂<input type="number" name="freeWithoutFlags" min="0" max="${P.spirit}" value="${esc(a.freeWithoutFlags??'')}" placeholder="可留空"></label></div>
   <small>在安全区域保持同一武器组和其他技能开关，只切换不灭传承。填两次剩余精魂即可测出实际占用。试算无旗状态时清空这两栏。</small>
   <p>只在确认当前镶嵌和侍从手套后计算同杖攻击指数。本体权杖单独计算，不能填在这里。</p>
   <div class="sqGrid">${weapon}<label>手套暴击率提高 %<input type="number" min="20" max="30" name="gloveCrit" placeholder="按 20 试算" value="${esc(a.gloveCrit??'')}"></label></div>
   <label><input name="maligaro" type="checkbox" ${a.maligaro?'checked':''}> 侍从已装备马雷格罗的玫红手套</label>
   <div class="sqGrid"><label>召唤侍从本身的普通品质 %<input type="number" name="sqQuality" min="0" max="100" value="${esc(a.quality??'')}" placeholder="留空沿用分享值"></label></div>
   </details>
   <details><summary>模拟环境 · 地图、技能与伤害</summary>
   <p>可用同一套装备反复试算。减抗填本次额外减少的百分点，别重复填已经反映在面板上的惩罚。技能等级留空则沿用现装。</p>
   <div class="sqGrid">${[['penalty','额外降低三抗',100,0],['maxPenalty','降低三抗上限',30,0],['hit','单次元素伤害',10000000,1000],['recent','过去 8 秒侍从用过几种技能',2,0],['whirling','试算旋风击等级',40,'']].map(([key,label,max,def])=>'<label>'+label+'<input type="number" name="'+key+'" min="0" max="'+max+'" value="'+esc(a.environment?.[key]??def)+'"></label>').join('')}</div>
   <p>侍从在各种位置的输出时间占比，合计 100%。没有实测可以全部留空。填写后，市集联查将排除加权攻击指数降低的组合。</p>
   <div class="sqGrid">${['在场且有战旗','仅在场','仅有战旗','两者都没有'].map((label,i)=>'<label>'+label+' %<input type="number" name="weight'+i+'" min="0" max="100" value="'+esc(a.environment?.weights?.[i]??'')+'"></label>').join('')}</div></details>
   <details><summary>本体权杖 · 精魂、净化与侍从输出${a.sceptre?' · 已有候选':''}</summary>
    <p>在游戏中对本体候选权杖按 Ctrl+C，粘贴完整物品。侍从的节杖填在下一栏。可再加三个部位的词缀，权杖只填一次。</p>
    <label>候选权杖全文<textarea name="sceptre" rows="6" maxlength="8192" placeholder="物品类别: 权杖" spellcheck="false">${esc(a.sceptre||'')}</textarea></label>
    <button type="button" class="more" id="sqPreview">试穿并检查启动条件</button>
    <p>预览不保存。点下方「保存校准并试算」后，本机保存权杖原文。AI 只接收单换权杖的核算摘要，其他试穿部位和市集联查另算。</p>
    <div id="sqOwner" aria-live="polite"></div>
   </details>
   ${staffUI.panel(a.staff)}
   ${jointUI.panel(kit())}
   ${squireCombatUI.panel(a.combat)}
   <details><summary>整套试穿 · 粘贴候选装备词缀</summary>
    <p>每行一条有效词缀，含保留符文。等级与属性需求填在单独一栏，不填则只校验保留件。空白部位沿用现装。带精魂或友军词缀的权杖仅供手动查价试穿，多件联查会保护此类权杖。</p>
    <div id="sqTrial" class="sqGrid"></div></details>
   <details><summary>按原攻略查国服市集</summary><p>每种通货独立上限，未填不查。崇高石另受本机单件和总预算约束。仅节杖供侍从使用，已购时无需勾选。</p>
   <div class="sqGrid">${['divine','chaos','exalted'].map(k=>`<label>${coinNames[k]}<input name="${k}" type="number" min="0" max="99999" placeholder="不查"></label>`).join('')}</div>
   <label><input name="staff" type="checkbox"> 同时检索侍从节杖</label></details>
   <button class="gold" type="submit">保存校准并试算</button> <a class="more" href="#market">多件联查</a>
   <p id="sqStatus" role="status"></p></form><div id="sqResult"></div></section>`
 }
 function init(){
  const form=$('#sqForm');if(!form)return;
  const status=$('#sqStatus'),stamp=stateKey(),info=$('#sqResult'),el=form.elements;
  let turn=0,mapFromShare=input()?.mapFromShare===true;
  let growthPath=input()?.growth?.path,resetGrowthPath=false;
  const growthView=$('#growthView');
  for(let i=0;i<3;i++)el['map'+i].addEventListener('input',()=>{mapFromShare=false});
  const val=k=>el[k].value===''?undefined:Number(el[k].value);
  function config(){
   const a={disableFlags:el.disableFlags.checked,maligaro:el.maligaro.checked,gloveCrit:val('gloveCrit'),quality:val('sqQuality')};
   a.mapFromShare=mapFromShare;
   a.freeSpirit=val('freeSpirit');a.freeWithoutFlags=val('freeWithoutFlags');
   a.combat=squireCombatUI.config(el,val);
   a.growth={available:val('growthPoints'),whirling:val('growthStrike'),bell:val('growthWave'),path:growthPath};
   a.staff=staffUI.config(el,val);
   if(el.sceptre.value.trim())a.sceptre=el.sceptre.value.trim();
   a.environment=Object.fromEntries(['penalty','maxPenalty','hit','recent','whirling'].map(k=>[k,val(k)]));
   const weights=[0,1,2,3].map(i=>val('weight'+i));
   if(weights.some(x=>x!==undefined)){
    if(!weights.every(Number.isInteger)||weights.reduce((a,b)=>a+b,0)!==100)throw Error('请填齐四个站位时间百分比，合计须为 100%，或全部留空。');
    a.environment.weights=weights
   }
   for(const k of ['neutral','map','caps']){
    const v=[0,1,2].map(i=>val(k+i));
    if(v.some(n=>n!=null))a[k]=v
   }
   const w={dps:val('dps'),aps:val('aps'),crit:val('crit')};
   if(!a.staff?.current&&Object.values(w).some(n=>n!=null)){
    if(Object.values(w).some(n=>n==null))throw Error('请完整填写三项节杖数据。');
    a.weapon=w
   }
   return a
  }
  for(const [id,mode] of [['#sqCopy','neutral'],['#sqMap','map']])$(id).onclick=()=>{
   P.res.slice(0,3).forEach((n,i)=>{el[mode+i].value=n;el[(mode==='map'?'neutral':'map')+i].value=''});
   mapFromShare=mode==='map';el.disableFlags.checked=false;form.oninput()
  };
  const bellView=$('#bellView'),staff=staffUI.init(form,config,stateKey);
  const joint=jointUI.init(form,config,kitStamp,(data,basket)=>{
   saved.squire={stamp,data,kitStamp:kitStamp(),kit:basket};save();
   if($('#liveForm'))$('#liveForm').dispatchEvent(new Event('input'));
  });
  function resetLog(){
   for(const name of ['bellEvents','avgstrike','avgimpact','avgwave'])el[name].value='';
   el.durationMs.value=8000;form.oninput()
  }
  $('#bellClear').onclick=resetLog;
  $('#bellExample').onclick=()=>{
   if(el.bellEvents.value.trim()||['avgstrike','avgimpact','avgwave'].some(k=>el[k].value!=='')){
    bellView.textContent='已有输入。请先保留自己的记录，再点清空记录和均伤。';return
   }
   resetLog();el.bellEvents.value=squireCombatUI.example;
   bellView.textContent='已填入合成示例，仅用于查看触发顺序。'
  };
  $('#bellRun').onclick=async()=>{
   const current=++turn;
   bellView.textContent='正在回放…';
   try{
    const response=await fetch('/api/squire/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},
     body:JSON.stringify({hash,squire:config(),strategy:saved.strategy})});
    const d=await response.json();
    if(current!==turn||!form.isConnected||stamp!==stateKey())return;
    if(d.error)throw Error(d.error);
    bellView.innerHTML=squireCombatUI.view(d.combat);
    status.textContent='战斗回放完成。此次预览未保存，AI 仍使用原校准。'
   }catch(e){if(turn===current)bellView.textContent=e.message}
  };
  async function run(submit,preview=false,development=false){
   resetGrowthPath=false;
   growthView.verifiedRoute=null;
   const current=++turn;
   const owner=$('#sqOwner');
   owner.textContent=preview?'正在试穿…':'';
   status.textContent='正在核对本体和侍从…';info.replaceChildren();
   try{
    const squire=submit||preview||development?config():input(),wallet=Object.fromEntries(['divine','chaos','exalted'].filter(k=>val(k)!=null).map(k=>[k,val(k)]));
    if(preview&&!squire.sceptre)throw Error('请先粘贴候选权杖全文。');
    if(submit&&squire.combat?.replay?.log===squireCombatUI.example){
     throw Error('合成示例只供本机预览。请先点「清空记录和均伤」或换成自己的记录，再保存校准。')
    }
    const trial=development?[]:Array.from(form.querySelectorAll('#sqTrial textarea')).filter(t=>t.value.trim()).map(t=>({slot:t.name,req:el['req'+t.name].value.trim(),mods:t.value.trim().split(/\r?\n/).map(m=>m.trim()).filter(Boolean)}));
    const response=await fetch('/api/squire/'+identity,{method:'POST',headers:{...linkHeaders,'Content-Type':'application/json'},body:JSON.stringify({hash,squire,trial,wallet:Object.keys(wallet).length?wallet:undefined,includeStaff:el.staff.checked,league:league(),strategy:saved.strategy,targets:{price:saved.price||10}})});
    const d=await response.json();
    if(current!==turn||!form.isConnected||stamp!==stateKey())return;
    if(d.error)throw Error(d.error);
    if(!response.ok)throw Error('侍从计算接口不可用，请检查手记版本。');
    if(!form.growthDraft||submit||preview||development){
     growthView.innerHTML=jointUI.growth(d.growth);
     if(d.growth?.selectedPath)growthView.verifiedRoute={stamp,available:d.growth.settings.available,ids:d.growth.selectedPath};
    }
    owner.innerHTML=ownerView(d.sceptre);
    if(submit){
     if(squire.staff&&d.staff){
      squire.staff.budget=d.staff.budget;
      for(const k of Object.keys(coinNames))el['staffCap_'+k].value=d.staff.budget[k]??''
     }
     saved.squire={stamp,data:squire};save();joint.reset(true);
     if($('#liveForm'))$('#liveForm').dispatchEvent(new Event('input'));
    }
    const show=a=>a.map(g=>cleanText(g.name)+(g.seen?(g.level?' '+g.level+'级'+(g.quality!=null?' / '+g.quality+'%品':' / 品质未回传'):''):' · 未见')).join('　');
    $('#sqNow').innerHTML=`<p>本体武器组 ${d.set==='auto'?'待确认':d.set}　精魂上限 ${d.spirit}　${d.copy?'卡兰德之触已按双份计算':''}</p>
    <p>${show(d.skills)}</p><p>${show(d.flags)}</p>
    <p>领袖英姿 ${d.leader==null?'待核':d.leader?'已点':'未见'}　宝石爱好者 ${d.gemFan==null?'待核':d.gemFan?'已点':'未见'}</p>
    ${foundationView(d)}<h3>装备提供的侍从输出词缀</h3>
    <div class="sqStats">${metrics(d.output)}</div><p>${cleanText(d.resistance.source)}　火冰电 ${fmt(d.resistance.baseline)}　混沌 ${P.res[3]}%</p>
    <details><summary>核对原攻略与技能来源</summary>${d.notes.map(n=>'<p>'+cleanText(n)+'</p>').join('')}</details>`;
    if(!$('#sqTrial').children.length){
     $('#sqTrial').innerHTML=['Ring','Ring2','Belt','Gloves','Boots',d.set==='1'?'Weapon':d.set==='2'?'Weapon2':null].filter(k=>k&&!d.locked.includes(k)).map(k=>`<div><label>${cleanText(slots[k])}<textarea rows="4" name="${k}" placeholder="填写完整词缀"></textarea></label><label>穿戴需求<input type="text" maxlength="300" name="req${k}" placeholder="等级 70，力量 50"></label></div>`).join('')
    }
    let s=detail({resist:d.resistance,output:d.output,simulation:d.simulation});
    if(trial.length)s+=`<p>装备固定生命净变化 ${signed(d.net.life)}，换后力敏智估算 ${Object.values(d.attrs).join(' / ')}，混抗 ${d.chaosAfter}%</p>`+d.unmet.map(x=>`<p>${cleanText(slots[x.item]||x.item)} 缺 ${x.missing} ${({str:'力量',int:'智慧',dex:'敏捷',level:'等级'})[x.key]}</p>`).join('');
    if(d.queries.length)s+='<h3>按现装搜索 · 未复核在售</h3>'+d.queries.map(q=>`<p><a class="more" href="${cleanText(q.url)}" target="_blank" rel="noopener noreferrer">${cleanText(q.label)} ≤ ${q.price} ${coinUnits[q.currency]} ↗</a>　${cleanText(q.detail)}</p>`).join('');
    bellView.innerHTML=squireCombatUI.view(d.combat);
    staff.show(d.staff);
    info.innerHTML=s;
    status.textContent=submit?'校准仅用于当前装备快照与武器组。试穿词缀不发送给 AI。':preview?'预览完成，未保存。':''
   }catch(e){if(turn===current){status.textContent=e.message;owner.textContent=preview?e.message:'';if(development)$('#growthView').textContent=e.message}}
  }
  $('#sqPreview').onclick=()=>run(false,true);
  $('#growthRun').onclick=()=>run(false,false,true);
  const choose=ids=>{
   growthPath=ids;growthView.verifiedRoute=null;
   joint.reset();info.replaceChildren();growthView.textContent='按当前角色核对指定路线…';
   run(false,false,true)
  };
  $('#growthAuto').onclick=()=>choose(undefined);
  growthView.onclick=e=>{
   const ids=e.target.closest('[data-growth-path]')?.dataset.growthPath;
   if(ids)choose(ids.split(',').map(Number))
  };
  form.resetGrowthDraft=()=>{growthPath=undefined;growthView.verifiedRoute=null;form.growthDraft=true};
  form.oninput=e=>{
   growthView.verifiedRoute=null;
   if(e?.target===el.growthPoints&&growthPath){growthPath=undefined;resetGrowthPath=true}
   turn++;staff.reset();joint.reset();info.replaceChildren();$('#sqOwner').replaceChildren();
   growthView.textContent=resetGrowthPath?'剩余点数已变，已清除手选路线。请重新比较，系统会按新点数自动选路。':'输入已变更，请重新试算。';
   bellView.textContent='输入已变更，请重新试算。';status.textContent='输入已变更，请重新试算。'
  };
  form.onsubmit=e=>{e.preventDefault();run(true)};
  run(false)
 }
 return {input,kit,panel,init,detail,route}
})();

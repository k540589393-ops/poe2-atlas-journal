'use strict';
const path=require('node:path'),fs=require('node:fs');
const {isDeepStrictEqual}=require('node:util');
const {uncertain}=require('./banner-source.cjs');
const base=require('./home.cjs');
const root=path.join(base,'engines','pob28');
const current='0.28.0',previous='0.26.0';
const engine='Path of Building 2 v0.28.0 · e149e23a / MCP 3432c48c · 国服任务适配';
const check=(ok,m)=>{if(!ok)throw Object.assign(Error(m),{publicMessage:m})};
function version(v){
 check(v===undefined||v===previous||v===current,'请选择已支持的 PoB2 计算版本。');
 return v??previous
}
function available(){
 const old=fs.existsSync(path.join(base,'engines','pob26','runtime','AtlasEngine.exe'));
 let installed=false;
 try{installed=require('./tools/pob28-snapshot.cjs').status(root)}catch{}
 return {versions:[{version:previous,installed:old},{version:current,installed}],default:previous}
}
function directory(dir){
 // An explicit directory is for the installer's pre-activation smoke test.
 // Neither HTTP nor MCP accepts a path.
 if(dir&&dir!==root)return dir;
 let ready=false;
 try{ready=require('./tools/pob28-snapshot.cjs').verified(root)}catch{}
 check(ready,'PoB2 v0.28.0 未安装或文件未通过校验。请运行「安装新版计算组件.cmd」。未改用旧引擎。');
 return root
}
const options={TimeOfNeedPlayer:'紧急时刻',OverwhelmingPresencePlayer:'压迫气场',MagmaBarrierPlayer:'岩浆屏障'};
function validateOff(version,ids){
 if(ids===undefined)return;
 check(version===current&&Array.isArray(ids)&&ids.length>0&&ids.length<=3&&
  ids.every(x=>typeof x==='string'&&Object.hasOwn(options,x))&&new Set(ids).size===ids.length,
  '精魂开关需选用 0.28.0 及支持的独立技能，每项最多一次。');
 return ids.map(id=>options[id])
}
function switches(data,request){
 const ids=data.disabledAuras;
 if(!validateOff(data.engineVersion,ids))return;
 const rows=tags(request.xml);
 const main=Number(attr(request.xml.match(/<Build\s[^>]*>/)?.[0],'mainSocketGroup'));
 check((request.xml.match(/<SkillSet\s/g)||[]).length<=1&&!/removed="true"|mainSkillIndex=/.test(request.xml)&&main>0,'精魂开关需要单一技能配置。');
 for(const id of ids){
  const hit=rows.filter(m=>head(m)===id),m=hit[0];
  check(hit.length===1&&!attr(m[1],'source')&&!attr(m[1],'slot')&&attr(m[1],'enabled')==='true'&&
   rows.indexOf(m)!==main-1&&rows.every(x=>x===m||!activeGems(x).some(g=>attr(g,'skillId')===id)),
   '无法单独关闭「'+options[id]+'」，请核对主技能、授予来源和重复技能组。')
 }
 request.disabledAuras=ids
}
function adapt(request,profile){
 check(!request.baseline.length,'新版通过任务天赋计算奖励。请清除旧版奖励选择，再切换到 v0.28.0。');
 request.probe=[];
 if(request.disabledAuras){
  for(const m of tags(request.xml).reverse()){
   if(!request.disabledAuras.includes(head(m)))continue;
   request.xml=request.xml.slice(0,m.index)+m[1].replace(' enabled="true"',' enabled="false"')+request.xml.slice(m.index+m[1].length)
  }
 }
 if(!profile)return null;
 const {xml,diagnostics}=require('./pob28-quests.cjs').prepareQuests(request.xml,profile);
 request.xml=xml;
 return diagnostics
}
function validate(response,quests){
 const err=response?.error;
 check(err!=='reward28','新版只接受原生任务节点。请重新生成 WeGame 构筑或使用新版 PoB2 导出的配置。');
 check(err!=='tree28','引擎没有保留所有已确认的任务节点和选项。已停止比较。');
 if(!response?.ok||!quests)return;
 const read=response.result?.questNodes;
 const actual=Array.isArray(read)?read:read&&typeof read==='object'&&!Object.keys(read).length?[]:null;
 check(actual&&isDeepStrictEqual(actual,quests.expected),'任务回读和角色确认的任务选择不一致，已停止比较。')
}
const tags=xml=>[...xml.matchAll(/(<Skill\s[^>]*>)([\s\S]*?)<\/Skill>/g)].filter(m=>!/\bremoved="true"/.test(m[1]));
const attr=(tag,key)=>tag?.match(new RegExp('\\s'+key+'="([^"]*)"'))?.[1];
const activeGems=m=>(m?.[2].match(/<Gem\s[^>]*>/g)||[]).filter(tag=>attr(tag,'enabled')!=='false');
const head=m=>attr(activeGems(m)[0],'skillId');
// Equipment and ascendancy grants can remove a disabled placeholder on
// import. Permit renumbering only if there is a unique matching active skill.
function matchGroup(request,scene,list){
 const requested=request.group||Number(attr(request.xml.match(/<Build\s[^>]*>/)?.[0],'mainSocketGroup'));
 if(!requested)return scene.group;
 const groups=tags(request.xml),selected=groups[requested-1];
 const id=head(selected);
 const actual=list?.groups?.find(g=>g.index===scene.group);
 const active=g=>g.enabled&&g.gems?.find(a=>a.enabled)?.skillId;
 const changed=requested!==scene.group;
 check(list?.mainSocketGroup===scene.group&&actual?.enabled,'引擎未保留所选主技能组。');
 if(id)check(active(actual)===id,'所选组的主动技能发生了变化，已停止比较。');
 if(changed)check(id&&groups.filter(m=>attr(m[1],'enabled')==='true'&&head(m)===id).length===1&&
   list.groups.filter(g=>active(g)===id).length===1,'技能组排序发生变化，无法唯一对应所选技能。请在 PoB2 中确认主技能组。');
 return requested
}
const flagIds=['WarBannerReservationPlayer','DefianceBannerReservationPlayer','DreadBannerReservationPlayer'];
const legacy='EnduringLegacyReservationPlayer';
const names={...options,[legacy]:'不灭传承',[flagIds[0]]:'战旗',[flagIds[1]]:'抗争战旗',[flagIds[2]]:'恐怖战旗'};
function readSwitches(request,list){
 return (request.disabledAuras||[]).map(id=>{
  const hit=list?.groups?.filter(g=>g.gems?.some(gem=>gem.skillId===id));
  check(hit?.length===1&&hit[0].enabled===false,'引擎没有确认关闭「'+options[id]+'」，已停止比较。');
  return options[id]
 })
}
function spiritScene({map,boss}){
 const reserved=map.sheet.Spirit-map.freeSpirit;
 const costs=map.spiritCosts;
 if(!Array.isArray(costs)||!isDeepStrictEqual(costs,boss.spiritCosts)||
  !costs.every(x=>Number.isInteger(x.amount)&&x.amount>0&&Number.isInteger(x.group)&&typeof x.id==='string')||
  costs.reduce((n,x)=>n+x.amount,0)!==reserved)return null;
 const source=costs.filter(x=>x.id===legacy);
 if(source.length!==1||!source[0].grantedByItem||costs.some(x=>flagIds.includes(x.id)&&x.group!==source[0].group))return null;
 return {total:map.sheet.Spirit,remaining:map.freeSpirit,reserved,costs:costs.map(x=>({...x,label:names[x.id]||x.name}))}
}
// A disconnected path can be accepted by the XML reader and silently
// removed when the build is rebuilt. Start nodes and trial additions can
// appear in the export, so only require the original choices to survive.
const oil=xml=>[...xml.matchAll(/(?:^|\n)[ \t]*(?:\{enchant\})?Allocates ([^\r\n<>]{1,100})/g)].map(m=>m[1].trim());
function grants(request,result,tree){
 if(!tree?.oilLines)return;
 const source=oil(request.xml);
 const list=row=>Array.isArray(row.grantedNodes)?row.grantedNodes:[];
 const stages=[result.before,result.after].flatMap(x=>[x.map,x.boss]);
 const confirmed=list(stages[0]).filter(({id,name})=>Number.isSafeInteger(id)&&source.includes(name)&&
  stages.every(row=>list(row).some(node=>node.id===id&&node.name===name)));
 tree.granted=confirmed.map(x=>({id:x.id,name:x.name}));
 tree.unconfirmed=source.filter(name=>!confirmed.some(x=>x.name===name)).length
}
function validateTree(input,output,gear){
 const rows=(xml,tag)=>xml.match(new RegExp('<'+tag+'\\s[^>]*>','g'))||[];
 const ids=(xml,tag,key='nodes')=>(attr(rows(xml,tag)[0],key)||'').split(',').filter(Boolean);
 check(rows(input,'Spec').length===1&&rows(output,'Spec').length===1,'无法核对天赋树版本。');
 const nodes=ids(input,'Spec'),variants=rows(input,'VariantOverride'),sockets=rows(input,'Socket');
 for(const [tag,key] of [['Spec'],['WeaponSet1'],['WeaponSet2'],['AttributeOverride','strNodes'],['AttributeOverride','dexNodes'],['AttributeOverride','intNodes']]){
  const actual=new Set(ids(output,tag,key));
  check(ids(input,tag,key).every(id=>actual.has(id)),'引擎遗漏了原有天赋、武器专精或属性选择，已停止试算。')
 }
 for(const [tag,key] of [['VariantOverride','effectId'],['Socket','itemId']]){
  const actual=rows(output,tag);
  check(rows(input,tag).every(x=>actual.some(y=>attr(x,'nodeId')===attr(y,'nodeId')&&attr(x,key)===attr(y,key))),
   '引擎没有保留原有的天赋选项或珠宝孔，已停止试算。')
 }
 const amuletChanged=gear?.some(x=>x.slot==='Amulet');
 const oils=oil(input);
 if(!amuletChanged)check(oils.every(s=>oil(output).includes(s)),'原有涂油词缀在引擎中丢失，请重新核对。');
 return {retained:nodes.length,variants:variants.length,sockets:sockets.length,oilLines:amuletChanged?null:oils.length}
}
function bannerProof(xml,read){
 const input=tags(xml).filter(m=>head(m)===legacy),out=tags(read.xml);
 const current=read.list.groups;
 const index=current.findIndex(g=>g.gems?.[0]?.skillId===legacy);
 const g=current[index],tag=out[index]?.[1];
 if(input.length!==1||!g?.enabled||current.length!==out.length||
   current.filter(x=>x.gems?.[0]?.skillId===legacy).length!==1||attr(input[0][1],'enabled')!=='true')return false;
 const src=attr(tag,'source'),match=/^Item:(\d+):The Fallen Formation, Lamellar Mail$/.exec(src);
 if(!match||attr(input[0][1],'source')!==src||attr(tag,'slot')!=='Body Armour'||g.slot!=='Body Armour')return false;
 const slots=(read.xml.match(/<Slot\s[^>]*>/g)||[]).filter(x=>attr(x,'name')==='Body Armour');
 if(slots.length!==1||attr(slots[0],'itemId')!==match[1])return false;
 const item=[...read.xml.matchAll(/<Item\s+id="(\d+)">([\s\S]*?)<\/Item>/g)].find(m=>m[1]===match[1])?.[2]||'';
 if(!item.includes('The Fallen Formation')||!item.includes('Grants Skill: Level '+g.gems[0].level+' Enduring Legacy'))return false;
 const attached=g.gems.filter(x=>x.enabled&&flagIds.includes(x.skillId));
 if(!attached.length||new Set(attached.map(x=>x.skillId)).size!==attached.length||
  current.some(x=>x!==g&&x.enabled&&x.gems?.some(a=>a.enabled&&flagIds.includes(a.skillId))))return false;
 const expected=activeGems(input[0]).map(t=>[attr(t,'skillId'),Number(attr(t,'level')),Number(attr(t,'quality'))]);
 return isDeepStrictEqual(expected,g.gems.filter(x=>x.enabled).map(a=>[a.skillId,a.level,a.quality]))
}
function audit(request,response,read,profile,quests){
 if(!response.ok)return null;
 const result=response.result,scene=result.before.map;
 check(scene.tree==='1_0'&&Array.isArray(read?.list?.groups)&&typeof read.xml==='string','新版技能或天赋树 1.0 未能回读，请核对构筑版本。');
 const inputGroup=matchGroup(request,scene,read.list);
 const disabled=readSwitches(request,read.list);
 const tree=quests?validateTree(request.xml,read.xml,request.equipment):null;
 grants(request,result,tree);
 const attributes=require('./pob-actors.cjs').attributeAudit(result,read.list,quests?profile:null);
 const audit={inputGroup,engineGroup:scene.group,quests,tree,attributes,disabled,verifiedGrants:null,scenario:null};
 if(uncertain(request,profile)){
  audit.verifiedGrants=bannerProof(request.xml,read);
  const both=[result.before,result.after];
  if(audit.verifiedGrants&&both.every(s=>Number.isInteger(s.map.freeSpirit)&&s.map.freeSpirit===s.boss.freeSpirit&&
    Number.isInteger(s.map.sheet.Spirit)&&s.map.sheet.Spirit===s.boss.sheet.Spirit)){
   const scenarios=both.map(spiritScene);
   if(scenarios.every(Boolean)&&!request.equipment?.some(g=>['BodyArmour','Body Armour'].includes(g.slot)))audit.scenario=scenarios
  }
 }
 return audit
}
// PoB2 only activates the two banner resistance modifiers with bannerPlanted.
// It sets a second glory condition at the same time. Isolate the second run
// and return just resistances, never its damage or combat uptime.
function bannerRequest(request,base){
 if(!base?.verifiedGrants||!base.quests||!base.scenario||/name="bannerPlanted"/.test(request.xml)||
   (request.xml.match(/<ConfigSet\s/g)||[]).length!==1||(request.xml.match(/<\/ConfigSet>/g)||[]).length!==1)return null;
 return {...request,xml:request.xml.replace('</ConfigSet>','<Input name="bannerPlanted" boolean="true"/>\n</ConfigSet>')}
}
// A matching rounded vector is an explanation to test, never evidence
// that the share was sampled with banners enabled. Use the original only.
function bannerDifference(base,profile){
 const a=base.audit28,pair=a?.banner?.before,set=base.before?.map?.weaponSet;
 const shared=profile?.res?.slice(0,3);
 if(!a?.verifiedGrants||!pair||![1,2].includes(set)||!Array.isArray(shared)||shared.length!==3||
   !shared.every(Number.isInteger)||!pair.on.caps||isDeepStrictEqual(shared,pair.on.effective))return;
 const report={shared,engine:pair.on.effective,engineCaps:pair.on.caps,verifiedInGame:false,
  simulatedGaps:pair.on.caps.map((n,i)=>Math.max(0,n-pair.on.effective[i])),
  shareGapsAtSameCaps:pair.on.caps.map((n,i)=>Math.max(0,n-shared[i]))};
 const tree=require('./squire-passives.cjs').passiveFacts(profile,String(set));
 const b=tree.banner,count=b.linked.length;
 const explanation=['分享值与开旗模拟不同。按引擎上限，分享值还差 '+report.shareGapsAtSameCaps.join(' / ')+
  '，模拟还差 '+report.simulatedGaps.join(' / ')+' 个百分点。'];
 if(!tree.stale&&!tree.unknown.length&&count&&b.perBanner>0&&
    pair.totalGain.every(n=>n===b.floorPerBannerTotal)&&Math.round(b.perBanner)!==Math.floor(b.perBanner)){
  const nearest=Math.round(b.perBanner)*count;
  const effective=pair.off.total.map((n,i)=>Math.min(pair.on.caps[i],n+nearest));
  if(isDeepStrictEqual(shared,effective)){
   report.hypothesis={perBanner:b.perBanner,count,floor:b.floorPerBannerTotal,nearest,effective};
   explanation.push('每旗理论 '+b.perBanner+'%，逐旗截断合计 +'+b.floorPerBannerTotal+'%，若逐旗四舍五入则合计 +'+nearest+
    '%，恰好吻合分享值。实机取整和分享时的开关仍待确认。')
  }
 }
 explanation.push('先对照同一武器组、无减抗地图的开关战旗总抗和上限，暂不据此购买或覆盖符文。');
 report.note=explanation.join('');
 return report
}
function compareBanner(base,trial){
 const a=base.audit28,b=trial.audit28,keys=['FireResist','ColdResist','LightningResist'];
 check(a?.scenario&&b?.verifiedGrants&&a.inputGroup===b.inputGroup&&a.engineGroup===b.engineGroup&&
   isDeepStrictEqual(a.scenario,b.scenario)&&isDeepStrictEqual(a.disabled,b.disabled)&&isDeepStrictEqual(a.quests,b.quests)&&isDeepStrictEqual(a.tree,b.tree)&&isDeepStrictEqual(a.attributes,b.attributes),
   '两个战旗情景的装备、技能或保留不同，已停止比较。');
 function resist(x){
  const total=keys.map(k=>x.pools[k]),effective=keys.map(k=>x.sheet[k]);
  check(total.every(Number.isFinite)&&effective.every(Number.isFinite),'旗帜抗性未能完整回读。');
  const caps=keys.map(k=>x.resistCaps?.[k]);
  return {total,effective,...(caps.every(Number.isFinite)?{caps}:{})}
 }
 const pairs=['before','after'].map(stage=>{
  for(const scene of ['map','boss']){
   const x=base[stage][scene],y=trial[stage][scene];
   check(x.skillId===y.skillId&&x.group===y.group&&x.weaponSet===y.weaponSet&&x.tree===y.tree&&
    isDeepStrictEqual(resist(x),resist(base[stage].map))&&isDeepStrictEqual(resist(y),resist(trial[stage].map)),
    '战旗对照的主技能、武器组或抗性场景不一致。')
  }
  const off=resist(base[stage].map),on=resist(trial[stage].map);
  return {off,on,totalGain:on.total.map((v,i)=>v-off.total[i])}
 });
 a.banner={before:pairs[0],after:pairs[1]};
 base.limits+=' 战旗抗性另用引擎放置条件模拟。该条件还会触发近期使用荣耀技能，不计入主结果的 DPS 和承伤。总抗来自引擎，不能叠加到分享值或实测值。'
}
const elements=['fire','cold','lightning','chaos'];
const enemyScope='普通怪和标准首领是 PoB2 敌人配置，非国服实测。base 为配置原值，resist 为通用抗性（含减抗与上限，未计技能穿透）。playerHit 是本体技能非暴击命中的结算倍率，含减伤与易伤，已计入伤害，不可重复套用或转给侍从。缺项未知。';
const hitScope='PoB2 本体模拟，攻击按主手 main 与副手 off 分列。accuracy 是命中值，accuracyHitChance 是格挡前命中率，hitChance 已计敌方格挡。法术不做攻击准确判定。preEffectiveCritChance 是确认与幸运等修正前的暴击率，critChance 是命中后的有效暴击率，critMultiplier 是暴击伤害倍数。概率单位为 %。这些因素已计入伤害。不要再次相乘、推算触发频率或套给侍从。';
function playerCovered(row){
 return row.unsupported===false&&!row.unit&&!row.squireGroup&&!row.triggerUnverified&&!row.triggered&&
  !/^(?:SquireCompanionPlayer|SummonSpectrePlayer|MetaCastOn)/.test(row.skillId)&&
  [row.dps,row.averageDamage].some(x=>Number.isFinite(x)&&x>0)
}
function hitPass(raw,attack){
 const chance=n=>Number.isFinite(n)&&n>=0&&n<=100;
 if(!chance(raw?.hitChance)||!chance(raw.enemyBlockChance))return;
 const out={hitChance:raw.hitChance,enemyBlockChance:raw.enemyBlockChance};
 if(attack){
  if(!chance(raw.accuracyHitChance))return;
  out.accuracyHitChance=raw.accuracyHitChance;
  if(Number.isSafeInteger(raw.accuracy)&&raw.accuracy>=0)out.accuracy=raw.accuracy
 }
 // Cross-check the engine's post-block value. Do not reconstruct missing
 // chances or infer effective crit from accuracy: lucky rolls can follow.
 const expected=(attack?raw.accuracyHitChance:100)*(1-raw.enemyBlockChance/100);
 if(Math.abs(expected-raw.hitChance)>1e-7)return;
 if(chance(raw.critChance)){
  out.critChance=raw.critChance;
  if(chance(raw.preEffectiveCritChance))out.preEffectiveCritChance=raw.preEffectiveCritChance;
  if(raw.critChance>0&&Number.isFinite(raw.critMultiplier)&&raw.critMultiplier>=1)out.critMultiplier=raw.critMultiplier
 }
 return out
}
function playerReadback(row){
 const raw=row.playerHitStats;
 if(!raw||!playerCovered(row)||typeof row.skillId!=='string'||!row.skillId||typeof row.showAverage!=='boolean')return;
 const attack=raw.kind==='attack';
 if(attack&&raw.spell!==undefined)return;
 if(!attack&&(raw.kind!=='spell'||raw.main!==undefined||raw.off!==undefined))return;
 const out={kind:raw.kind};
 for(const hand of attack?['main','off']:['spell']){
  if(raw[hand]===undefined)continue;
  const value=hitPass(raw[hand],attack);
  if(!value)return;
  out[hand]=value
 }
 return out.main||out.off||out.spell?out:undefined
}
const damageScope='PoB2 本体主技能的直接击中，不含持续伤害。byType 是转伤和减伤后各类型对成功命中均伤 averageHit 的贡献，已按暴击率加权。averageDamage 还计入命中与格挡。双持按实际参与的手分列，整体按引擎口径取两手平均（mean）或合计（sum）。conversions 的 pct 为来源基础伤害的最终转出百分比，不能当作成伤占比。缺项不代表未转伤。不要分摊 DPS、重复乘算或套给侍从。';
const damageTypes=['physical',...elements];
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(Math.abs(a),Math.abs(b));
const positive=n=>Number.isFinite(n)&&n>0;
function conversions(table,byType){
 const list=[];
 for(const from of damageTypes){
  const line=table?.[from];
  if(!line)continue;
  if(!positive(line.base)||!Number.isFinite(line.remaining)||line.remaining<0||line.remaining>=1)return;
  let total=line.remaining;
  for(const to of damageTypes){
   const share=line[to];
   if(share===0)continue;
   if(!positive(share)||share>1||from===to||!positive(byType[to]))return;
   const pct=Math.round(share*100);
   if(!pct||!near(share,pct/100))return;
   total+=share;
   list.push({from,to,pct})
  }
  if(!near(total,1))return
 }
 if(list.length)return list
}
function damagePass(raw,hit){
 if(!positive(raw?.averageHit)||!positive(raw.averageDamage)||!Number.isFinite(hit.critChance))return;
 const byType={},crit=hit.critChance/100;
 let total=0;
 for(const key of damageTypes){
  const normal=raw.normal?.[key],critical=raw.critical?.[key];
  // Each mitigation pass is independent. In particular physical armour
  // need not reduce a critical hit by the same fraction as a normal hit.
  if(!Number.isFinite(normal)||normal<0||!Number.isFinite(critical)||critical<0)return;
  const amount=normal*(1-crit)+critical*crit;
  if(amount>0)byType[key]=amount;
  total+=amount
 }
 if(!positive(total)||!near(total,raw.averageHit)||!near(total*hit.hitChance/100,raw.averageDamage))return;
 const routes=conversions(raw.conversion,byType);
 return {averageHit:raw.averageHit,averageDamage:raw.averageDamage,byType,...(routes?{conversions:routes}:{})}
}
function damageReadback(row,hits){
 const raw=row.playerHitDamage;
 if(!hits||!raw||hits.kind!==raw.kind||!positive(raw.averageDamage))return;
 const out={kind:hits.kind,averageDamage:raw.averageDamage};
 let total=0;
 for(const key of ['main','off','spell']){
  if(!hits[key]&&raw[key]===undefined)continue;
  if(!hits[key])return;
  const pass=damagePass(raw[key],hits[key]);
  if(!pass)return;
  total+=pass.averageDamage;
  out[key]=pass
 }
 if(out.main&&out.off){
  if(!['sum','mean'].includes(raw.dualMode))return;
  out.dualMode=raw.dualMode;
  if(raw.dualMode==='mean')total/=2
 }else if(raw.dualMode!==undefined)return;
 if(!near(total,raw.averageDamage))return;
 // The engine can expose a single-use result OR CombinedDPS. Compare
 // only like units; never use the latter to scale the hit components.
 if((row.showAverage||row.skillId==='TempestBellPlayer')&&!near(total,row.averageDamage))return;
 return out
}
// Run after report() has applied ownership, trigger and damage-unit checks.
// Never carry an enemy hit multiplier through to a suppressed actor.
function enemyReadback(result){
 const enemies={};
 for(const phase of ['before','after']){
  const group={};
  for(const [scene,expected] of [['map','None'],['boss','Boss']]){
   const row=result[phase]?.[scene],raw=row?.enemyDefense;
   if(raw===undefined)continue;
   delete row.enemyDefense;
   if(row.enemy!==expected||!raw||typeof raw!=='object')continue;
   const out={};
   if(Number.isSafeInteger(raw.level)&&raw.level>0)out.level=raw.level;
   const copy=(key,fields)=>{
    const values={};
    for(const name of fields){
     const n=raw[key]?.[name];
     if(!Number.isFinite(n))continue;
     if(n<0&&(key==='playerHit'||name==='armour'||name==='evasion'))continue;
     values[name]=n
    }
    if(Object.keys(values).length)out[key]=values
   };
   copy('base',['armour','evasion','physicalReduction',...elements]);
   copy('resist',elements);
   if(playerCovered(row))copy('playerHit',['physical',...elements]);
   if(Object.keys(out).length)group[scene]=row.enemyDefense=out
  }
  if(Object.keys(group).length)enemies[phase]=group
 }
 return Object.keys(enemies).length?enemies:undefined
}
function annotate(result,audit){
 const notes=['新版按 1.0 任务天赋结算。'];
 const enemies=enemyReadback(result);
 if(enemies)audit.enemies=enemies;
 const hits={},damage={};
 for(const phase of ['before','after']){
  const group={},components={};
  for(const [scene,expected] of [['map','None'],['boss','Boss']]){
   const row=result[phase]?.[scene];
   if(!row)continue;
   const value=row.enemy===expected&&playerReadback(row);
   const breakdown=damageReadback(row,value);
   delete row.playerHitStats;
   delete row.playerHitDamage;
   if(value)group[scene]=row.playerHitStats=value;
   if(breakdown)components[scene]=row.playerHitDamage=breakdown
  }
  if(Object.keys(group).length)hits[phase]=group;
  if(Object.keys(components).length)damage[phase]=components
 }
 if(Object.keys(hits).length)audit.hits=hits;
 if(Object.keys(damage).length)audit.damage=damage;
 if(audit.attributes?.hasPair)notes.push(audit.attributes.scope);
 if(audit.disabled.length)notes.push('两种配置都假设关闭了'+audit.disabled.join('、')+'。');
 if(audit.tree?.oilLines)notes.push(audit.tree.unconfirmed?'部分涂油只回读到文本，未能确认授予节点。':'引擎已分配对应涂油节点，具体收益仍受机制覆盖限制。');
 if(audit.quests)notes.push(audit.quests.summary);
 else notes.push('按导出码中的任务节点计算，未对照 WeGame。');
 if(audit.inputGroup!==audit.engineGroup)notes.push('技能组从 '+audit.inputGroup+' 排至 '+audit.engineGroup+'，已按唯一启用技能核对。');
 if(audit.verifiedGrants!==null)notes.push(audit.scenario?
  '已回读胸甲授予和旗帜连接。精魂对照假设导入的技能开关全部按引擎生效，负值只表示该情景超额。实测未确认前不能用于拆装备或增加召唤。':
  '未能证明胸甲与全部旗帜的连接及开关一致，未展示剩余精魂。');
 result.engine=engine;
 result.audit28=audit;
 result.limits=notes.join('')+result.limits;
 return result
}
function summary(result){
 const a=result.audit28;
 if(!a)return;
 return {引擎组:a.engineGroup,任务:a.quests?.summary,天赋回读:a.tree,本体属性:a.attributes,模拟关闭:a.disabled,胸甲与战旗连接已核对:a.verifiedGrants,
  ...(a.enemies?{敌人防御:a.enemies,敌人防御口径:enemyScope}:{}),
  ...(a.hits?{本体命中与暴击:a.hits,本体命中口径:hitScope}:{}),
  ...(a.damage?{本体命中伤害:a.damage,本体伤害口径:damageScope}:{}),
  开关假设下的改前改后精魂:a.scenario,战旗条件对照仅抗性:a.banner,分享与开旗差异:a.bannerDifference,国服已实测:false}
}
module.exports={summary,root,current,previous,engine,available,version,directory,adapt,validate,matchGroup,bannerProof,audit,annotate,switches,readSwitches,bannerRequest,compareBanner,bannerDifference,validateTree,validateOff,grants};

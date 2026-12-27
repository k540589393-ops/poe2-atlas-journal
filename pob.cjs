'use strict';
const path=require('node:path'),fs=require('node:fs'),{execFile}=require('node:child_process');
const {inflateSync}=require('node:zlib');
const steps=require('./pob-steps.cjs');
const legacy=require('./banner-source.cjs');
const modern=require('./pob28.cjs');
const root=path.join(require('./home.cjs'),'engines','pob26');
const example='<PathOfBuilding2><Build level="81" targetVersion="0_1" mainSocketGroup="1"/><Skills><Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="Spark" gemId="Metadata/Items/Gems/SkillGemSpark" variantId="Spark" level="17" quality="0" enabled="true"/></Skill></Skills></PathOfBuilding2>';
const engine='Path of Building 2 v0.26.0 · 3d6df1a6 / MCP 3432c48c';
// Display labels follow the option order in the pinned PoB2 QuestRewards.lua.
// The engine applies the actual upstream option, never text supplied by a client.
const rewards={
 tribal:['Tribal Medicine','第四章 · 部族医术','全局护甲、闪避和能量护盾提高 30%','护甲抵御元素、偏斜与护盾充能提前'],
 lightning:["Tawhoa's Test",'第四章 · 敏捷或电抗','敏捷 +5','闪电抗性 +5%'],
 cold:["Tasalio's Test",'第四章 · 智慧或冰抗','智慧 +5','冰霜抗性 +5%'],
 fire:["Ngamahu's Test",'第四章 · 力量或火抗','力量 +5','火焰抗性 +5%'],
 pillars:['Seven Pillars','七柱奖励','所有元素抗性 +5%','移动速度提高 3%','全局防御提高 15%','存在范围提高 20%','冷却回复速度提高 12%','所有属性 +5','经验获取提高 5%，同时降低多项属性'],
 venom:['Venom Draught','第三章 · 毒液','晕眩门槛提高 25%','元素异常门槛提高 30%','魔力再生提高 25%'],
 charm:['Medallion','第二章 · 遗物','咒符充能获取提高 30%','咒符效果持续时间提高 30%'],
 flask:['Goddess of Justice','第四章 · 药剂','生命药剂回复提高 30%','魔力药剂回复提高 30%']
};
function rewardOptions(xml){
 const inputs=[...xml.matchAll(/<Input\s+name="quest([^"]+)"\s+string=""\s*\/>/g)].map(x=>x[1].replaceAll('&apos;',"'"));
 return Object.entries(rewards).filter(([,v])=>inputs.some(k=>k.endsWith(v[0]))).map(([key,[,label,...options]])=>({key,label,options}))
}
const fields={life:['to maximum Life',2000],fire:['% to Fire Resistance',150],cold:['% to Cold Resistance',150],light:['% to Lightning Resistance',150],chaos:['% to Chaos Resistance',150]};
function requireInput(ok,message){
 if(!ok)throw Object.assign(Error(message),{publicMessage:message})
}
function decode(code){
 requireInput(typeof code==='string'&&code.length<=600000,'请粘贴 PoB2 导出码或 XML，最多 60 万字符。');
 let xml=code.trim().replace(/^<\?xml[^>]*>\s*/,'');
 if(!xml.startsWith('<')){
  const compact=xml.replace(/\s/g,'');
  requireInput(/^[A-Za-z0-9_+/=-]{8,600000}$/.test(compact),'仅接受 PoB2 导出码或 XML。网页链接和 WeGame 分享码不能直接用于此项。');
  try{xml=inflateSync(Buffer.from(compact,'base64url'),{maxOutputLength:1200000}).toString('utf8').trim().replace(/^<\?xml[^>]*>\s*/,'')}
  catch{requireInput(false,'PoB2 导出码无效或解压后过大。')}
 }
 requireInput(/^<PathOfBuilding2>\s*<Build\s/.test(xml)&&xml.endsWith('</PathOfBuilding2>')&&!/[<][!?]|[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(xml)&&xml.split('<Build ').length<=2,'请使用完整的 PoB2 构筑，暂不支持外部声明或其他 XML 格式。');
 const build=xml.match(/<Build\s[^>]*>/)?.[0]||'';
 const level=Number(build.match(/\slevel="(\d{1,3})"/)?.[1]);
 requireInput(level>=1&&level<=100&&/\stargetVersion="0_1"/.test(build)&&/<Skills[\s>]/.test(xml)&&/<Gem\s/.test(xml),'构筑版本或等级不兼容，或缺少技能组。');
 return {xml,level}
}
function prepare(data,hasGear=false,snapshot=false){
 requireInput(data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).every(k=>['code','engineVersion','disabledAuras','upgrade','group','weaponSet','rewards','checkRewards','minion','passives','runes','supports'].includes(k)||Object.hasOwn(fields,k)),'不支持此试算参数。');
 const use28=modern.version(data.engineVersion)===modern.current;
 requireInput(!use28||!data.rewards||!Object.keys(data.rewards).length,'新版通过任务天赋计算奖励，请清除旧版奖励选择。');
 let {xml,level}=decode(data.code);
 const baseline=[];
 if(data.rewards!==undefined){
  requireInput(data.rewards&&typeof data.rewards==='object'&&!Array.isArray(data.rewards),'请核对战役奖励。');
  const available=rewardOptions(xml);
  for(const [key,index] of Object.entries(data.rewards)){
   const reward=available.find(x=>x.key===key);
   requireInput(reward&&Number.isInteger(index)&&index>0&&index<=reward.options.length,'战役奖励已指定或不在该构筑的可选项中。');
   baseline.push({name:rewards[key][0],index,label:reward.options[index-1]})
  }
 }
 if(data.group!==undefined){
  requireInput(Number.isInteger(data.group)&&data.group>0&&data.group<=100,'请选择有效的主技能组。');
  const group=Array.from(xml.matchAll(/<Skill\s([^>]*)>/g))[data.group-1];
  requireInput(group&&/\benabled="true"/.test(group[1])&&/<Build\s[^>]*\bmainSocketGroup="\d+"/.test(xml)&&!xml.includes('mainSkillIndex="')&&(xml.match(/<SkillSet\s/g)||[]).length<=1,'此构筑不支持切换至该技能组，请在 PoB2 中选择。');
  xml=xml.replace(/(<Build\s[^>]*\bmainSocketGroup=")\d+"/,(_,a)=>a+data.group+'"')
 }
 if(data.weaponSet!==undefined){
  requireInput([1,2].includes(data.weaponSet)&&/<Items\s[^>]*\bweaponSet="/.test(xml)&&(xml.match(/<ItemSet\s/g)||[]).length===1,'无法确定该构筑的武器组。');
  xml=xml.replace(/<(Items|ItemSet)\s[^>]*>/g,tag=>tag.replace(/\bweaponSet="\d+"/,'weaponSet="'+data.weaponSet+'"').replace(/\buseSecondWeaponSet="\w+"/,'useSecondWeaponSet="'+(data.weaponSet===2)+'"'))
 }
 requireInput(data.upgrade===undefined||typeof data.upgrade==='boolean','请确认是否升级技能。');
 const mods=[],changes={upgrade:!!data.upgrade};
 for(const [k,[text,max]] of Object.entries(fields)){
  const n=data[k]===undefined?0:data[k];
  requireInput(Number.isInteger(n)&&Math.abs(n)<=max,'请核对生命和抗性差值范围。');
  if(!n)continue;
  changes[k]=n;
  mods.push((n>0?'+':'')+n+(text.startsWith('%')?'':' ')+text)
 }
 requireInput(data.checkRewards===undefined||typeof data.checkRewards==='boolean','请核对战役奖励设置。');
 const probe=data.checkRewards?rewardOptions(xml).filter(x=>['tribal','lightning','cold','fire'].includes(x.key)&&!data.rewards?.[x.key]).map(x=>rewards[x.key][0]):[];
 const m=data.minion;
 if(m!==undefined){
  const count=n=>Number.isInteger(n)&&n>=1&&n<=100;
  requireInput(m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).every(k=>['id','action','count','nextCount','uptime'].includes(k))&&
   typeof m.id==='string'&&/^[\w /.'-]{1,190}$/.test(m.id)&&typeof m.action==='string'&&/^[\w.'-]{1,150}$/.test(m.action),'请选择目录中的灵体变体和动作。');
  requireInput((m.count===undefined||count(m.count))&&(m.nextCount===undefined||count(m.count)&&count(m.nextCount))&&
   (m.uptime===undefined||Number.isFinite(m.uptime)&&m.uptime>=0&&m.uptime<=100),'灵体数量须为 1 至 100 的整数，改数量前请填现有数量。有效输出时间须为 0 至 100%。');
  changes.minion={...m}
 }
 const passives=data.passives===undefined?undefined:steps.plan(data.passives);
 if(passives)changes.passives=structuredClone(data.passives);
 const runes=data.runes===undefined?undefined:require('./pob-runes.cjs').plan(data.runes);
 if(runes)changes.runes=structuredClone(data.runes);
 const supports=data.supports===undefined?undefined:require('./pob-supports.cjs').plan(data.supports);
 if(supports)changes.supports=supports;
 requireInput(snapshot||supports||runes||passives||hasGear||m||changes.upgrade||mods.length||data.checkRewards,'请至少选择一项改动。');
 const request={id:1,cmd:'atlas_compare',level,xml,baseline,probe,group:data.group,weaponSet:data.weaponSet,upgrade:changes.upgrade,mods:mods.join('\n'),
  passives,runes,supports,minion:m&&{id:m.id,action:m.action,count:m.count??1},nextCount:m?.nextCount};
 modern.switches(data,request);
 return {changes,request}
}
function calibration(trials,probe,profile){
 if(!probe.length||!profile||!Array.isArray(trials)||trials.length!==3**probe.length)return null;
 const {life:Life,es:EnergyShield,mana:Mana,str:Str,dex:Dex,int:Int,spirit:Spirit,res}=profile;
 const target={Life,EnergyShield,Mana,Str,Dex,Int,Spirit,FireResist:res?.[0],ColdResist:res?.[1],LightningResist:res?.[2],ChaosResist:res?.[3]};
 const near=trials.filter(x=>typeof x.choice==='string'&&x.choice.length===probe.length&&/^[012]+$/.test(x.choice)&&Object.entries(target).every(([k,n])=>Number.isFinite(n)&&Number.isFinite(x.sheet?.[k])&&Math.abs(n-x.sheet[k])<=(k==='Life'?1:0)));
 if(!near.length||near.some(t=>/^0+$/.test(t.choice)))return null;
 const hints=[];
 probe.forEach((name,i)=>{
  const v=Number(near[0].choice[i]);
  const entry=Object.values(rewards).find(a=>a[0]===name);
  if(v&&entry&&near.every(x=>Number(x.choice[i])===v))hints.push(entry[v+1])
 });
 return hints.length?{tested:trials.length,matched:near.length,hints}:null
}
// Keep the units separate before deriving any step, tier or AI evidence.
// A Bell's two attacks use the placement cooldown in the engine. Neither
// that rate nor the player's attack speed establishes actual bell strikes.
function playerDamage(row,v28){
 const bell=row.skillId==='TempestBellPlayer',whirl=row.skillId==='WhirlingAssaultPlayer';
 const supported=!row.unsupported&&!row.unit&&!row.triggered&&!row.triggerUnverified&&!row.squireGroup;
 const known=v28&&supported&&row.unsupported===false&&typeof row.showAverage==='boolean';
 const average=known&&(bell?[2,3].includes(row.statSet):row.showAverage);
 const rate=v28?known&&!bell&&!row.showAverage:supported&&!bell&&!whirl;
 if(!rate||!Number.isFinite(row.dps)||row.dps<=0)row.dps=null;
 if(!average||!Number.isFinite(row.averageDamage)||row.averageDamage<=0)delete row.averageDamage;
 if(!known||bell&&!average)delete row.showAverage;
 if(!bell||!average)delete row.statSet
}
function averageChange(a,b){
 if(a.averageDamage===undefined&&b.averageDamage===undefined)return {};
 const pct=a.statSet===b.statSet?(b.averageDamage/a.averageDamage-1)*100:null;
 return {averageDamagePct:Number.isFinite(pct)?pct:null}
}
function report(response,request,changes,profile,groups,audit){
 const r=response?.result;
 steps.validate(request,response);
 require('./pob-supports.cjs').validate(response,request);
 require('./pob-runes.cjs').validate(request,response);
 if(request.equipment){
  const issue=/^(slot|mod)([1-3])$/.exec(response?.error||'');
  if(issue){
   const base=changes.equipment[Number(issue[2])-1]?.base||'候选';
   requireInput(false,'「'+base+'」'+(issue[1]==='mod'?'有词缀未被 PoB2 完整解析。':'与当前装备槽位不匹配。')+'已停止整套试算。')
  }
  requireInput(response?.error!=='retained','换装导致其他装备被卸下，已停止试算。');
  requireInput(!response?.ok||r?.equipped===request.equipment.length,'换装未完整应用，请重新运行安装构筑计算组件。')
 }
 requireInput(response?.error!=='minion','请在主技能组选择唯一启用的灵体，并核对变体及动作。');
 requireInput(response?.ok&&response.id===1&&r?.level===request.level,response?.error==='gem'?'仅支持主技能组内唯一启用、可升至下一等级的主动宝石。可取消升一级后单独测试防御。':'PoB2 无法识别这份构筑或主技能，请在对应版本打开并重新导出。');
 requireInput(!changes.upgrade||r.upgrade?.to===r.upgrade?.from+1,'主技能升级未生效。');
 if(request.baseline?.length)requireInput(r.applied===request.baseline.length,'战役奖励未完整应用。请检查本机 PoB2 适配器版本。');
 const delta={},base=r.before?.map,staged=steps.stages(request,r);
 const selectedIndex=audit?.inputGroup??base?.group;
 const selected=(request.xml?.match(/<Skill\s[^>]*>[\s\S]*?<\/Skill>/g)||[])[selectedIndex-1]||'';
 const metaGroup=/<Gem\s[^>]*(?:skillId="MetaCastOn|gemId="Metadata\/Items\/Gems?\/SkillGemCastOn|variantId="(?:Meta)?CastOn|nameSpec="Cast on )/i.test(selected);
 const m=changes.minion;
 const source=groups?.find(g=>g.index===selectedIndex);
 const reserve=source?.reserve??null;
 const cost=Number.isFinite(r.singleCost)?r.singleCost:null;
 const unverified=legacy.uncertain(request,profile);
 const conflict=unverified||!!groups&&(reserve===null||cost!==reserve);
 if(m){
  requireInput(base?.skillId==='SummonSpectrePlayer'&&(!groups||source?.spectre),'当前主技能不是灵体。');
  r.reservation={wegame:reserve,engine:cost,conflict}
 }
 requireInput((request.group===undefined||base?.group===request.group||audit?.inputGroup===request.group&&audit.engineGroup===base?.group)&&(request.weaponSet===undefined||base?.weaponSet===request.weaponSet),'引擎实际选用的技能组或武器组与指定值不同，已停止比较。');
 for(const [scene,enemy] of [['map','None'],['boss','Boss']]){
  const a=r.before?.[scene],b=r.after?.[scene];
  for(const row of [a,...staged.slice(0,-1).map(s=>s[scene]),b]){
   requireInput(row?.enemy===enemy&&row.skillId&&row.skillId===base.skillId&&row.group===base.group&&row.weaponSet===base.weaponSet&&row.tree===base.tree&&Number.isFinite(row.pools?.Life),'试算结果不完整或主技能、武器组、天赋版本不一致。');
   if(unverified)legacy.mask(row);
   require('./pob-actors.cjs').protect(row,selected,!audit&&request.xml);
   if(row.skillId==='SummonSpectrePlayer')row.unsupported=true;
   if(m){
    const u=row.unit;
    const count=row===b?(request.nextCount??request.minion.count):request.minion.count;
    requireInput(u&&u.id===m.id&&u.action===m.action&&u.count===count,'引擎返回的灵体变体、动作或数量不符，请重新运行安装构筑计算组件。');
    if(!Number.isFinite(u.hitDps)||u.hitDps<=0||u.triggered!==false||u.quantity!==1)u.hitDps=null;
    u.reason=unverified?legacy.warning:conflict?'国服与引擎的精魂保留未对齐':!Number.isFinite(u.free)||!Number.isFinite(u.spiritCost)||cost===null?'精魂保留未知':
     u.free<0?'引擎提示精魂不足':u.hitDps===null?'该动作暂不支持单只估算':m.count===undefined||m.uptime===undefined?'请补充数量和有效输出时间':null;
    u.scenario=u.reason?null:require('./dps.js').scenario({dps:u.hitDps,units:u.count,uptime:m.uptime});
    if(!u.scenario&&!u.reason)u.reason='数值超出估算范围'
   }
   // A meta gem can hide the triggered flag on a selected socketed spell.
   if(metaGroup||row.skillId.startsWith('MetaCastOn')){row.unsupported=true;row.triggerUnverified=true}
   playerDamage(row,!!audit);
  }
  delta[scene]={...steps.difference(a,b),...averageChange(a,b)}
 }
 const {trials,checkpoints,...computed}=r;
 computed.steps=steps.summarize(r.before,staged);
 for(const [i,step] of computed.steps.entries())for(const scene of ['map','boss']){
  const prior=(i?staged[i-1]:r.before)[scene],row=staged[i][scene];
  Object.assign(step[scene],averageChange(prior,row));
  for(const key of ['showAverage','averageDamage','statSet'])if(key in row)step[scene][key]=row[key]
 }
 let scope='只比较导入的主技能和该配置下的防御，保留原有增益和敌人参数。';
 if(!audit&&['WhirlingAssaultPlayer','TempestBellPlayer'].includes(base.skillId))scope+='0.26 无法核实旋风击与风雷钟的伤害口径，已隐藏输出。';
 else if(base.skillId==='TempestBellPlayer'&&!base.unsupported)scope+='风雷钟仅显示落钟冲击（第 2 段）或震波（第 3 段）的单次平均伤害。需实测落钟和有效敲钟次数，不能用放置冷却换算总 DPS。';
 else if([r.before,...staged,r.after].some(s=>s.map.showAverage||s.boss.showAverage))scope+='单次平均伤害来自 AverageDamage，已计命中率。不能按动作次数推算多段命中或持续 DPS。';
 return {engine,changes,delta,...computed,calibration:calibration(trials,request.probe,profile),baseline:request.baseline.map(x=>x.label),example:request.xml===example,
  limits:(unverified?legacy.warning:'')+(m?'变体和动作由玩家指定。单只命中 DPS 取自 PoB2 TotalDPS，整组估算按该动作乘数量和有效输出时间，不含其他动作、持续伤害或额外命中。未校准国服伤害、实际保留和预算。':scope+'未校准国服伤害、实战覆盖率和多单位总伤。')+'等级、属性与精魂只核对引擎识别的要求，未识别的词缀及实际可用性仍需在游戏中确认。'}
}
let running=false;
async function run(request,dir,read){
 const exe=path.join(dir,'runtime','AtlasEngine.exe');
 requireInput(fs.existsSync(exe),'尚未安装 PoB2。请在手记目录运行 node tools/setup-pob.cjs。');
 requireInput(!running,'计算引擎正在使用中，请稍后再试。');
 running=true;
 try{
  const raw=await new Promise((resolve,reject)=>{
   const child=execFile(exe,[],{cwd:dir,windowsHide:true,timeout:35000,maxBuffer:(read?8:4)*1024*1024,env:{SystemRoot:process.env.SystemRoot,CI:'true'}},
    (err,out)=>err?reject(err):resolve(out));
   child.stdin.on('error',reject);
   const commands=read?[request,{id:2,cmd:'list_skills'},{id:3,cmd:'export_xml'}]:[request];
   child.stdin.end(commands.map(x=>JSON.stringify(x)).join('\n')+'\n')
  });
  const lines=raw.trim().split(/\r?\n/),response=JSON.parse(read?lines[0]:raw);
  if(read&&response?.ok){
   const list=JSON.parse(lines[1]),exported=JSON.parse(lines[2]);
   requireInput(lines.length===3&&list.ok&&list.id===2&&exported.ok&&exported.id===3,'新版无法回读技能和装备，已停止比较。');
   read.list=list.result;
   read.xml=exported.result.xml
  }
  if(response?.ok&&request.cmd==='atlas_compare'&&!request.supportMenu)steps.validateLevels(response.result,request.level);
  return response
 }catch(e){if(e.publicMessage)throw e;requireInput(false,'引擎超时或无法完成计算，请核对 PoB2 安装和构筑版本。')}
 finally{running=false}
}
async function compare(data,dir,profile,groups,gear){
 return modern.version(data?.engineVersion)===modern.current?compare28(data,dir,profile,groups,gear):compareCore(data,dir||root,profile,groups,gear,false)
}
async function compare28(data,dir,profile,groups,gear){
 return compareCore({...data,engineVersion:modern.current},modern.directory(dir),profile,groups,gear,true)
}
async function compareCore(data,dir,profile,groups,gear,use28){
 const {request,changes}=prepare(data,!!gear,use28);
 const quests=use28?modern.adapt(request,profile):null;
 if(gear){
  if(request.runes)require('./pob-runes.cjs').plan(data.runes,null,gear.items.map(x=>x.slot));
  const applied=await require('./pob-gear.cjs').translate(gear.items);
  request.equipment=applied.equipment;
  request.replaceOnly=!!gear.paid;
  changes.equipment=applied.summary;
  if(gear.paid){changes.paid=gear.paid;changes.quoted=gear.time}
 }
 async function simulate(req){
  const read=use28?{}:null,response=await run(req,dir,read);
  if(use28)modern.validate(response,quests);
  const audit=use28?modern.audit(req,response,read,profile,quests):null;
  const result=report(response,req,changes,profile,groups,audit);
  return use28?modern.annotate(result,audit):result
 }
 const result=await simulate(request);
 const other=use28&&modern.bannerRequest(request,result.audit28);
 if(other)modern.compareBanner(result,await simulate(other));
 if(other&&profile){
  const diff=modern.bannerDifference(result,profile);
  if(diff)result.audit28.bannerDifference=diff
 }
 // A baseline-only WeGame comparison also needs all resource warnings.
 const row=result.after.map;
 if(row.squireGroup)result.limits+=' 侍从组的子技能可能按本体武器结算。已关掉该组的玩家伤害输出，不能用来给侍从换杖排名。';
 for(const x of changes.equipment||[]){
  const set={Weapon:1,Offhand:1,Weapon2:2,Offhand2:2}[x.slot];
  requireInput(!set||set===row.weaponSet,'试算的武器组与换装方案不符，请核对武器组。')
 }
 result.beforeGaps=steps.deficits(result.before.map);
 result.gaps=steps.deficits(row);
 result.panelDifferences={};
 if(profile){
  const panel={Str:profile.str,Dex:profile.dex,Int:profile.int,Spirit:profile.spirit,FireResist:profile.res?.[0],ColdResist:profile.res?.[1],LightningResist:profile.res?.[2],ChaosResist:profile.res?.[3]};
  for(const [k,n] of Object.entries(panel)){
   const diff=result.before.map.sheet[k]-n;
   if(Number.isFinite(diff)&&diff)result.panelDifferences[k]=diff
  }
 }
 if(gear)result.limits+=' 换装后需复核等级、力敏智、技能启用状态和精魂。'+(gear.paid?'报价仅为联查快照。':'装备由调用方指定，不提供市价或库存结论。');
 if(request.supports)result.limits+=' 只替换已有辅助，新宝石按 1 级、0 品质计算。魔耗来自引擎，不含整体循环。需要在游戏核对触发条件、材料及实际技能消耗。';
 if(request.runes)result.limits+=' 符文按已有孔位重算，未核对材料、实际替换条件或价格。';
 if(request.passives)result.limits+=' 仅计入逐点核验的新增普通天赋，不叠加其他假设点数。可用点数由玩家填写。'
 return result
}
const catalog=new Map();
async function units(dir,engineVersion){
 dir=modern.version(engineVersion)===modern.current?modern.directory(dir):dir||root;
 if(catalog.has(dir))return catalog.get(dir);
 const res=await run({id:1,cmd:'atlas_units'},dir);
 requireInput(res?.ok&&res.id===1&&Array.isArray(res.result)&&res.result.length&&res.result.every(u=>u.spectre&&typeof u.id==='string'&&u.name&&Array.isArray(u.actions)&&u.actions.length),'请重新运行安装构筑计算组件以更新灵体目录。');
 const result=res.result.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 if(dir===root||dir===modern.root)catalog.set(dir,result);
 return result
}
async function supportMenu(data,dir,profile){
 requireInput(data&&Object.keys(data).every(k=>['code','engineVersion','disabledAuras','group','weaponSet','minion'].includes(k)),'辅助目录参数错误。');
 const {request}=prepare({...data,checkRewards:true});
 request.supportMenu=true;
 const format=require('./pob-supports.cjs').format;
 if(data.engineVersion!==modern.current)return format(await run(request,dir||root),request);
 modern.adapt(request,profile);
 const read={},response=await run(request,modern.directory(dir),read);
 modern.validate(response,null);
 if(!response.ok)return format(response,request);
 if(profile)modern.validateTree(request.xml,read.xml);
 modern.readSwitches(request,read.list);
 const group=modern.matchGroup(request,response.result,read.list);
 const menu=format(response,{...request,group:response.result.group});
 return {...menu,engineGroup:menu.group,group,engineVersion:modern.current}
}
async function resourceSnapshot(data){
 requireInput(modern.version(data?.engineVersion)===modern.previous,'该专项试算仅支持 PoB2 0.26.0。');
 const {request,changes}=prepare(data,false,true);
 const r=report(await run(request,root),request,changes);
 const {skillId,freeSpirit,manaCost,manaRate,payable,pools,sheet,requirements,levelRequirements}=r.before.map;
 return {skillId,freeSpirit,manaCost,manaRate,payable,mana:pools.Mana,life:pools.Life,es:pools.EnergyShield,sheet,requirements,levelRequirements,gaps:steps.deficits(r.before.map)}
}
module.exports={resourceSnapshot,supportMenu,prepare,decode,compare,compare28,report,units,example,engine,rewardOptions,calibration};

'use strict';
// A local file boundary to the independently installed pob4agents2 CLI.
// Only gameplay fields cross it. Never pass URLs, identifiers or login state.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {deflateSync}=require('node:zlib'),{execFile}=require('node:child_process');
const {decode}=require('./pob.cjs');
const converter='pob4agents2 0.2.9';
const root=path.join(require('./home.cjs'),'engines','converter029');
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function check(ok,message='WeGame 资料不完整，无法转换。请重新同步。'){
 if(!ok)throw Object.assign(Error(message),{publicMessage:message})
}
const itemFields=new Set(('baseType typeLine name frameType ilvl inventoryId x properties requirements grantedSkills utilityMods implicitMods explicitMods runeMods enchantMods craftedMods fracturedMods desecratedMods mutatedMods corrupted doubleCorrupted mirrored sanctified mutated support socket sockets').split(' '));
const details=new Set(('name type displayMode values description flags fractured forgemarked implicit explicit crafted mutated desecrated enchant rune corrupted group colour color attr value level skill skillId grantedStrength grantedDexterity grantedIntelligence stats isKeystone isNotable radius radiusIndex display_name mod_descriptions').split(' '));
function project(x,depth=0){
 check(depth<12);
 if(Array.isArray(x))return x.map(v=>project(v,depth+1));
 if(record(x))return Object.fromEntries(Object.keys(x).filter(k=>details.has(k)).map(k=>[k,project(x[k],depth+1)]));
 if(typeof x==='string')check(x.length<=4096&&!/https?:\/\/|[a-z\d_-]{45,}|[\0\x01-\x08]/i.test(x),'游戏资料包含异常文本，转换已停止。');
 return x
}
function item(raw,depth=0){
 check(record(raw)&&depth<=8);
 const out=Object.fromEntries(Object.keys(raw).filter(k=>itemFields.has(k)).map(k=>[k,project(raw[k])]));
 if(Array.isArray(raw.socketedItems))out.socketedItems=raw.socketedItems.map(x=>item(x,depth+1));
 return out
}
function bundle(role,gear,skills,t,jewels){
 check(Number.isInteger(+role?.level)&&+role.level>=1&&+role.level<=100&&typeof role.class_name==='string'&&!!role.class_name.trim());
 check(Array.isArray(gear)&&gear.length<=80&&Array.isArray(skills)&&skills.length>0&&skills.length<=80&&Array.isArray(t?.hashes)&&t.hashes.length<=512&&typeof jewels==='string');
 check(!t.tree_version||['1.0','1_0'].includes(t.tree_version),'该天赋树版本与国服 1.0 转换器不匹配。');
 const nodes=arr=>{check(Array.isArray(arr)&&arr.length<=512&&arr.every(n=>Number.isInteger(+n)&&+n>0&&+n<=65535));return arr.map(Number)};
 const specialisations={};
 for(const k of ['set1','set2','set3'])if(t.specialisations?.[k])specialisations[k]=nodes(t.specialisations[k]);
 const numericMap=o=>Object.fromEntries(Object.entries(o||{}).filter(([k,v])=>/^\d{1,6}$/.test(k)&&record(v)).map(([k,v])=>[k,project(v)]));
 const tree={tree_version:'1_0',hashes:nodes(t.hashes),specialisations,skill_overrides:numericMap(t.skill_overrides),quest_stats:project(t.quest_stats||[]),jewel_radius_meta:numericMap(t.jewel_data)};
 let raw;
 try{raw=JSON.parse(jewels||'[]')}catch{check(false,'WeGame 珠宝数据格式异常。')}
 check(Array.isArray(raw)&&raw.length<=128);
 const gems=raw.map(x=>{
  check(record(x?.jewel)&&/^[\w-]{1,64}$/.test(String(x.socket_id)));
  const jewel=project(x.jewel);
  if(/^Metadata\/Items\/Jewels\/[\w/]+$/i.test(x.jewel.id))jewel.id=x.jewel.id;
  return {socket_id:String(x.socket_id),jewel}
 });
 const result={format:'wegame',version:1,tree_version:'1_0',role:{level:+role.level,class_name:project(role.class_name)},equipments:gear.map(x=>item(x)),skills:skills.map(x=>item(x)),talent_tree:tree,jewel_data:JSON.stringify(gems)};
 check(Buffer.byteLength(JSON.stringify(result))<=2000000,'角色数据过大。');
 return result
}
function converterInput(source){
 // PoB2 stores the monster choice separately from its generic active gem.
 const skills=source.skills.map(s=>/^灵体[：:]\s*\S/.test(s.baseType)?{...s,baseType:'Spectre: {0}',typeLine:'Spectre: {0}'}:s);
 const equipments=source.equipments.map(g=>g.inventoryId==='Flask'&&g.baseType==='蓝玉咒符'?{...g,baseType:'Sapphire Charm',typeLine:'Sapphire Charm'}:g);
 return {...source,skills,equipments}
}
function validateOutput(data,source){
 check(data?.ok&&typeof data.xml==='string','转换器未返回有效的 PoB2 构筑。');
 const raw=decode(data.xml),level=raw.level;
 const {xml,notice}=require('./banner-source.cjs').bind(raw.xml,source);
 check(level===source.role.level&&/<Spec\b[^>]*\btreeVersion="1_0"/.test(xml),'转换后的等级或天赋版本与 WeGame 不一致，已停止。');
 const role=source.role.class_name?.trim()||'';
 const identity=xml.match(/<Build\s[^>]*>/)?.[0]||'';
 const baseName=identity.match(/\bclassName="([^"]*)"/)?.[1],ascendancy=identity.match(/\bascendClassName="([^"]*)"/)?.[1];
 const normalized=s=>s?.replace(/[\s'-]/g,'').toLowerCase();
 if(/^[a-z][a-z '-]+$/i.test(role))check([baseName,ascendancy].some(x=>normalized(x)===normalized(role)),'转换后职业或升华不一致，请在 PoB2 核对后再试。');
 const groups=[],spectres=source.skills.map(s=>s.baseType).filter(n=>/^灵体[：:]\s*\S/.test(n));
 const props=source.skills.find(s=>s.baseType===spectres[0])?.properties;
 const matches=Array.isArray(props)?props.filter(p=>p?.type===104&&p.name==='保留'):[];
 const value=matches.length===1&&matches[0].values?.length===1&&matches[0].values[0]?.[0];
 const reserve=typeof value==='string'&&/^(\d{1,5})\s*(?:\[Spirit\|精魂\]|精魂)$/.exec(value)?.[1];
 for(const m of xml.matchAll(/<Skill\s([^>]*?)>([\s\S]*?)<\/Skill>/g)){
  const name=m[2].match(/<Gem\s[^>]*\bnameSpec="([^"]+)"/)?.[1];
  const spectre=/\bskillId="SummonSpectrePlayer"/.test(m[2]);
  groups.push({index:groups.length+1,name:spectre?(spectres.length===1?spectres[0]:'灵体（变体未确认）'):name?.slice(0,100)||'',enabled:/\benabled="true"/.test(m[1]),spectre,gems:[...m[2].matchAll(/<Gem\s/g)].length})
 }
 const converted=groups.filter(g=>g.spectre);
 if(reserve&&spectres.length===1&&converted.length===1)converted[0].reserve=Number(reserve);
 check(groups.some(g=>g.name&&g.enabled),'转换后没有可用的技能组。请在 PoB2 手动核对。');
 const counts={gear:[...xml.matchAll(/<Slot\s[^>]*\bitemId="\d+"/g)].length,groups:groups.length,tree:new Set((xml.match(/<Spec\s[^>]*\bnodes="([\d,]*)"/)?.[1]||'').split(',').filter(Boolean)).size};
 const warnings=Array.isArray(data.warnings)?data.warnings.filter(x=>typeof x==='string'&&!/https?:\/\/|[a-z\d_-]{45,}/i.test(x)).slice(0,30).map(x=>x.slice(0,260)):[];
 const actual={gear:source.equipments.length,groups:source.skills.length,tree:new Set(source.talent_tree.hashes).size};
 counts.quest=Number.isSafeInteger(data.stats?.questPassives)?data.stats.questPassives:null;
 counts.gems=groups.reduce((n,x)=>n+x.gems,0);
 actual.gems=source.skills.reduce((n,x)=>n+1+(x.socketedItems?.length||0),0);
 if(spectres.length)warnings.unshift('灵体的名称、宝石和辅助可核对，具体怪物变体、数量与出手频率不明，不给出召唤总伤。');
 if(counts.groups!==actual.groups||counts.gems!==actual.gems||counts.gear!==actual.gear||counts.tree+(counts.quest||0)!==actual.tree)
  warnings.unshift('转换前后数量不同，可能包含装备授予技能、未翻译条目或任务节点差异。请核对后再判断收益。');
 if(notice)warnings.unshift(notice);
 const code=deflateSync(xml).toString('base64url');
 check(code.length<=600000,'转换结果过大。');
 return {code,converter,level,runeMenu:require('./pob-runes.cjs').inspect(source,xml),groups,counts,actual,warnings,rewards:require('./pob.cjs').rewardOptions(xml),swap:source.equipments.some(i=>['Weapon2','Offhand2'].includes(i.inventoryId))}
}
const exe=dir=>path.join(dir,'pob2.exe');
function ready(dir=root){return fs.existsSync(exe(dir))}
let busy=false;
async function convert(source,dir=root,inspect){
 check(ready(dir),'尚未安装 WeGame 转换器，请在手记目录运行 node tools/setup-converter.cjs。');
 check(!busy,'正在转换另一份构筑，请稍后重试。');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-convert-'));
 busy=true;
 try{
  const input=path.join(tmp,'build.json');
  fs.writeFileSync(input,JSON.stringify(converterInput(source)),{mode:0o600,flag:'wx'});
  const env={SystemRoot:process.env.SystemRoot,TEMP:tmp,TMP:tmp,USERPROFILE:tmp,HOME:tmp,LOCALAPPDATA:tmp,APPDATA:tmp,POB2_OFFLINE:'1',POB2_RUNTIME_DIR:path.join(dir,'runtime')};
  const stdout=await new Promise((resolve,reject)=>{
   execFile(exe(dir),['--offline','--json','import','--file',input,'--format','xml'],{cwd:tmp,env,timeout:30000,maxBuffer:3*1024*1024,windowsHide:true},(error,out)=>error?reject(error):resolve(out))
  });
  const data=JSON.parse(stdout),result=validateOutput(data,source);
  if(typeof inspect==='function')inspect(data.xml);
  return result
 }catch(e){
  if(e.publicMessage)throw e;
  check(false,'WeGame 离线转换未完成，请核对安装、职业与引擎数据版本。')
 }finally{busy=false;fs.rmSync(tmp,{recursive:true,force:true,maxRetries:2})}
}
async function fromCard(card,hash,read,digest,run=convert){
 const fresh=()=>check(!card.failed&&card.archive.profile&&!card.archive.profile.talents?.stale&&hash&&hash===card.archive.hash,'角色或天赋已变化，请重新同步后转换。');
 fresh();
 if(run===convert)check(ready(),'请先安装 WeGame 转换器。运行 node tools/setup-converter.cjs 后重试。');
 const {profile,source}=await read(card.key,card.expected,true);
 check(profile.talents&&digest(profile)===hash,'WeGame 当前装备、技能或天赋与本机快照不一致，请立即同步再试。');
 fresh();
 const result=await run(source);
 fresh();
 return {...result,hash}
}
function evidence(result,profile,group){
 const base=result.before.map;
 const {defenses}=require('./pob-tiers.cjs');
 const snapshot=row=>({主技能理论DPS:row.dps??null,
  ...(row.averageDamage!=null?{单次平均伤害:row.averageDamage,伤害口径:'已计命中率，不代表每秒伤害。不可用攻速外推。',...(row.statSet?{风雷钟部位:row.statSet===2?'落钟冲击':'震波'}:{})}:{}),
  单次魔耗:row.manaCost,每秒魔耗:row.manaRate,魔耗可支付池:row.payable,生命:row.pools.Life,护盾:row.pools.EnergyShield,魔力:row.pools.Mana,
  ...(row.unit?{灵体动作假设:{名称:row.unit.name,动作:row.unit.actionName,单只命中DPS:row.unit.hitDps,整组动作估算:row.unit.scenario?.total??null,未估算原因:row.unit.reason,模拟整组保留:row.unit.spiritCost,模拟剩余精魂:row.unit.free}}:{}),
  属性与生效抗性:row.sheet,总抗性:defenses(row).totalResist,抗性上限:row.resistCaps,有效生命:row.pools.TotalEHP,单次最大承伤:row.maximumHit});
 const scenarios=k=>({改前:snapshot(result.before[k]),改后:snapshot(result.after[k]),变化百分比:result.delta[k]});
 return {来源:result.engine,转换器:converter,等级:result.level,技能组:result.audit28?.inputGroup??base.group,武器组:base.weaponSet,
  ...(result.audit28?{模拟环境:require('./pob28.cjs').summary(result),引擎减去国服属性与生效抗性:result.panelDifferences,改动前缺口:result.beforeGaps,改动后缺口:result.gaps}:{}),
  技能:group?.spectre?group.name:base.skill,伤害已覆盖:base.dps!=null||base.averageDamage!=null,已选战役假设:result.baseline,
  未应用的待核对奖励:result.calibration?.hints||[],改动:result.changes,宝石等级:result.upgrade||null,
  ...(result.supports?.length?{辅助替换:result.supports.map(x=>({组内序号:x.index,原辅助:require('./pob-supports.cjs').label(x.from),新辅助:require('./pob-supports.cjs').label(x.to)}))}:{}),
  ...(base.unit?{灵体保留核对:result.reservation}:{}),
  ...(result.tiers?{各档对照:result.tiers}:{}),
  ...(result.runeTrial?{防具符文另行复验:require('./pob-rune-trial.cjs').brief(result.runeTrial)}:{}),
  ...(result.equipped?{换装前缺口:result.beforeGaps,换装后缺口:result.steps?.[0]?.gaps??result.gaps,换装后引擎属性要求:result.steps?.[0]?.requirements??result.after.map.requirements}:{}),
  引擎减去国服面板:{生命:base.pools.Life-profile.life,护盾:base.pools.EnergyShield-profile.es,魔力:base.pools.Mana-profile.mana},
  ...(result.steps?.length?{逐步试算:result.steps,引擎减去国服属性与生效抗性:result.panelDifferences,模拟剩余精魂:result.after.map.freeSpirit,改动前缺口:result.beforeGaps,改动后缺口:result.gaps,天赋点结算:result.passives}:{}),
  普通怪:scenarios('map'),标准首领:scenarios('boss'),限制:result.limits}
}
function checkedEvidence(card,key){
 if(!key)return null;
 const item=card.lastPob;
 check(item&&key===item.key&&card.archive.hash===item.hash&&!card.failed,'PoB2 试算已失效，请重新计算或移除它后再分析。');
 for(const ticket of item.tickets||[])require('./pob-gear.cjs').recall(card,ticket);
 return item.data
}
module.exports={bundle,converterInput,validateOutput,ready,convert,converter,fromCard,evidence,checkedEvidence};

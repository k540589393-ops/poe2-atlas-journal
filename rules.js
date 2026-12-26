'use strict';
function createRules(P,prefs,isMain=()=>false,J={}){
const resNames=['火焰','冰霜','闪电','混沌'];
// PoB v0.25.0 data matched to Tencent trade IDs by verify-market.cjs.
const dataPoB={"stat":{"fire":"pseudo.pseudo_total_fire_resistance","ice":"pseudo.pseudo_total_cold_resistance","light":"pseudo.pseudo_total_lightning_resistance","chaos":"pseudo.pseudo_total_chaos_resistance","int":"pseudo.pseudo_total_intelligence","str":"pseudo.pseudo_total_strength","dex":"pseudo.pseudo_total_dexterity","life":"explicit.stat_3299347043","minion":"explicit.stat_2162097452","spirit":"explicit.stat_3981240776","move":"pseudo.pseudo_increased_movement_speed"},"gems":{"狂热者":20,"魔侍祭司":20,"元素要害":20}};
const db=typeof module!=='undefined'?require('./poe2db.js'):poe2db;
const levels={};
function setDB(snapshot){
 if(snapshot!==db)Object.assign(db,snapshot);
 for(const [level,row] of Object.entries(db.skills['束缚灵体'].rows))levels[level]=[row.lv,row.int]
}
setDB(db);
function lookupGem(name,support=false){
 const key=/^灵体[：:]/.test(name)?'束缚灵体':name;
 const index=support?db.supports:db.active;
 return Object.hasOwn(index,key)?index[key]:null
}
function gemFacts(g){
 const name=/^灵体[：:]/.test(g.name)?'束缚灵体':g.name;
 if(!Object.hasOwn(db.skills,name))return null;
 const skill=db.skills[name],n=Number(g.level),row=skill.rows[n];
 if(!row)return null;
 const granted=['恶魔术士','纪律','召唤炽焰猎犬'].includes(name);
 const next=granted?null:skill.rows[n+1]||null;
 const deficits={};
 if(next)for(const k of ['lv','str','dex','int']){
  const diff=next[k]-P[k==='lv'?'level':k];if(diff>0)deficits[k]=diff
 }
 return {name,slug:skill.slug,level:n,current:row,granted,next,deficits}
}
function supportStats(){
 const counts={str:0,dex:0,int:0};
 let other=0;
 for(const name of P.skills.flatMap(g=>g.supports)){
  const k=lookupGem(name,true)?.attr;
  if(k&&Object.hasOwn(counts,k))counts[k]++;else other++
 }
 return {counts,other}
}
function dbInput(){
 const data=P.skills.map(gemFacts).filter(Boolean);
 const used=new Set([...P.skills.flatMap(g=>g.supports),...P.skills.flatMap(g=>skillGap(g).missing)]);
 const supports=Object.fromEntries([...used].flatMap(n=>{
  const entry=lookupGem(n,true);
  return entry?[[n,entry.attr||'unknown']]:[]
 }));
 return {revision:db.revision,skillLevels:data,supports,summary:supportStats()}
}
dataPoB.stat.esRate='explicit.stat_2482852589';
const tradeNames={esRate:'护盾上限增幅',fire:'总火抗',ice:'总冰抗',light:'总电抗',chaos:'总混沌抗',int:'智慧',life:'生命上限',es:'装备护盾',str:'力量',dex:'敏捷',move:'移动速度',minion:'召唤等级',spirit:'精魂'};
const cats={Ring:'accessory.ring',Ring2:'accessory.ring',Belt:'accessory.belt',Helm:'armour.helmet',Gloves:'armour.gloves',Boots:'armour.boots',Offhand:'armour.focus',BodyArmour:'armour.chest',Amulet:'accessory.amulet'};
const rkeys=['fire','ice','light','chaos'];
const weaponSlots={Weapon:'1',Offhand:'1',Weapon2:'2',Offhand2:'2'};
const groupOf=g=>Object.hasOwn(weaponSlots,g.slot)?weaponSlots[g.slot]:null;
function weaponGroup(p){
 const selected=prefs().strategy?.weaponSet;
 if(selected==='1'||selected==='2')return selected;
 const present=new Set(p.gear.map(groupOf).filter(Boolean));
 return present.size===1?[...present][0]:'auto'
}
// The active share and user targets are the only inputs to the recommendations.
function vocation(p=P){
 const spec=p.skills.find(s=>s.name.includes('混沌狂热者'));
 const infernal=/^(Infernalist|驱炎使)$/i.test(p.role||(isMain()?J.role:''));
 const prefsNow=prefs(),main=prefsNow.interview?.主技能;
 const bySkill=main&&main!=='请根据搭配判断';
 const active=!!spec&&prefsNow.summon!==false&&(bySkill?main.includes('混沌狂热者'):!prefsNow.importGuide&&!prefsNow.interview?.玩法);
 const role=infernal?'驱炎使':p.role||'当前职业';
 const weaponSet=weaponGroup(p);
 const all=p.gear.filter(g=>g.slot!=='Flask').map(g=>({g,v:itemValues(g)}));
 // With two sets and no selection, show the higher single-set bonus and
 // only its contributing items. Never combine the two sets' modifiers.
 const bonuses={'1':0,'2':0};
 for(const {g,v} of all)if(groupOf(g))bonuses[groupOf(g)]+=v.minion;
 const kitSet=weaponSet==='auto'?(bonuses['2']>bonuses['1']?'2':'1'):weaponSet;
 const kit=all.filter(({g})=>!groupOf(g)||groupOf(g)===kitSet);
 const plus=kit.reduce((n,a)=>n+a.v.minion,0);
 return {spec,role,active,special:active&&infernal,plus,kit,weaponSet,kitSet,build:active?'混沌狂热者召唤':'通用目标'}
}
function gemGoal(p=P){
 const {spec,active}=vocation(p);
 if(!active||!Number(spec.level))return null;
 const current=Number(spec.level);
 const available=Object.entries(levels).filter(([n,[lv]])=>+n<=dataPoB.gems.狂热者&&lv<=p.level);
 if(!available.length)return null;
 const [tier,[lvl,int]]=available.at(-1);
 const target=Number(tier);
 const ready=Number(available.filter(([n,[lv,req]])=>req<=p.int).at(-1)?.[0]||0);
 const next=levels[target+1];
 return {target,lvl,int,current,ready,gap:Math.max(0,int-p.int),next}
}
function grantsSkill(g,s){
 return !!s.grantedBy&&g.slot===s.grantedBy&&g.grants?.includes(s.name)
}
function activeRequirements(){
 const group=weaponGroup(P);
 const {requirements}=typeof module!=='undefined'?require('./transition-core.js'):transitionCore;
 // In auto mode, keep enough of each attribute to switch between both sets.
 const gear=P.gear.filter(g=>group==='auto'||!groupOf(g)||groupOf(g)===group);
 return [...gear.map(g=>({slot:g.slot,name:g.name||g.base,req:requirements(g.req)})),
  ...P.skills.filter(s=>!P.gear.some(g=>grantsSkill(g,s))).map(s=>({slot:null,name:s.name,req:requirements(s.req)})),
  // Triggered actives also survive a gear swap. Squire attacks have a
  // separate actor check. Combined support costs come from the engine.
  ...P.skills.flatMap(s=>s.name!=='召唤侍从'&&Array.isArray(s.linked)?s.linked.filter(g=>g?.support===false).map(g=>({slot:null,name:g.name,req:requirements(g.req)})):[])];
}
function buildNeeds(){
 const job=vocation(),gm=gemGoal(),floor={int:0,dex:0,str:0};
 for(const {req} of activeRequirements())for(const k of Object.keys(floor))floor[k]=Math.max(floor[k],req[k]);
 const targets={es:prefs().es??(job.special&&P.level>=60?1800:0),life:prefs().life||0,chaos:prefs().chaos??30};
 for(const k of ['int','dex','str'])targets[k]=Math.max(prefs()[k]||0,floor[k],k==='int'?gm?.int||0:0);
 const gaps=Object.fromEntries(rkeys.map((k,i)=>[k,Math.max(0,(i===3?targets.chaos:75)-P.res[i])]));
 for(const k of ['es','life','int','dex','str'])gaps[k]=Math.max(0,targets[k]-P[k]);
 return {job,gm,floor,targets,gaps}
}
const coreLinks={'混沌狂热者':['穿透 III','海纳百川','狂噬 II','狂野碎片 II'],'魔侍祭司':['肉盾 II','终末行军','快速施法 II'],'寒霜爆':['强力曝露','范围扩大 I'],'元素要害':['强效诅咒','诅咒之地'],'恶魔术士':['尖刺风暴','野性残暴 II','魁梧仆从','狂噬 II','天顶 II'],'召唤炽焰猎犬':['焚躯烈焰 I','魁梧仆从','肉盾 II'],'苦痛奉献':['持续时间延长 II','肉盾 II']};
function skillGap(g,job=vocation()){
 const key=g.name.includes('混沌狂热者')?'混沌狂热者':g.name;
 const expected=job.active&&(job.special||!['恶魔术士','召唤炽焰猎犬'].includes(key))?[...(coreLinks[key]||[])]:[];
 if(key==='恶魔术士'&&expected.length)expected.length=Math.min(5,Math.max(3,g.count||0));
 if(key==='元素要害'&&expected.length&&g.count>=3)expected.push('开疆');
 function enough(want){
  const match=want.match(/^(.*) (I{1,3})$/);
  return g.supports.some(actual=>actual===want||!!(match&&actual.startsWith(match[1]+' ')&&/^I{1,3}$/.test(actual.slice(match[1].length+1))&&actual.length>=want.length))
 }
 return {key,free:Math.max(0,g.count-g.supports.length),expected,missing:expected.filter(w=>!enough(w))};
}
function linkText(g,d){
 const name=d.missing[0];
 if(!name)return '';
 const slots=d.free?'空槽 '+d.free+' 个':'无空槽，先核对现有辅助';
 const k=lookupGem(name,true)?.attr;
 if(k&&d.free){
  const count=supportStats().counts[k],need=(count+1)*5;
  if(need>P[k])return slots+' · 按每颗 5 点估算，新增后约需 '+need+' '+tradeNames[k]+'，现有 '+P[k]+'，请核对特殊辅助'
 }
 return slots+' · 已装 '+g.supports.length+' / '+g.count
}
function gemHint(gm){
 if(!gm)return '';
 if(gm.ready>gm.current)return '已满足 '+gm.ready+' 级灵体的等级和智慧要求，优先升级已绑定的技能。'+(gm.gap?'再补 '+gm.gap+' 智慧可用 '+gm.target+' 级。':'');
 if(gm.gap)return '目前 '+P.int+' 智慧，升至 '+gm.target+' 级灵体需要 '+gm.int+'，还差 '+gm.gap+'。';
 return gm.next?'当前等级已够用。到 '+gm.next[0]+' 级时，下一阶需要 '+gm.next[1]+' 智慧。':'已达到常规宝石等级上限。'
}
function hintFor(g){
 const job=vocation();if(!job.active)return '';
 const d=skillGap(g,job);
 const advice=d.missing.length?'攻略建议'+(d.free?'补入':'复核')+'「'+d.missing[0]+'」。'+linkText(g,d)+'。':d.expected.length?'当前辅助已覆盖攻略目标。':'';
 if(d.key==='混沌狂热者')return gemHint(gemGoal())+advice;
 if(d.key==='魔侍祭司')return advice+'实际召唤数量和可用精魂请在游戏内核对。';
 return advice
}
function actions(){
 const {job,gm,floor,targets,gaps}=buildNeeds(),t=[];
 const push=(id,name,why,page='skills',cta='看技能')=>t.push([id,name,why,page,cta]);
 const bad=rkeys.slice(0,3).filter(k=>gaps[k]).sort((a,b)=>gaps[b]-gaps[a]);
 if(bad.length)push('res','补足'+bad.map(k=>tradeNames[k].slice(1)).join('、'),bad.map(k=>P.res[rkeys.indexOf(k)]+'% → 75% · 差 '+gaps[k]+'%').join('，'),'market','找装备');
 const missing=[];
 if(job.active){
  for(const g of P.skills){
   const d=skillGap(g,job);if(!d.missing.length)continue;
   const priority=['混沌狂热者','元素要害','魔侍祭司','寒霜爆','恶魔术士','苦痛奉献','召唤炽焰猎犬'].indexOf(d.key);
   const data=['link-'+d.key,d.key+(d.free?'补':'复核')+d.missing[0],linkText(g,d),'skills','看搭配'];
   if(d.key==='混沌狂热者')t.push(data);else missing.push({priority:priority+(d.free?0:10),data})
  }
 }
 if(gm?.ready>gm?.current)push('ready','把狂热者升到 '+gm.ready+' 级','当前 '+gm.current+' 级 · 智慧已满足 '+levels[gm.ready][1]+' 点');
 for(const [k,l] of [['int','智慧'],['str','力量'],['dex','敏捷']]){
  if(!gaps[k])continue;
  const about=k==='int'&&gm?.gap&&gm.int===targets.int?gm.target+' 级灵体':targets[k]===floor[k]?'已装备物品或技能需求':'自定目标';
  push(k,'再补 '+gaps[k]+' 点'+l,about+' · '+P[k]+' → '+targets[k],'market','找装备')
 }
 missing.sort((a,b)=>a.priority-b.priority);
 for(const m of missing.filter(m=>m.priority<10))t.push(m.data);
 if(job.active)for(const name of ['魔侍祭司','元素要害','寒霜爆']){
   if(!P.skills.some(s=>s.name===name))push('missing'+name,'核对'+name,'攻略中有此技能，本次分享没有读到')
 }
 if(gm&&gm.current>=gm.target&&gm.ready>=gm.target){
  const lag=P.skills.filter(s=>['魔侍祭司','元素要害'].includes(s.name)&&Number(s.level)&&+s.level<gm.target);
  if(lag.length)push('secondary','提升'+lag.map(s=>s.name).join('、'),'当前智慧可用 '+gm.target+' 级 · 检查宝石库存')
 }
 if(!bad.length&&gaps.chaos)push('chaos','逐步补混沌抗性',P.res[3]+'% → '+targets.chaos+'% · 差 '+gaps.chaos+'%','market','找装备');
 for(const [k,l] of [['es','能量护盾'],['life','生命']])if(gaps[k])push(k,'提高'+l,P[k]+' → '+targets[k]+' · 阶段目标还差 '+gaps[k],'market','找装备');
 for(const m of missing.filter(m=>m.priority>=10))t.push(m.data);
 if(gm&&gm.current>=gm.target&&gm.next&&P.int<gm.next[1])push('later','为 '+(gm.target+1)+' 级灵体预留智慧',gm.next[0]+' 级可用 · 届时还需 '+(gm.next[1]-P.int)+' 点智慧');
 return t
}
// Adapted from Exiled Exchange 2. See EE2-NOTICE.txt; retain upstream keys
// so a mixed modifier contributes once to each of its affected stats.
const RESISTANCES_INFO = [
  {
    ref: "#% to All Resistances",
    elements: ["fire", "cold", "lightning"],
    chaos: true,
  },
  {
    ref: "#% to all Elemental Resistances",
    elements: ["fire", "cold", "lightning"],
  },
  { ref: "#% to Fire Resistance", elements: ["fire"] },
  { ref: "#% to Cold Resistance", elements: ["cold"] },
  { ref: "#% to Lightning Resistance", elements: ["lightning"] },
  {
    ref: "#% to Fire and Lightning Resistances",
    elements: ["fire", "lightning"],
  },
  { ref: "#% to Fire and Cold Resistances", elements: ["fire", "cold"] },
  {
    ref: "#% to Cold and Lightning Resistances",
    elements: ["cold", "lightning"],
  },
  { ref: "#% to Chaos Resistance", elements: [], chaos: true },
  {
    ref: "#% to Fire and Chaos Resistances",
    elements: ["fire"],
    chaos: true,
  },
  {
    ref: "#% to Cold and Chaos Resistances",
    elements: ["cold"],
    chaos: true,
  },
  {
    ref: "#% to Lightning and Chaos Resistances",
    elements: ["lightning"],
    chaos: true,
  },
];

const ATTRIBUTES_INFO = [
  { ref: "# to all Attributes", attributes: ["str", "dex", "int"] },
  { ref: "# to Strength", attributes: ["str"] },
  { ref: "# to Dexterity", attributes: ["dex"] },
  { ref: "# to Intelligence", attributes: ["int"] },
  { ref: "# to Strength and Intelligence", attributes: ["str", "int"] },
  { ref: "# to Strength and Dexterity", attributes: ["str", "dex"] },
  { ref: "# to Dexterity and Intelligence", attributes: ["dex", "int"] },
];
const resistanceGroups=RESISTANCES_INFO.map(x=>[...x.elements.map(k=>({fire:'fire',cold:'ice',lightning:'light'})[k]),...(x.chaos?['chaos']:[])]);
const attrGroups=ATTRIBUTES_INFO.map(x=>x.attributes);
const statText=line=>line.normalize('NFKC').replace(/−/g,'-').replace(/\s/g,'').replace(/\((?:implicit|rune|desecrated|fractured|crafted|explicit|enchant|mutated|augmented)\)$/i,'');
// Global exemptions and changes to resistance rules cannot be rebuilt by
// applying flat deltas. An item's own "穿戴对人物属性无需求" remains local.
function unsafeReplacement(g){
 for(const line of g?.mods||[]){
  if(typeof line!=='string')continue;
  const t=statText(line);
  if(/^(?:(?:你的)?(?:所有属性|全属性|力量|敏捷|智慧|属性)(?:提高|降低)\d+%|[+-]?\d+%(?:所有属性|全属性|力量|敏捷|智慧))$/.test(t)||
     /(?:装备和技能宝石|装备|物品|技能宝石|辅助宝石|宝石)(?:的|对)?(?:人物)?属性(?:无需求|需求(?:降低|提高|增加|减少|为0|归零|减半))/.test(t)||
     /^(?:skillgems|supportgems|gems|items)havenoattributerequirements$/i.test(t))
   return '改变属性倍率或需求，需手动核对';
  if(!line.includes('抗性'))continue;
  if(/^(?:你)?(?:没有|不具有|不拥有)(?:所有|全部)?(?:元素|火焰|冰霜|闪电|混沌)?抗性$/.test(t)||
     /^(?:你的)?(?:所有|全部)?(?:元素|火焰|冰霜|闪电|混沌)?抗性(?:归零|(?:固定为|视为|为)0%?|不生效|无效|不对承受的.*伤害生效)$/.test(t)||
     /^(?:(?:你|玩家)的)?(?:所有|全部)?(?:元素|火焰|冰霜|闪电|混沌)?抗性上限(?:固定)?为[+-]?\d+%$/.test(t))
   return '改变抗性机制，需手动核对'
 }
 return ''
}
function rollStats(m,out,v){
 const res=m.includes('抗性');
 if(res){
  // Only a complete unconditional roll counts. A resistance mentioned in
  // low-life, per-item or Abyssal Wasting text is not a permanent bonus.
  const t=statText(m);
  const start=/^([+-]?\d+(?:\.\d+)?)%(.+)$/.exec(t);
  const end=/^(.+?)(提高|增加|降低|减少)?([+-]?\d+(?:\.\d+)?)%$/.exec(t);
  if(!start&&!end)return;
  m=start?start[2]:end[1];
  if(!/^(?:所有|全部|全|(?:所有|全部|全)?元素|(?:火焰|冰霜|闪电|混沌)(?:[与和、及](?:火焰|冰霜|闪电|混沌))*)抗性$/.test(m))return;
  v=start?Number(start[1]):/降低|减少/.test(end[2])?-Math.abs(Number(end[3])):Number(end[3])
 }
 if(!res){
  if(!/力量|敏捷|智慧|属性/.test(m))return;
  const {singleRoll}=typeof module!=='undefined'?require('./transition-core.js'):transitionCore;
  const roll=singleRoll(m);
  if(!roll?.flatAttribute)return;
  m=roll.label;
  v=roll.n
 }
 const keys=res?['fire','ice','light','chaos']:['str','dex','int'];
 const affected=res?(/所有抗性|全部抗性|全抗性/.test(m)?keys:m.includes('元素抗性')?keys.slice(0,3):keys.filter((k,i)=>m.includes(resNames[i]))):
  (m.includes('属性')?keys:keys.filter((k,i)=>m.includes(['力量','敏捷','智慧'][i])));
 const source=(res?resistanceGroups:attrGroups).find(g=>g.length===affected.length&&g.every(k=>affected.includes(k)));
 for(const k of source||affected)out[k]+=v
}
function itemValues(g){
 const out=Object.fromEntries(Object.keys(tradeNames).map(k=>[k,0]));
 if(!g)return out;
 out.es=Number((g.props||'').match(/能量护盾\s*[:：]?\s*([0-9,]+)/)?.[1]?.replace(/,/g,'')||0);
 for(let m of g.mods){
  if(/羁绊|每[有点个]|每\s*\d+|附近|队友|友军|伙伴|扈从|召唤生物(?!技能等级)|期间|时，|有几率|当你|若你|咒符生效/.test(m))continue;
  const v=Number(m.match(/[+-]?\d+(?:\.\d+)?/)?.[0]||0);
  rollStats(m,out,v);
  if(m.includes('所有召唤生物技能等级'))out.minion+=v;
  if(m.includes('移动速度提高'))out.move+=v;
  if(m.includes('能量护盾上限提高')&&m.includes('%'))out.esRate+=v;
  if(m.includes('生命上限')&&!m.includes('%'))out.life+=v;
  if(m.includes('精魂')&&!m.includes('%'))out.spirit+=v
 }
 return out
}
function marketGear(){
 // Only set I has a supported offhand category. Do not present it as a
 // replacement for set II or for an unknown active weapon set.
 const group=weaponGroup(P);
 const items=P.gear.filter(g=>Object.hasOwn(cats,g.slot)&&(!groupOf(g)||groupOf(g)===group));
 if(!items.length)return items;
 const missing=['Ring','Ring2','Belt','Gloves','Boots','Helm','BodyArmour','Amulet'].filter(k=>!items.some(g=>g.slot===k));
 return [...items,...missing.map(slot=>({slot,empty:true,name:'分享未显示此部位',props:'',base:'',mods:[],runes:[]}))]
}
function protect(g){
 if(g.empty)return '';
 // Losing a declared source is unsafe even with incomplete item details.
 // Only grantsSkill's two-sided evidence can waive the skill requirement.
 if(P.skills?.some(s=>s.grantedBy&&s.grantedBy===g.slot))return '装备授予技能';
 if(P.skills?.some(s=>Array.isArray(s.grantSources)&&s.grantSources.includes(g.slot)))return '授予技能来源待核';
 const unsafe=unsafeReplacement(g);
 if(unsafe)return unsafe;
 if(['法师之血','卡兰德之触','斯瓦林','溃灭之阵','圣洁君临'].includes(g.name)||g.mods?.some(m=>/映射另一枚戒指|配置\s*庞大侍从/.test(m)))return '流派机制';
 if(g.slot==='Offhand'&&!/法器|盾牌|轻盾|箭袋/.test(g.kind||g.props||''))return '非防具副手';
 if(/永恒紧缩之戒/.test(g.name)||g.mods?.some(m=>/在场的友军|附近的友军|友方.*额外|获得等同于.*额外.*伤害|伤害转换|伤害转化为/.test(m)))return '流派机制';
 return ''
}
function upgradePlan(){
 const {job,gaps}=buildNeeds(),attr=['int','str','dex'],cost={Ring:0,Ring2:0,Belt:5,Gloves:9,Boots:11,Helm:13,Offhand:12,BodyArmour:16,Amulet:18};
 const goals=[...rkeys.slice(0,3).sort((a,b)=>gaps[b]-gaps[a]),...attr,'chaos','es','life'].filter(k=>gaps[k]>0);
 const options=[];
 for(const g of marketGear()){
  if(prefs().strategy?.locked?.includes(g.slot)||protect(g))continue;
  const old=itemValues(g),slot=g.slot,ring=slot.startsWith('Ring'),jewel=ring||slot==='Amulet';
  const guard=cost[slot]-(g.empty?40:0)+(job.special&&(old.minion||old.spirit)?100:0)+(old.minion?24:0)+(old.spirit?25:0)+Math.min(14,(old.int+old.dex+old.str)*.45);
  const canShield=!!old.es||['Helm','Gloves','Boots','BodyArmour'].includes(slot)||g.kind==='法器';
  if(slot==='Offhand'&&!/法器|盾牌|轻盾/.test(g.kind||g.props))continue;
  function possible(k){
   if(k==='es')return canShield;
   if(k==='life')return slot!=='Offhand'||!!old.life;
   if(attr.includes(k))return jewel||old[k]>0||slot==='Belt'&&k==='str'||slot==='Helm'&&k==='int'||slot==='Gloves'&&k==='dex'||k==='int'&&canShield;
   return true
  }
  // Rank a combined fix and a focused alternative for this slot.
  const variants=[];
  for(const first of goals){
   const v={...old},gains={};
   for(const k of [first,...goals.filter(key=>key!==first)]){
    if(!possible(k))continue;
    if(k!==first&&(['es','life'].includes(k)||['es','life'].includes(first)||Object.keys(gains).length>=2))continue;
    if(k==='chaos'&&goals.some(x=>rkeys.slice(0,3).includes(x)))continue;
    const cap=k==='es'?Math.min(gaps[k],slot==='BodyArmour'?100:60):k==='life'?Math.min(gaps[k],60):k==='chaos'?32:attr.includes(k)?(jewel?40:32):(ring?70:48);
    const delta=Math.max(0,Math.min(gaps[k],['life','es'].includes(k)?cap:cap-old[k]));
    if(!delta)continue;
    const priceSlots=[...rkeys,...attr,'minion'].filter(s=>v[s]||s===k).length;
    if(!['es','life'].includes(k)&&priceSlots>(jewel?4:3))continue;
    v[k]+=delta;gains[k]=delta;
    if(first==='es'||first==='life')break
   }
   if(!Object.keys(gains).length||!gains[first])continue;
   const score=Object.entries(gains).reduce((a,[k,n])=>a+(k==='es'||k==='life'?33:k==='chaos'?35:attr.includes(k)?60:110)*Math.min(1,n/gaps[k]),0)-guard-Object.values(v).filter(Boolean).length*2;
   const missing=goals.filter(k=>rkeys.slice(0,3).includes(k)||attr.includes(k))
      .filter(k=>gaps[k]>(gains[k]||0));
   const left=missing.map(k=>tradeNames[k].replace('总','')+'差 '+(gaps[k]-(gains[k]||0))+(rkeys.includes(k)?'%':'')).join(' · ');
   const coversElements=missing.every(k=>!rkeys.includes(k))&&goals.some(k=>rkeys.slice(0,3).includes(k));
   const difficulty=Object.values(v).filter(n=>n>0).length;
   variants.push({g,v,gains,left,score:score+(coversElements?65:0)-Math.max(0,difficulty-3)*12});
  }
  if(variants.length)options.push(variants.sort((a,b)=>b.score-a.score)[0])
  else if(g.empty)options.push({g,score:1,v:old,gains:{},left:'先核对游戏内是否空缺'})
 }
 const ranked=options.sort((a,b)=>b.score-a.score);
 const picks=[];
 for(const item of ranked){
  if(picks.some(p=>cats[p.g.slot]===cats[item.g.slot]))continue;
  picks.push(item);if(picks.length===3)break
 }
 return {picks,goals,gaps}
}

return {db,setDB,gemFacts,lookupGem,dbInput,supportStats,dataPoB,levels,tradeNames,cats,rkeys,vocation,gemGoal,buildNeeds,activeRequirements,coreLinks,skillGap,linkText,gemHint,hintFor,actions,itemValues,upgradePlan,marketGear,protect,unsafeReplacement}
}
if(typeof module!=="undefined")module.exports=createRules;

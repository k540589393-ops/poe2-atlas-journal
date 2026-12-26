'use strict';
// Only for a fresh, trusted pob4agents2 0.2.9 conversion. Never migrate an
// arbitrary user's PoB XML. PoB2 e149e23a reads these from the 1_0 tree.
const campaign=require('./campaign.js');
const graph=require('./passive-core.js');
function check(ok,why='转换器的天赋树结构与国服 1.0 不一致，已停止试算。'){
 if(!ok)throw Object.assign(Error(why),{publicMessage:why})
}
const oldFixed=new Map([
 ['Act 1ClearfellBeira',34570],['Act 1FreythornKing In The Mists',46213],['Act 1Ogham ManorCandlemass',17386],
 ['Act 2Spires of DesharSisters of Garukhan Shrine',49308],['Act 3Azak BogIgnagduk',14354],
 ["Act 3Jiquani's MachinariumBlackjaw",49123],['Act 4Eye of HinekoraSilent Hall',9654],
 ['Interlude 2Khari CrossingMolten Shrine',48343],['Interlude 3Kriar VillageLythara',55625]
]);
const oldChoices=new Set(['Act 2Valley of the TitansMedallion','Act 3Venom CryptsVenom Draught',
 'Act 4Eye of HinekoraTribal Medicine',...['Tawhoa','Tasalio','Ngamahu'].map(n=>"Act 4Halls Of The Dead"+n+"'s Test"),
 'Act 4Abandoned PrisonGoddess of Justice','Interlude 2QimahSeven Pillars']);
// Exact translations emitted into customMods by quest_stats (fixed
// rewards) and skill_overrides (choices). Never infer a quest from a stat.
const translated=[
 [34570,'+10% to Cold Resistance'],[49308,'+10% to Lightning Resistance'],[49123,'+10% to Fire Resistance'],
 [46213,'+30 to Spirit'],[14354,'+30 to Spirit'],[55625,'+40 to Spirit'],[7753,'+10 to Spirit'],
 [17386,'+20 to maximum Life'],[9654,'5% increased maximum Mana'],[48343,'5% increased maximum Life'],
 [44745,'+5% to all Elemental Resistances'],[57906,'5% increased maximum Life','5% increased maximum Mana'],
 [59392,'+1 Charm Slot','30% increased Charm Charges gained'],
 [53229,'+1 Charm Slot','30% increased Charm Effect Duration'],
 [51539,'25% increased Stun Threshold'],[1322,'30% increased Elemental Ailment Threshold'],
 [23584,'25% increased Mana Regeneration Rate'],
 [53541,'30% increased Armour, Evasion and Energy Shield','30% increased Global Armour, Evasion and Energy Shield'],
 [28333,'+15% of Armour also applies to Elemental Damage','Gain Deflection Rating equal to 12% of Evasion Rating',
  '12% faster start of Energy Shield Recharge'],
 [27836,'+5 to Dexterity'],[24890,'+5% to Lightning Resistance'],[29191,'+5 to Intelligence'],[37405,'+5% to Cold Resistance'],
 [28411,'+5 to Strength'],[47471,'+5% to Fire Resistance'],[37114,'30% increased Life Recovery from Flasks'],
 [57480,'30% increased Mana Recovery from Flasks']
];
// Match only within the allocated parent. Effect IDs are common to the
// CN PassiveSkills rows and PoB2 1_0 options. Node 15622 has four identical
// labels: a name is insufficient to select one.
const variants={
 635:{红刃:19007,静风:19993,布琳洛特:20051},
 3781:{火焰编织:63530,冰霜编织:48096,闪电编织:53592,解析:42427},
 11312:{夜幕:176,无踪幽影:7897},15622:{},
 18158:{臣服贝达特:60556,臣服咕尔:14424,臣服科塔席:10155},
 30726:{乌旗守卫训练:19496,角斗士:49529,陋巷机谋:52303},
 36189:{马拉克斯战旗领主:20710,卡鲁战旗领主:21650,瓦尔战旗领主:44073,艾兹麦战旗领主:55212,卡古兰战旗领主:4106},
 42151:{马雷格罗的完美:15108,伊泽洛的原型:42117,卡迪甘的杰作:54955},
 42416:{狙击:59542,零点射击:41875},52121:{正义圣战:48839,信仰圣战:996},
 52395:{力量的选择:664,魔力的选择:26283,生命的选择:56331},
 57008:{克制:60964,丰饶:14514,诱敌反击:25284},
 57141:{爆破灵药:38004,碎冰灵药:18940,雷鸣灵药:56618,酸性灵药:58379,创伤灵药:9710},
 60287:{强化植入体:32952,运动植入体:63259,神经植入体:37397}
};
const valid=n=>Number.isInteger(n)&&n>0&&n<=65535;
function ids(raw){
 check(typeof raw==='string'&&/^(?:\d{1,5}(?:,\d{1,5})*)?$/.test(raw));
 const out=raw?raw.split(',').map(Number):[];
 check(out.length<=512&&out.every(valid));return out
}
function cleanConfig(xml,rows,diag){
 const old=new Set(),byKey=new Map(rows.map(x=>[x.key,x]));
 const problem='旧版任务选项与档案不符，无法排除重复奖励，已停止试算。';
 const clean=xml.replace(/<Input\s+name="quest([^"]+)"\s+(boolean|string)="([^"]*)"\s*\/>/g,(_,name,type,value)=>{
  name=name.replace(/&apos;|&#39;/g,"'");
  const key=oldFixed.get(name);
  check(!old.has(name)&& (key?type==='boolean'&&value===String(byKey.has(key)):
   oldChoices.has(name)&&type==='string'&&value===''),problem);
  old.add(name);return ''
 });
 check(!/<Input\b[^<>]*\bname=["']quest/i.test(clean),problem);
 diag.removedInputs=old.size;
 const tags=clean.match(/<Input\b[^<>]*\bname="customMods"[^<>]*>/g)||[];
 if(!tags.length)return clean;
 check(tags.length===1,problem);
 const tag=tags[0],match=/^<Input\s+name="customMods"\s+string="([^"]*)"\s*\/>$/.exec(tag);
 check(match,problem);
 const lines=match[1].split(/\r?\n|&#(?:10|x[aA]);/),retained=[],counts=new Map();
 for(const line of lines){
  const stat=line.trim().replace(/\s+/g,' ').toLowerCase();
  const possible=translated.filter(([, ...labels])=>labels.some(k=>k.toLowerCase()===stat))
   .map(([id])=>campaign.facts([id]).rows[0]).filter(x=>byKey.has(x.key));
  if(!possible.length){retained.push(line);continue}
  const confirmed=possible.filter(x=>!byKey.get(x.key).id||byKey.get(x.key).id===x.id);
  // Two skulls each grant 30 Spirit. The same Life or Mana modifier can
  // also belong to two distinct quests. Do not discard an unexplained third.
  const seen=(counts.get(stat)||0)+1;
  check(old.size>0&&seen<=new Set(confirmed.map(x=>x.key)).size,problem);
  counts.set(stat,seen);
  diag.removedCustom++
 }
 if(!diag.removedCustom)return clean;
 return clean.replace(tag,()=>retained.some(x=>x.trim())?'<Input name="customMods" string="'+retained.join('\n')+'"/>':'')
}
function prepareQuests(xml,profile){
 const t=profile?.talents;
 check(t&&!t.stale&&Array.isArray(t.allocated),'缺少当前天赋及任务档案，请重新同步后试算。');
 const lists=[t.allocated,t.set1??[],t.set2??[]];
 check(lists.every(a=>Array.isArray(a)&&a.every(valid)&&a.length<=512));
 const active=new Set(lists.flat());
 check(typeof xml==='string'&&xml.length<=1200000&&!/<[!?]/.test(xml));
 const specs=xml.match(/<Spec\b[^<>]*>/g)||[];
 check(specs.length===1&&/\btreeVersion="1_0"/.test(specs[0])&&
  (xml.match(/<\/Spec>/g)||[]).length===1&&(xml.match(/<Overrides\b/g)||[]).length===1&&
  (xml.match(/<\/Overrides>/g)||[]).length===1&&xml.indexOf('<Overrides>')>xml.indexOf(specs[0])&&
  xml.indexOf('</Overrides>')>xml.indexOf('<Overrides>')&&xml.indexOf('</Overrides>')<xml.indexOf('</Spec>'));
 const spec=specs[0],nodeList=ids(spec.match(/\bnodes="([^"]*)"/)?.[1]),exported=new Set(nodeList);
 const mismatch='档案与转换器导出的天赋或武器组不一致，请重新同步。';
 check([...active].every(k=>campaign.known(k)||exported.has(k))&&
  [...exported].every(k=>campaign.known(k)||active.has(k)),mismatch);
 for(const n of [1,2]){
  const marker=xml.match(new RegExp('<WeaponSet'+n+'\\b[^<>]*>','g'))||[];
  check(marker.length<=1);
  const set=new Set(marker.length?ids(marker[0].match(/\bnodes="([^"]*)"/)?.[1]):[]);
  check(set.size===new Set(lists[n]).size&&lists[n].every(k=>set.has(k)&&!campaign.known(k)),mismatch)
 }
 const {rows,sum}=campaign.facts([...active],t.rewards);
 const expected=rows.filter(x=>x.id).map(x=>x.key===x.id?{id:x.key}:{id:x.key,effectId:x.id})
  .sort((a,b)=>a.id-b.id);
 const diag={applied:expected.length,restored:0,choices:expected.filter(x=>x.effectId).length,
  unresolved:rows.filter(x=>!x.id).map(x=>x.name),removedInputs:0,removedCustom:0,variants:0,attributes:0,expected};
 const known=new Set(rows.map(x=>x.key));
 for(const id of exported)if(campaign.known(id))check(known.has(campaign.facts([id]).rows[0].key),mismatch);
 const chosen=new Map(expected.filter(x=>x.effectId).map(x=>[x.id,x.effectId]));
 const inserted=[],existing=new Map();
 for(const tag of xml.match(/<VariantOverride\b[^<>]*>/g)||[]){
  const id=Number(tag.match(/\bnodeId="(\d+)"/)?.[1]),effect=Number(tag.match(/\beffectId="(\d+)"/)?.[1]);
  check(valid(id)&&valid(effect)&&exported.has(id)&&!existing.has(id)&&tag.endsWith('/>'),mismatch);
  if(campaign.known(id))check(chosen.get(id)===effect,mismatch);
  existing.set(id,effect)
 }
 for(const {id,effectId} of expected)if(!exported.has(id)||effectId&&!existing.has(id))diag.restored++;
 for(const id of active)if(Object.hasOwn(variants,id)){
  const key=t.names?.[id];
  if(!Object.hasOwn(variants[id],key)){diag.unresolved.push(graph.lookup(id)?.name||'升华选项');continue}
  chosen.set(id,variants[id][key]);diag.variants++
 }
 for(const [id,effect] of chosen){
  if(existing.has(id))check(existing.get(id)===effect,mismatch);
  else inserted.push('<VariantOverride nodeId="'+id+'" effectId="'+effect+'"/>')
 }
 const attrs=xml.match(/<AttributeOverride\b[^<>]*>/g)||[];
 check(attrs.length<=1);
 const fields=['str','dex','int'],byAttr=new Map(),add={str:[],dex:[],int:[]};
 if(attrs.length)for(const stat of fields){
  for(const id of ids(attrs[0].match(new RegExp('\\b'+stat+'Nodes="([^"]*)"'))?.[1])){
   check(!byAttr.has(id)&&exported.has(id)&&!campaign.known(id),mismatch);
   byAttr.set(id,stat)
  }
 }
 for(const id of active){
  if(campaign.known(id)||!graph.lookup(id)?.attribute)continue;
  const selected=fields.filter(k=>t.overrides?.[id]?.[k]===5);
  if(selected.length!==1){
   if(!byAttr.has(id))diag.unresolved.push('属性节点 #'+id);
   continue
  }
  const stat=selected[0];
  if(byAttr.has(id))check(byAttr.get(id)===stat,mismatch);
  else add[stat].push(id);
  diag.attributes++
 }
 let out=cleanConfig(xml,rows,diag);
 const nodes=[...new Set([...nodeList.filter(k=>!campaign.known(k)),...expected.map(x=>x.id)])];
 out=out.replace(spec,()=>spec.replace(/\bnodes="[^"]*"/,'nodes="'+nodes.join(',')+'"'));
 if(fields.some(k=>add[k].length)){
  const tag='<AttributeOverride '+fields.map(k=>k+'Nodes="'+[...byAttr].filter(([,a])=>k===a).map(([id])=>id)
   .concat(add[k]).join(',')+'"').join(' ')+'/>';
  if(attrs.length){check(attrs[0].endsWith('/>'));out=out.replace(attrs[0],tag)}
  else inserted.push(tag)
 }
 if(inserted.length)out=out.replace('</Overrides>',inserted.join('')+'</Overrides>');
 diag.summary='国服 1.0 任务 '+diag.applied+' 组，含 '+diag.choices+' 个已选分支。剧情精魂 +'+(sum.spirit||0)+
  '，火、冰、电抗各加 '+[sum.fire||0,sum.ice||0,sum.light||0].join(' / ')+' 个百分点。'+
  (diag.removedCustom?'已去重 '+diag.removedCustom+' 行旧奖励。':'')+
  (diag.unresolved.length?'另有 '+diag.unresolved.length+' 项待核。':'');
 return {xml:out,diagnostics:diag}
}
module.exports={prepareQuests};

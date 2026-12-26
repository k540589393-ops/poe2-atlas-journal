'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {prepareQuests}=require('../pob28-quests.cjs');
const campaign=require('../campaign.js'),w=require('../wegame-pob.cjs'),p=require('../pob.cjs');
const fixed=[34570,49308,49123,46213,14354,55625,17386,9654,48343,44745,7753,57906];
const selected={22820:59392,52660:23584,61963:53541,30762:27836,61559:37405,7855:47471,64768:57480};
const all=[...fixed,...Object.keys(selected).map(Number)];
const profile=(allocated,extras={})=>({level:81,talents:{allocated,set1:[],set2:[],...extras}});
const input=(name,value='string=""')=>'<Input name="quest'+name+'" '+value+'/>';
const custom=lines=>'<Input name="customMods" string="'+lines.join('\n')+'"/>';
const xml=(nodes=[],config='',variants='',sets=[[],[]])=>p.example.replace('</PathOfBuilding2>',
 '<Tree activeSpec="1"><Spec treeVersion="1_0" nodes="'+nodes.join(',')+'" masteryEffects="">'+
 '<WeaponSet1 nodes="'+sets[0].join(',')+'"/><WeaponSet2 nodes="'+sets[1].join(',')+'"/>'+
 '<Overrides><AttributeOverride strNodes="" dexNodes="" intNodes=""/>'+variants+'</Overrides></Spec></Tree>'+
 '<Config><ConfigSet id="1">'+config+'</ConfigSet></Config></PathOfBuilding2>');
const variant=(node,effect)=>'<VariantOverride nodeId="'+node+'" effectId="'+effect+'"/>';
const legacy=input('Act 1FreythornKing In The Mists','boolean="true"')+
 input('Act 4Halls Of The DeadTawhoa&apos;s Test')+input('Interlude 2QimahSeven Pillars');
const oldMods=['+5% to Cold Resistance','30% increased Mana Recovery from Flasks','+5 to Dexterity',
 '30% increased Armour, Evasion and Energy Shield','30% increased Charm Charges gained','+1 Charm Slot',
 '25% increased Mana Regeneration Rate','+5% to Fire Resistance'];
const questStats=['+30 精魂','+30 精魂','+40 精魂','+10 精魂','+20 生命上限','所有元素抗性 +5%',
 '闪电抗性 +10%','火焰抗性 +10%','冰霜抗性 +10%','生命上限提高 5%','魔力上限提高 5%',
 '生命上限提高 5%','魔力上限提高 5%'];
const refused=fn=>assert.throws(fn,e=>e.publicMessage&&e.publicMessage===e.message&&!e.message.includes('PRIVATE'));

test('1_0 任务按原生父节点和选项写入，布尔项、空选项及旧词缀只清除一次',()=>{
 const doc=xml([7753,57906,44745],legacy+custom([...oldMods,'12% increased Spell Damage']));
 const player=profile(all,{rewards:selected}),before=structuredClone(player);
 const {xml:out,diagnostics:d}=prepareQuests(doc,player);
 assert.deepEqual(player,before);
 assert.deepEqual([d.applied,d.choices,d.restored,d.removedInputs,d.removedCustom],[19,7,16,3,8]);
 assert.deepEqual(d.unresolved,[]);
 assert.match(d.summary,/精魂 \+110/);
 assert.match(d.summary,/20 \/ 20 \/ 15/);
 assert.doesNotMatch(out,/name="quest/);
 assert.ok(out.includes(custom(['12% increased Spell Damage'])));
 assert.equal((out.match(/<VariantOverride /g)||[]).length,7);
 const nodes=out.match(/<Spec\b[^>]* nodes="([\d,]*)"/)[1].split(',').map(Number);
 assert.deepEqual(nodes,[...all].sort((a,b)=>a-b));
 assert.deepEqual(d.expected,nodes.map(id=>selected[id]?{id,effectId:selected[id]}:{id}));
 for(const [k,v] of Object.entries(selected))assert.ok(out.includes(variant(k,v)));
 const again=prepareQuests(out,player);
 assert.equal(again.xml,out);
 assert.equal(again.diagnostics.restored,0);
 assert.deepEqual(again.diagnostics.expected,d.expected);
});
test('固定任务按已确认的相同奖励次数去重，保留未匹配的独立词缀',()=>{
 const player=profile([46213,14354,34570,48343,57906]);
 const mods=['+30 to Spirit','+30 to Spirit','+10% to Cold Resistance','5% increased maximum Life',
  '5% increased maximum Life','5% increased maximum Mana'];
 const independent=['+10% to Fire Resistance','+10 to Spirit','+22 to maximum Life','15% increased Spell Damage'];
 const doc=xml([57906],legacy+custom([...mods,...independent]));
 const result=prepareQuests(doc,player);
 assert.equal(result.diagnostics.removedCustom,mods.length);
 assert.ok(result.xml.includes(custom(independent)));
 assert.match(result.diagnostics.summary,/精魂 \+60/);
 assert.equal(prepareQuests(result.xml,player).xml,result.xml);
 refused(()=>prepareQuests(xml([57906],legacy+custom([...mods,'+30 to Spirit'])),player));
});
test('34 个国服标记全部走统一的任务分组，不把子选项当成额外天赋点',()=>{
 const markers=Array.from({length:65536},(_,i)=>i).filter(campaign.known);
 assert.equal(markers.length,34);
 for(const id of markers){
  const [row]=campaign.facts([id]).rows;
  const r=prepareQuests(xml([id]),profile([id]));
  if(!row.id){
   assert.equal(r.diagnostics.applied,0);
   assert.deepEqual(r.diagnostics.unresolved,[row.name]);
   assert.ok(r.xml.includes('nodes=""'));continue
  }
  const expected={id:row.key};
  if(row.key!==id){
   expected.effectId=id;
   assert.ok(r.xml.includes(variant(row.key,id)));
  }
  assert.deepEqual(r.diagnostics.expected,[expected]);
  assert.match(r.xml,new RegExp('<Spec[^>]* nodes="'+row.key+'"'))
 }
 const duplicates=prepareQuests(xml([7855,47471]),profile([7855,47471],{rewards:{7855:47471}}));
 assert.deepEqual(duplicates.diagnostics.expected,[{id:7855,effectId:47471}]);
});
test('歧义分支留空，不根据英文词缀反推。未知角色或技能文本不进入诊断',()=>{
 const player=profile([64768,7855,47471,28411,15622],{names:{15622:'PRIVATE'},rewards:{64768:123}});
 player.account='PRIVATE';
 const r=prepareQuests(xml([15622,28411,47471],input('Act 4Abandoned PrisonGoddess of Justice')+
  custom(['30% increased Life Recovery from Flasks','+5 to Strength','PRIVATE'])),player);
 assert.deepEqual(r.diagnostics.expected,[]);
 assert.equal(r.diagnostics.unresolved.length,3);
 assert.doesNotMatch(JSON.stringify(r.diagnostics),/PRIVATE|<Input|<Spec/);
 assert.ok(r.xml.includes(custom(['PRIVATE'])));
 assert.doesNotMatch(r.xml,/VariantOverride|(?:Life Recovery|Strength)/)
});
test('骑士升华用已选分支编号，力量敏捷智慧只写入普通属性节点并保留武器组',()=>{
 const doc=xml([36189,52121,722,1140,1200],input('Act 1ClearfellBeira','boolean="false"'),'',[[722],[1140]]);
 const p=profile([36189,52121,1200,30762],{set1:[722],set2:[1140],names:{36189:'瓦尔战旗领主',52121:'信仰圣战'},
  rewards:{30762:27836},overrides:{722:{str:5},1140:{dex:5},1200:{int:5},30762:{dex:5}}});
 const out=prepareQuests(doc,p);
 assert.ok(out.xml.includes('<AttributeOverride strNodes="722" dexNodes="1140" intNodes="1200"/>'));
 assert.ok(out.xml.includes(variant(36189,44073))&&out.xml.includes(variant(52121,996)));
 assert.ok(out.xml.includes(variant(30762,27836)));
 assert.equal(out.diagnostics.variants,2);assert.equal(out.diagnostics.attributes,3);
 assert.match(out.xml,/<WeaponSet1 nodes="722"\/><WeaponSet2 nodes="1140"\/>/);
 assert.equal(prepareQuests(out.xml,p).xml,out.xml);
});
test('旧配置与档案冲突、树版本不符、未确认来源时停止，不返回改写结果',()=>{
 const base=xml([],legacy),player=profile([46213,30762],{rewards:{30762:27836}});
 for(const doc of [
  base.replace('1_0','0_5'),base.replace('true"/>','false"/>').replace('boolean="true"','boolean="false"'),
  base.replace('string=""','string="PRIVATE"'),base.replace('Seven Pillars','PRIVATE'),
  base.replace('</Spec>','</Spec><Spec></Spec>'),base.replace('<Overrides>','<Overrides/><Overrides>'),
  xml([],legacy+custom(['+5% to Lightning Resistance'])),xml([30762],legacy,variant(30762,24890)),
  xml([30762],legacy,variant(30762,27836).repeat(2)),xml([49123],legacy),xml([722],legacy)
 ])refused(()=>prepareQuests(doc,player));
 refused(()=>prepareQuests(base,null));
 refused(()=>prepareQuests(base,profile([46213],{stale:true})));
 refused(()=>prepareQuests(xml([722]),profile([722],{set1:[722]})));
 refused(()=>prepareQuests(xml([722]).replace('strNodes=""','strNodes="722"'),profile([722],{overrides:{722:{dex:5}}})))
});

test('真实离线转换器把九项固定任务和七组分支从树中移除，适配后只保留原生奖励',
 {skip:process.platform!=='win32'||!w.ready(),timeout:90000},async t=>{
 const options={...selected,30762:24890};
 const overrides=Object.fromEntries(Object.entries(options).map(([k,id])=>[k,{name:campaign.facts([id]).rows[0].name}]));
 overrides[64768]={name:'正义女神',stats:['药剂的魔力回复提高 30%']};
 overrides[30762].stats=['闪电抗性 +5%'];
 const source=w.bundle({level:81,class_name:'Ranger'},[],[{baseType:'Spark',typeLine:'Spark',
  properties:[{name:'等级',values:[['17',0]]}]}],{hashes:all,skill_overrides:overrides,quest_stats:questStats},'[]');
 const talents=await require('../wegame-talents.cjs').readTalents(async()=>({talent_tree:source.talent_tree}),{role_id:1},'synthetic');
 const {code,counts}=await w.convert(source),raw=p.decode(code).xml;
 assert.equal(counts.quest,16);assert.equal(counts.tree,3);
 assert.equal(p.rewardOptions(raw).length,8);
 const result=prepareQuests(raw,{level:81,talents});
 assert.equal(result.diagnostics.applied,19);assert.equal(result.diagnostics.removedInputs,17);
 assert.equal(result.diagnostics.removedCustom,questStats.length+2);
 assert.doesNotMatch(result.xml,/name="quest|name="customMods/);
 assert.deepEqual(result.xml.match(/<Gem\b[^>]+>/g),raw.match(/<Gem\b[^>]+>/g));
 const ready=require('../pob28.cjs').available().versions.some(v=>v.version==='0.28.0'&&v.installed);
 await t.test('本机 v0.28.0 回读 19 组原生奖励，核对三抗与精魂且旧翻译不重复生效',{skip:!ready},async()=>{
  const report=await p.compare28({code,group:1},undefined,{level:81,talents});
  assert.deepEqual(report.audit28.quests.expected,result.diagnostics.expected);
  const {Spirit,FireResist,ColdResist,LightningResist}=report.before.map.sheet;
  assert.deepEqual([Spirit,FireResist,ColdResist,LightningResist],[110,-40,-40,-40])
 });
});

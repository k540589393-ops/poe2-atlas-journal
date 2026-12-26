'use strict';
// Synthetic only. Reproduce which actor owns a socketed attack, without
// creating a substitute minion or altering the engine's calculations.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {stage,snapshot}=require('./pob28-snapshot.cjs');

// Read-only inspection of the same mainEnv used by MCP calc_stats. Merely
// preserving skillMinionItemSet in the XML does not prove an actor used it.
const inspect=[
 'function handlers.atlas_squire_probe()',
 ' local player=build.calcsTab.mainEnv.player',
 ' local main=player.mainSkill',
 ' local group=build.skillsTab.socketGroupList[1]',
 ' local head=group.gemList[1]',
 ' local first=group.displaySkillList[1]',
 ' local output=build.calcsTab.mainOutput',
 ' local gear,linked={},{}',
 ' for i,set in ipairs(build.itemsTab.itemSets) do',
 '  local item=build.itemsTab.items[set["Weapon 1"].selItemId]',
 '  gear[i]=safeget(item,"weaponData",1,"PhysicalMin") or false',
 ' end',
 ' for gem in pairs(safeget(head,"supportEffect","isSupporting") or {}) do',
 '  table.insert(linked,gem.skillId)',
 ' end',
 ' table.sort(linked)',
 ' return {group=build.mainSocketGroup, source=group.source, head=head.skillId, linked=linked,',
 '  selected=main.activeEffect.grantedEffect.id,statSet=main.activeEffect.statSet.index,',
 '  actor=main.actor==player and "player" or "other", playerCombinedDPS=num(output.CombinedDPS),',
 '  playerWeaponMin=safeget(player,"weaponData1","PhysicalMin"), weaponMin=gear,',
 '  itemSelection=head.skillMinionItemSet, actionSelection=head.skillMinionSkill,',
 '  minionModels=#(first.minionList or {}), hasMinion=first.minion~=nil,',
 '  minionOutput=output.Minion~=nil, minionWeaponMin=safeget(first,"minion","weaponData1","PhysicalMin"),',
 '  minionAction=safeget(first,"minion","mainSkill","activeEffect","grantedEffect","id")}',
 'end'
].join('\n');

const gem=(name,id,variant,extra='',child='')=>{
 const start='<Gem nameSpec="'+name+'" gemId="Metadata/Items/'+id+'" variantId="'+variant+'" level="18" quality="0" enabled="true"'+extra;
 return child?start+'>'+child+'</Gem>':start+'/>';
};
const selector=n=>' skillMinionSkill="'+n+'" skillMinionSkillCalcs="'+n+'" skillMinionItemSet="2" skillMinionItemSetCalcs="2"';
const whirl=gem('Whirling Assault','Gems/SkillGemWhirlingAssault','WhirlingAssault');
const bell=n=>gem('Tempest Bell','Gem/SkillGemTempestBell','TempestBell','',
 '<StatSetIndex grantedEffect="TempestBellPlayer" index="'+n+'"/>');
const squire=(n,force)=>gem('Summon Squire','Gems/SkillGemAscendancySquireCompanion','SquireCompanion',force?selector(2):'')+whirl+bell(n);
// Manifest Weapon explicitly supports a minion item set. Its synthetic gem
// tests the readback API only, not an obtainable second ascendancy.
const manifest=gem('Manifest Weapon','Gem/SkillGemAscendancyManifestWeapon','ManifestWeapon',selector(1));
const weapon=(id,base)=>'<Item id="'+id+'">Rarity: RARE\nTest\nWrapped Quarterstaff\nItem Level: 80\nImplicits: 0\nAdds '+
 base+' to '+(base+4)+' Physical Damage\n+25% to Critical Damage Bonus</Item>';
const set=(id,item)=>'<ItemSet id="'+id+'" weaponSet="1"><Slot name="Ring 1" itemId="1"/>'+
 (item?'<Slot name="Weapon 1" itemId="'+item+'"/>':'')+'</ItemSet>';
function xml(gems,player,other,bound){
 return '<PathOfBuilding2><Build level="82" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006,14354,46213,55625"/></Tree>'+
  '<Items activeItemSet="1" weaponSet="1"><Item id="1">Rarity: RARE\nTest\nGold Ring\nItem Level: 80\nImplicits: 0\n+200 to all Attributes\n+300 to Spirit</Item>'+
  weapon(2,10)+weapon(3,210)+set(1,player)+set(2,other)+'</Items>'+
  '<Skills><Skill enabled="true" mainActiveSkill="1"'+(bound?' source="Tree:52006"':'')+'>'+gems+'</Skill></Skills></PathOfBuilding2>'
}
const attacks=[['whirl',2,1],['impact',3,2],['shockwave',3,3]];
const cases=[
 ['natural',squire(1,false),0,3,1],['forced',squire(1,true),0,3,1],
 ['unarmed',squire(1,true),0,3,2],['standalone',whirl,2,3,1,false],
 ['manifestWeak',manifest,2,2,1,false],['manifestStrong',manifest,2,3,1,false]
];
for(const [key,active,part] of attacks){
 for(const [label,a,b] of [['baseline',2,2],['secondOnly',2,3],['playerOnly',3,2]])
  cases.push([key+'_'+label,squire(part,true),a,b,active])
}
function run(dir){
 // dir is the disposable, verified copy created by snapshot.stage. Only
 // its local MCP adapter receives an extra query. All state changes use
 // the stock import_build and set_main_skill handlers.
 const entry=path.join(dir,'src/mcp_entry.lua'),source=fs.readFileSync(entry,'utf8');
 assert.equal(source.split('-- Main loop').length,2);
 fs.writeFileSync(entry,source.replace('-- Main loop',()=>inspect+'\n-- Main loop'));
 const commands=cases.flatMap(([,gems,a,b,activeSkill,bound=true])=>[
  {cmd:'import_build',xml:xml(gems,a,b,bound)},
  {cmd:'set_main_skill',group:1,activeSkill},{cmd:'atlas_squire_probe'}
 ]);
 const input=commands.map((req,i)=>JSON.stringify({...req,id:i+1})).join('\n')+'\n';
 const proc=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,windowsHide:true,timeout:90000,
  input,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
 if(proc.error||proc.status!==0)throw Error('隔离引擎未完成侍从对照。');
 const replies=proc.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
 if(replies.length!==commands.length||replies.some((r,i)=>r.id!==i+1||r.ok!==true))
  throw Error('导入、切换主技能或读取动作失败，无法判定侍从支持情况。');
 return Object.fromEntries(cases.map(([key],i)=>[key,replies[3*i+2].result]))
}
function verify(rows){
 const mins={0:false,2:17,3:217};
 for(const [key,,a,b,active,bound=true] of cases){
  const row=rows[key];
  assert.equal(row.group,1,key);
  assert.deepEqual(row.weaponMin,[mins[a],mins[b]],key);
  if(a)assert.equal(row.playerWeaponMin,mins[a],key);
  if(!bound)continue;
  assert.equal(row.source,'Tree:52006',key);
  assert.equal(row.head,'SquireCompanionPlayer',key);
  assert.deepEqual(row.linked,['TempestBellPlayer','WhirlingAssaultPlayer'],key);
  assert.equal(row.selected,['','SquireCompanionPlayer','WhirlingAssaultPlayer','TempestBellPlayer'][active],key);
  if(key!=='natural')assert.deepEqual([row.actionSelection,row.itemSelection],[2,2],key);
  assert.deepEqual([row.actor,row.minionModels,row.hasMinion,row.minionOutput],['player',0,false,false],key)
 }
 for(const row of [rows.manifestWeak,rows.manifestStrong]){
  assert.equal(row.selected,'ManifestWeaponPlayer');
  assert.ok(row.hasMinion&&row.minionModels>0&&row.minionAction);
  assert.equal(row.itemSelection,2);
  assert.equal(row.minionWeaponMin,row.weaponMin[1])
 }
 for(const [key,,part] of attacks){
  const trio=['baseline','secondOnly','playerOnly'].map(k=>rows[key+'_'+k]);
  assert.ok(trio.every(r=>r.statSet===part&&Number.isFinite(r.playerCombinedDPS)&&r.playerCombinedDPS>0),key);
  const [base,other,player]=trio.map(r=>r.playerCombinedDPS);
  assert.equal(other,base,key);
  assert.ok(player>base,key)
 }
 assert.equal(rows.unarmed.playerCombinedDPS,0);
 assert.equal(rows.standalone.selected,'WhirlingAssaultPlayer');
 assert.equal(rows.standalone.playerCombinedDPS,rows.whirl_baseline.playerCombinedDPS)
}
function probe(source){
 const rows=stage(source,run);
 const result={engine:snapshot.version,commit:snapshot.commit,status:'review-required',rows};
 try{verify(rows)}catch(e){
  if(e.code!=='ERR_ASSERTION')throw e;
  return {...result,note:'对照结果变化，请重新核对动作归属、装备来源和召唤物模型。',failure:e.message}
 }
 return {...result,status:'known-gap-reproduced',note:'在合成骑士上，组内旋风击及风雷钟两段的计算主体均为玩家。侍从实际输出未知。'}
}
if(require.main===module){
 try{
  const args=process.argv.slice(2);
  if(args.length&&(args[0]!=='--pob28'||args.length!==2))throw Error('用法 node tools/probe-native-squire.cjs [--pob28 源码绝对路径]');
  const result=probe(args[1]||path.join(require('../home.cjs'),'engines/pob28'));
  console.log(JSON.stringify(result,null,2));
  if(result.status==='review-required')process.exitCode=2
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={probe};

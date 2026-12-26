'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {driver28}=require('../pob28-driver.cjs');
const snapshot=require('../tools/pob28-snapshot.cjs');
const local=path.join(require('../home.cjs'),'engines/pob26/src/mcp_entry.lua');

test('0.28 驱动拒绝残缺或未经核验的 MCP 与旧适配器',()=>{
 const fragment=fs.readFileSync(path.join(__dirname,'../tools/pob/compare.lua'),'utf8');
 for(const value of [null,{},'',fragment,fragment+'\n-- Main loop'])
  assert.throws(()=>driver28(value),/v0\.26\.0/);
});

const calc=path.join(require('../home.cjs'),'engines/pob28/src/Modules/CalcPerform.lua');
if(fs.existsSync(local)&&fs.existsSync(calc))test('从旧版已安装驱动生成独立 0.28 入口，保留主组和技能回读',()=>{
 const old=fs.readFileSync(local,'utf8'),source=fs.readFileSync(calc),next=driver28(old,source);
 assert.throws(()=>driver28(old,Buffer.concat([source,Buffer.from('!')])),/需求源码/);
 assert.equal(driver28(old.replace(/\r?\n/g,'\r\n'),source),next);
 assert.throws(()=>driver28(next),/v0\.26\.0/);
 assert.throws(()=>driver28(old.replace('return result','return {}')),/v0\.26\.0/);
 assert.doesNotMatch(next,/data\.questRewards|req\.probe/);
 assert.match(next,/return nil,"reward28"/);
 assert.match(next,/questNodes=questNodes/);
 assert.match(next,/skillId=effect\.id, group=build\.mainSocketGroup/);
 assert.match(next,/result\.showAverage=data28\.showAverage and true or false/);
 assert.match(next,/if result\.showAverage then result\.averageDamage=num\(output\.AverageDamage\)/);
 assert.doesNotMatch(next,/if not unsupported then result\.dps=/);
 assert.equal(fs.readFileSync(local,'utf8'),old);
});

// Minimal artificial Knight, following tools/probe-squire-spirit.cjs.
// Intentionally over-reserve the three 30/30/40 Spirit quest nodes.
function knight(enabled,strong){
 const gem=(name,path,id,level=18,quality=0)=>
  '<Gem nameSpec="'+name+'" gemId="Metadata/Items/'+path+'" variantId="'+id+'" level="'+level+'" quality="'+quality+'" enabled="true"/>';
 const squire=gem('Summon Squire','Gems/SkillGemAscendancySquireCompanion','SquireCompanion')+
  gem('Whirling Assault','Gems/SkillGemWhirlingAssault','WhirlingAssault')+gem('Tempest Bell','Gem/SkillGemTempestBell','TempestBell');
 const legacy=gem('Enduring Legacy','Gems/SkillGemEnduringLegacyReservation','EnduringLegacyReservation')+
  gem('War Banner','Gem/SkillGemWarBanner','WarBanner',6,20)+gem('Defiance Banner','Gem/SkillGemDefianceBanner','DefianceBanner',12,20)+
  gem('Expanse','Gem/SupportGemExpanse','ExpanseSupport',1)+gem('Dread Banner','Gem/SkillGemDreadBanner','DreadBanner',17)+
  (strong?gem('Subjugation','Gem/SupportGemRefractionThree','RefractionSupportThree',1):'');
 return '<PathOfBuilding2><Build level="82" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006,14354,46213,55625"/></Tree>'+
  '<Items activeItemSet="1"><Item id="2">Rarity: UNIQUE\nThe Fallen Formation\nLamellar Mail\nItem Level: 80\nImplicits: 1\nGrants Skill: Level 18 Enduring Legacy\n+20 to Strength\n+20 to Dexterity</Item>'+
  '<ItemSet id="1"><Slot name="Body Armour" itemId="2"/></ItemSet></Items>'+
  '<Skills><Skill enabled="true" mainActiveSkill="1" source="Tree:52006">'+squire+'</Skill>'+
  '<Skill enabled="'+enabled+'" mainActiveSkill="1" slot="Body Armour" source="Item:2:The Fallen Formation, Lamellar Mail">'+legacy+'</Skill></Skills></PathOfBuilding2>'
}

// Explicit real-engine check. ATLAS_TEST_POB28 is an absolute path to the
// pinned LF source tree. stage verifies it and copies the trusted 0.26 host
// to a temporary directory. No user profile, game, converter or network.
if(process.env.ATLAS_TEST_POB28)test('0.28 合成角色保留原生任务，分步核对装备、天赋、符文、升级、辅助和配置',{timeout:100000},()=>{
 snapshot.stage(process.env.ATLAS_TEST_POB28,dir=>{
  const pob=require('../pob.cjs');
  fs.writeFileSync(path.join(dir,'src/mcp_entry.lua'),driver28(snapshot.ready(),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua'))));
  const active='<Gem nameSpec="Controlled Destruction" gemId="Metadata/Items/Gems/SupportGemControlledDestruction" variantId="ControlledDestructionSupport" level="1" quality="0" enabled="true"/>';
  const helm='Rarity: RARE\nTest\nKamasan Tiara\nItem Level: 81\nSockets: S\nRune: Glacial Rune\nImplicits: 1\n{enchant}{rune}+14% to Cold Resistance\n+22 to maximum Life';
  const items='<Items activeItemSet="1" weaponSet="1"><Item id="1">\n'+helm+'\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Helmet" itemId="1"/></ItemSet></Items>';
  const choice='<VariantOverride nodeId="7855" effectId="47471"/>';
  const tree='<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="2" ascendancyInternalId="" nodes="14354,46213,55625,7855"><Overrides>'+choice+'</Overrides></Spec></Tree>';
  const config='<Config><ConfigSet id="1"><CustomModifierBlock enabled="true" title="Test">+40 to maximum Life</CustomModifierBlock></ConfigSet></Config>';
  const xml=(extra='')=>pob.example.replace('</Skill>',active+'</Skill>').replace('</PathOfBuilding2>',items+extra+'</PathOfBuilding2>');
  const gear={slot:'Ring 1',raw:'Rarity: RARE\nTest\nGold Ring\nItem Level: 80\nImplicits: 0\n+200 to all Attributes\n+300 to Spirit\n+25% to Cold Resistance',quality:0,count:3};
  const plan={passives:{nodes:[{id:56651},{id:38143,attribute:'dex'},{id:43746,attribute:'int'}],available:4},
   runes:[{slot:'Helm',index:1,from:'Glacial Rune',to:'Greater Resolve Rune'}],
   supports:[{index:2,from:'Controlled Destruction',to:'Pierce II'}],upgrade:true,life:35,weaponSet:2};
  const request=(extra='',data={})=>pob.prepare({code:xml(extra),...data},false,true).request;
  const grant=(enabled,strong)=>pob.prepare({code:knight(enabled,strong)},false,true).request;
  // Positive controls for the same attacks as standalone player skills.
  const action=(part,inside=false)=>{
   const gem=part?'<Gem nameSpec="Tempest Bell" gemId="Metadata/Items/Gem/SkillGemTempestBell" variantId="TempestBell" level="18" quality="0" enabled="true"><StatSetIndex grantedEffect="TempestBellPlayer" index="'+part+'"/></Gem>':
    '<Gem nameSpec="Whirling Assault" gemId="Metadata/Items/Gems/SkillGemWhirlingAssault" variantId="WhirlingAssault" level="18" quality="0" enabled="true"/>';
   const code=knight(false,false).split('<Items')[0]+
    '<Items activeItemSet="1" weaponSet="1"><Item id="1">'+gear.raw+'</Item><Item id="2">Rarity: RARE\nTest\nWrapped Quarterstaff\nItem Level: 80\nImplicits: 0\nAdds 10 to 14 Physical Damage\n+25% to Critical Damage Bonus</Item>'+
    '<ItemSet id="1" weaponSet="1"><Slot name="Ring 1" itemId="1"/><Slot name="Weapon 1" itemId="2"/></ItemSet></Items>'+
    (inside?knight(false,false).slice(knight(false,false).indexOf('<Skills>')).replace('mainActiveSkill="1"','mainActiveSkill="2"'):
     '<Skills><Skill enabled="true" mainActiveSkill="1">'+gem+'</Skill></Skills></PathOfBuilding2>');
   return pob.prepare({code},false,true).request
  };
  const requests=[
   {...request(),probe:['Tribal Medicine']},
   {...request(tree+config,plan),equipment:[gear]},
   {...request(),baseline:[{name:'Tribal Medicine',index:1}]},
   request('<Config><Input name="questAct4" boolean="true"/></Config>'),
   request('<Config><Input name="questAct4" string="Test"/></Config>'),
   request(tree.replace(choice,'')),request(tree.replace('47471','99999')),
   {...request(),supportMenu:true},
   {...grant(true,true),equipment:[gear]},grant(true,false),grant(false,true),action(0),action(2),action(3),action(0,true)
  ];
  const input=requests.map((r,i)=>JSON.stringify({...r,id:i+1})).join('\n')+'\n';
  const res=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,windowsHide:true,timeout:90000,
   input,encoding:'utf8',env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
  assert.equal(res.status,0,res.error?.message);
  const replies=res.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.deepEqual(replies.map(r=>r.id),requests.map((_,i)=>i+1));
  assert.deepEqual(replies.map(r=>r.error||null),[null,null,'reward28','reward28','reward28','tree28','tree28',null,null,null,null,null,null,null,null]);
  const base=replies[0].result,r=replies[1].result;
  assert.deepEqual(base.trials,[]);assert.deepEqual(base.questNodes,[]);
  assert.equal(base.before.map.sheet.Spirit,0);
  assert.deepEqual(r.questNodes,[{id:7855,effectId:47471},{id:14354},{id:46213},{id:55625}]);
  assert.equal(r.before.map.sheet.Spirit,100);
  assert.equal(r.before.map.sheet.FireResist-base.before.map.sheet.FireResist,5);
  assert.equal(r.hasCustomMods,true);
  assert.equal(r.before.map.pools.Life-base.before.map.pools.Life,40);
  assert.equal(r.passives.usedAfter-r.passives.usedBefore,3);
  const stages=[...r.checkpoints,r.after];
  assert.deepEqual(stages.map(s=>s.kind),['equipment','passives','runes','upgrade','supports','mods']);
  for(const [scene,enemy] of [['map','None'],['boss','Boss']]){
   const [equipped,passives,runes,gem,supports,mods]=stages.map(s=>s[scene]);
   for(const row of [r.before[scene],...stages.map(s=>s[scene])]){
    assert.equal(row.enemy,enemy);assert.equal(row.weaponSet,2);assert.equal(row.group,1);
    assert.equal(row.skillId,r.before.map.skillId);assert.equal(row.tree,'1_0');
    assert.equal(row.showAverage,false);assert.equal(row.averageDamage,undefined);
    assert.equal(row.levelRequirements.character,81);assert.equal(row.levelRequirements.item,75);
   }
   assert.equal(equipped.sheet.Spirit,400);
   assert.equal(passives.sheet.Dex-equipped.sheet.Dex,5);
   assert.equal(runes.sheet.Int-passives.sheet.Int,12);
   assert.equal(runes.sheet.ColdResist-passives.sheet.ColdResist,-14);
   assert.equal(runes.levelRequirements.gem,72);assert.equal(gem.levelRequirements.gem,78);
   assert.ok(supports.dps>0&&supports.dps<gem.dps);
   assert.equal(mods.pools.Life-supports.pools.Life,35);
  }
  assert.ok(replies[7].result.options.some(s=>s.name==='Pierce II'));
  const [linked,plain,disabled]=replies.slice(8).map(x=>x.result);
  for(const [i,id] of [[11,'WhirlingAssaultPlayer'],[12,'TempestBellPlayer'],[13,'TempestBellPlayer'],[14,'WhirlingAssaultPlayer']]){
   const data=replies[i].result;
   for(const row of [data.before.map,data.before.boss,data.after.map,data.after.boss]){
    assert.equal(row.skillId,id);
    assert.equal(row.dps,undefined,id);
    if(i===14){
     assert.equal(row.squireGroup,true);assert.equal(row.unsupported,true);
     assert.equal(row.showAverage,undefined);assert.equal(row.averageDamage,undefined);
    }else{
     assert.equal(row.showAverage,i===11,id);assert.ok(row.averageDamage>0,id);
     if(i!==11)assert.equal(row.statSet,i-10);
    }
   }
  }
  assert.equal(linked.before.map.freeSpirit,-108);
  assert.equal(linked.after.map.freeSpirit,192);
  for(const data of [linked,plain,disabled])for(const step of [data.before,data.after])for(const row of [step.map,step.boss]){
   assert.equal(row.skillId,'SquireCompanionPlayer');
   assert.equal(row.unsupported,true);
   const expected=data===disabled?{}:{EnduringLegacyReservationPlayer:180};
   if(data===linked)Object.assign(expected,{WarBannerReservationPlayer:9,DefianceBannerReservationPlayer:9,DreadBannerReservationPlayer:10});
   assert.deepEqual(Object.fromEntries(row.spiritCosts.map(x=>[x.id,x.amount])),expected);
   assert.equal(row.spiritCosts.reduce((sum,x)=>sum+x.amount,0),row.sheet.Spirit-row.freeSpirit);
   for(const x of row.spiritCosts){
    assert.ok(x.name);assert.equal(x.group,2);
    assert.equal(!!x.grantedByItem,x.id==='EnduringLegacyReservationPlayer');
   }
  }
 });
});

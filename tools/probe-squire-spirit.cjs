'use strict';
// Explicit compatibility probe. No profile, account, game, clipboard or network.
// Keep ordinary banners in distinct groups. A Legacy group includes the meta
// skill and the same banner gems, without pretending to import a real chest.
const {foundation}=require('../loadout.cjs');
const pob=require('../pob.cjs');
const engine='Path of Building 2 v0.26.0 · 3d6df1a6 / MCP 3432c48c';
const banners=[
 ['战旗','War Banner','WarBanner',6],
 ['抗争战旗','Defiance Banner','DefianceBanner',12],
 ['恐怖战旗','Dread Banner','DreadBanner',17]
];
const samples=[
 ['empty',[],400],
 ['one',[0],370],
 ['three',[0,0,0],310],
 ['mixed',[20,20,0],316]
];
const gem=(name,id,level=18,quality=0)=>
 '<Gem nameSpec="'+name+'" gemId="Metadata/Items/Gems/SkillGem'+id+'" variantId="'+id+'" level="'+level+'" quality="'+quality+'" enabled="true"/>';
const group=contents=>'<Skill enabled="true" mainActiveSkill="1">'+contents+'</Skill>';
function build(quality,legacy){
 const gems=quality.map((q,i)=>{
  const [,name,id,level]=banners[i];
  return gem(name,id,level,q)
 });
 const flags=legacy?group(gem('Enduring Legacy','EnduringLegacyReservation')+gems.join('')):gems.map(group).join('');
 const squire=group(gem('Summon Squire','SquireCompanion')+gem('Whirling Assault','WhirlingAssault')+gem('Tempest Bell','TempestBell'));
 // Mirrors test/squire-output.test.cjs, with a deliberately artificial Spirit
 // roll so even three banners at the documented Legacy base fit in the pool.
 return '<PathOfBuilding2><Build level="82" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Items activeItemSet="1"><Item id="1">Rarity: RARE\nTest\nGold Ring\nItem Level: 80\nImplicits: 0\n+100 to all Attributes\n+300 to Spirit</Item>'+
  '<ItemSet id="1"><Slot name="Ring 1" itemId="1"/></ItemSet></Items>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"/></Tree>'+
  '<Skills>'+squire+flags+'</Skills></PathOfBuilding2>'
}
function legacyBase(quality){
 const linked=quality.map((q,i)=>({name:banners[i][0],level:banners[i][3],quality:q,support:false}));
 const p={spirit:400,gear:[{slot:'BodyArmour',name:'溃灭之阵',grants:['不灭传承']}],
  skills:[{name:'不灭传承',level:18,grantedBy:'BodyArmour',linked}]};
 return foundation(p,'1').spirit.flagBase
}
function read(result,label){
 const a=result?.before?.map,b=result?.before?.boss;
 for(const row of [a,b]){
  if(row?.skillId!=='SquireCompanionPlayer'||row.group!==1||row.tree!=='1_0'||row.weaponSet!==1||
     row.levelRequirements?.character!==82||!Number.isInteger(row.sheet?.Spirit)||!Number.isInteger(row.freeSpirit)||
     row.freeSpirit>row.sheet.Spirit||!row.requirements||!['Str','Dex','Int'].every(k=>
      Number.isInteger(row.sheet[k])&&row.sheet[k]>=(row.requirements[k]??0))||
     !(row.levelRequirements.gem<=82&&row.levelRequirements.item<=82)){
   throw Error(label+' 的技能、武器组、天赋、属性、等级或精魂数据无法核实。')
  }
 }
 if(a.sheet.Spirit!==b.sheet.Spirit||a.freeSpirit!==b.freeSpirit)throw Error(label+' 的清图与首领精魂结果不一致。');
 return {ceiling:a.sheet.Spirit,free:a.freeSpirit,reserved:a.sheet.Spirit-a.freeSpirit}
}
async function probe(compare=pob.compare){
 const rows=[];
 for(const [name,quality,expected] of samples){
  const sides=[];
  for(const legacy of [false,true]){
   // No quest choices exist in these fixtures. checkRewards requests an
   // unchanged snapshot from the standard adapter, with no test modifiers.
   const r=await compare({code:build(quality,legacy),checkRewards:true});
   sides.push(read(r,name+(legacy?' / 不灭传承':' / 普通旗')))
  }
  const [ordinary,legacy]=sides,flagBase=legacyBase(quality);
  const matches=sides.every(s=>s.ceiling===400&&s.free===expected)&&flagBase===60*quality.length;
  rows.push({name,quality,ordinary,legacy,legacyBaseBeforeEfficiency:flagBase,expectedFree026:expected,matches})
 }
 const reproduced=pob.engine===engine&&rows.every(r=>r.matches);
 return {adapter:pob.engine,status:reproduced?'known-gap-reproduced':'review-required',
  note:reproduced?'合成样本复现两组保留相同。国服不灭传承的实际保留仍需在游戏中校准。':
   '引擎标识或结果与原记录不同。请重新核对技能组、保留和国服实测值。',rows}
}
if(require.main===module){
 probe().then(result=>{
  console.log(JSON.stringify(result,null,2));
  if(result.status==='review-required')process.exitCode=2
 }).catch(error=>{
  console.error(error.publicMessage||error.message);
  process.exitCode=1
 })
}
module.exports={probe};

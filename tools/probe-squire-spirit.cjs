'use strict';
// Explicit compatibility probe. No profile, account, game, clipboard or network.
// Keep ordinary banners in distinct groups. --grants also checks which groups
// actually survive the local engine's equip, grant and XML round trip.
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
const gameIds={SquireCompanion:'Gems/SkillGemAscendancySquireCompanion',TempestBell:'Gem/SkillGemTempestBell',
 WarBanner:'Gem/SkillGemWarBanner',DefianceBanner:'Gem/SkillGemDefianceBanner',DreadBanner:'Gem/SkillGemDreadBanner'};
const gem=(name,id,level=18,quality=0)=>
 '<Gem nameSpec="'+name+'" gemId="Metadata/Items/'+(gameIds[id]||'Gems/SkillGem'+id)+'" variantId="'+id+'" level="'+level+'" quality="'+quality+'" enabled="true"/>';
const group=(contents,source='',enabled=true)=>'<Skill enabled="'+enabled+'" mainActiveSkill="1"'+source+'>'+contents+'</Skill>';
const grant='Grants Skill: Level 18 Enduring Legacy';
const source='Item:2:The Fallen Formation, Lamellar Mail';
function build(quality,legacy,chest=false,enabled=true){
 const gems=quality.map((q,i)=>{
  const [,name,id,level]=banners[i];
  return gem(name,id,level,q)
 });
 const flags=legacy?group(gem('Enduring Legacy','EnduringLegacyReservation')+gems.join(''),
  chest?' slot="Body Armour" source="'+source+'"':'',enabled):gems.map(g=>group(g)).join('');
 // 52006 already grants Squire. Bind its skills to the tree source so PoB
 // does not silently add a second copy of Summon Squire.
 const squire=group(gem('Summon Squire','SquireCompanion')+gem('Whirling Assault','WhirlingAssault')+
  gem('Tempest Bell','TempestBell'),' source="Tree:52006"');
 const armour=chest?'<Item id="2">Rarity: UNIQUE\nThe Fallen Formation\nLamellar Mail\nItem Level: 80\n'+
  (chest==='grant'?'Implicits: 1\n'+grant:'Implicits: 0')+'\n+20 to Strength\n+20 to Dexterity</Item>':'';
 // Mirrors test/squire-output.test.cjs, with a deliberately artificial Spirit
 // roll so even three banners at the documented Legacy base fit in the pool.
 return '<PathOfBuilding2><Build level="82" targetVersion="0_1" mainSocketGroup="1"/>'+
  '<Items activeItemSet="1"><Item id="1">Rarity: RARE\nTest\nGold Ring\nItem Level: 80\nImplicits: 0\n+100 to all Attributes\n+300 to Spirit</Item>'+
  armour+'<ItemSet id="1"><Slot name="Ring 1" itemId="1"/>'+(chest?'<Slot name="Body Armour" itemId="2"/>':'')+'</ItemSet></Items>'+
  '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"/></Tree>'+
  '<Skills>'+squire+flags+'</Skills></PathOfBuilding2>'
}
function legacyBase(quality){
 const linked=quality.map((q,i)=>({name:banners[i][0],level:banners[i][3],quality:q,support:false}));
 const p={spirit:400,gear:[{slot:'BodyArmour',name:'溃灭之阵',grants:['不灭传承']}],
  skills:[{name:'不灭传承',level:18,grantedBy:'BodyArmour',linked}]};
 return foundation(p,'1').spirit.flagBase
}
// The public comparison deliberately hides an unreliable freeSpirit. The
// diagnostic can inspect the engine sample without publishing a build result.
const free=row=>row?.[Symbol.for('atlas.probeSpirit')]??row?.freeSpirit;
function read(result,label,main=1){
 const a=result?.before?.map,b=result?.before?.boss;
 for(const row of [a,b]){
  if(row?.skillId!=='SquireCompanionPlayer'||row.group!==main||row.tree!=='1_0'||row.weaponSet!==1||
     row.levelRequirements?.character!==82||!Number.isInteger(row.sheet?.Spirit)||!Number.isInteger(free(row))||
     free(row)>row.sheet.Spirit||!row.requirements||!['Str','Dex','Int'].every(k=>
      Number.isInteger(row.sheet[k])&&row.sheet[k]>=(row.requirements[k]??0))||
     !(row.levelRequirements.gem<=82&&row.levelRequirements.item<=82)){
   throw Error(label+' 的技能、武器组、天赋、属性、等级或精魂数据无法核实。')
  }
 }
 if(a.sheet.Spirit!==b.sheet.Spirit||free(a)!==free(b))throw Error(label+' 的清图与首领精魂结果不一致。');
 return {ceiling:a.sheet.Spirit,free:free(a),reserved:a.sheet.Spirit-free(a)}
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
// A synthetic WeGame payload follows the normal offline import. Its quest
// choices differ from the plain XML fixtures, so compare the reserved DELTA.
async function cnInput(quality){
 const w=require('../wegame-pob.cjs');
 if(!w.ready())return null;
 const skill=(name,level,socketedItems=[],quality=0,support=false)=>({baseType:name,typeLine:name,socketedItems,support,
  properties:[{name:'等级',values:[[String(level),0]]},{name:'品质',values:[['+'+quality+'%',1]]}]});
 const item=(inventoryId,baseType,name,frameType,...mods)=>({inventoryId,baseType,typeLine:baseType,name,frameType,ilvl:80,
  explicitMods:mods.map(description=>({description}))});
 const ring=item('Ring','珠玉戒指','试验 样例',2,'+100 所有属性','+300 精魂');
 const armour=item('BodyArmour','层叠锁甲','溃灭之阵',3,'+20 力量','+20 敏捷');
 armour.grantedSkills=[{name:'技能',values:[['等级 18 不灭传承',0]]}];
 const links=banners.map(([cn,,,level],i)=>skill(cn,level,[],quality?.[i]??0));
 if(quality){links.splice(2,0,skill('开疆',1,[],0,true));links.push(skill('强控',1,[],0,true))}
 const skills=[skill('召唤侍从',18,[skill('旋风击',18),skill('风雷钟',18)]),skill('不灭传承',18,links)];
 const data=w.bundle({level:82,class_name:'Knight'},[ring,armour],skills,{hashes:[15395,52006]},'[]');
 let before;
 const after=pob.decode((await w.convert(data,undefined,xml=>{before=xml})).code).xml;
 return {before,after}
}
// Reuse the installed, unmodified MCP driver. Read the skill list and XML
// immediately after each atlas_compare, before importing another fixture.
function runEngine(inputs,isolated){
 const path=require('node:path'),dir=isolated||path.join(require('../home.cjs'),'engines','pob26');
 const exe=path.join(dir,'runtime','AtlasEngine.exe');
 if(!require('node:fs').existsSync(exe))throw Error('请先安装本地 PoB2 引擎。');
 // The new engine no longer has the old questRewards probe table. Only
 // compare unmodified snapshots and the delta from each sample's ceiling.
 const work=inputs.map(code=>pob.prepare({code},false,true));
 const commands=work.flatMap(({request})=>[request,{cmd:'list_skills'},{cmd:'export_xml'}]);
 const input=commands.map((cmd,i)=>JSON.stringify({...cmd,id:i+1})).join('\n')+'\n';
 // The headless app also logs unavailable UI art on stderr. Keep that stream
 // separate from the JSON protocol and never echo raw build data.
 const proc=require('node:child_process').spawnSync(exe,[],{cwd:dir,windowsHide:true,timeout:90000,
  encoding:'utf8',input,env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:8*1024*1024});
 if(proc.error||proc.status!==0)throw Error('本地引擎未能完成装备授予校验。');
 const out=proc.stdout;
 const replies=out.trim().split(/\r?\n/).map(v=>JSON.parse(v));
 if(replies.length!==commands.length||replies.some((r,i)=>r.id!==i+1||r.ok!==true))throw Error('引擎未完整返回各组对照、技能和装备来源。');
 return work.map(({request,changes},i)=>{
  const [comparison,list,xml]=replies.slice(i*3,i*3+3);
  // report checks the original request id after the batch id was validated.
  const result=pob.report({...comparison,id:request.id},request,changes);
  return {result,list:list.result,xml:xml.result.xml}
 })
}
const legacyId='EnduringLegacyReservationPlayer';
const flagIds=banners.map(b=>b[2]+'ReservationPlayer');
function evidence({result,list,xml},label){
 const groups=list?.groups;
 if(!Array.isArray(groups)||groups.some(g=>!Array.isArray(g.gems))||typeof xml!=='string')throw Error('缺少引擎回读的技能组或物品。');
 const squire=groups.filter(g=>g.enabled&&g.gems[0]?.skillId==='SquireCompanionPlayer');
 const wanted=['SquireCompanionPlayer','WhirlingAssaultPlayer','TempestBellPlayer'];
 if(squire.length!==1||squire[0].index!==list.mainSocketGroup||
  !wanted.every((id,i)=>squire[0].gems[i]?.skillId===id&&squire[0].gems[i].enabled&&squire[0].gems[i].level===18))
  throw Error(label+' 的启用侍从组或技能连接不唯一。');
 // Read only active/candidate groups. A removedSource cache in a save file
 // can still contain the name and linked banners of a nonexistent grant.
 const tags=[...xml.matchAll(/<Skill\s[^>]*>/g)].map(m=>m[0]).filter(t=>!t.includes('removed="true"'));
 const body=xml.match(/<Item id="2">([\s\S]*?)<\/Item>/)?.[1]||'';
 const equipped=/<Slot (?=[^>]*\bitemId="2")(?=[^>]*\bname="Body Armour")[^>]*>/.test(xml)&&
  body.includes('The Fallen Formation')&&body.includes('Lamellar Mail');
 if(!equipped||tags.length!==groups.length||!groups.every((g,i)=>g.index===i+1))throw Error(label+' 的胸甲或技能组回读异常。');
 const found=groups.filter(g=>g.gems[0]?.skillId===legacyId);
 const g=found.length===1?found[0]:null;
 const tag=tags[g?.index-1];
 const bound=!!(g&&g.slot==='Body Armour'&&body.includes(grant)&&tag?.includes('source="'+source+'"')&&
  tag.includes('slot="Body Armour"')&&g.gems[0].enabled&&g.gems[0].level===18);
 const flags=gs=>gs.flatMap(v=>v.gems.filter(x=>x.enabled&&flagIds.includes(x.skillId)).map(x=>[x.skillId,x.level,x.quality]));
 const attached=flags(g?[g]:[]),outside=flags(groups.filter(v=>v!==g&&v.enabled));
 const supports=(g?.gems||[]).filter(x=>x.enabled&&x.skillId.startsWith('Support')).map(x=>x.skillId);
 return {...read(result,label,list.mainSocketGroup),grantLine:body.includes(grant),legacyGroups:found.length,supports,
  bound,enabled:g?.enabled??null,attached,outside}
}
async function probeGrants(run=runEngine,convert=cnInput,updated=false){
 const inputs=[],names=[];
 for(const [name,q] of samples){
  // No Legacy gem in the empty trial. Its group must be created by the item.
  inputs.push(build(q,false,'plain'),build(q,name!=='empty','grant'));
  names.push(name+' / 普通旗',name+' / 胸甲授予')
 }
 inputs.push(build([0,0,0],true,'grant',false),build([0,0,0],true,'plain'));
 names.push('关组','删除授予词缀');
 const cn=await convert();
 const qualities=[[[0,0,0],210],[[20,20,20],207],[[5,15,5],209]];
 if(cn){inputs.push(cn.before,cn.after);names.push('合成国服原始转换','手记校正后')}
 if(cn&&updated){
  const full=await convert([20,20,0]);
  inputs.push(full.before,full.after);names.push('三旗与两辅助校正前','三旗与两辅助校正后')
  for(const [q] of qualities){
   inputs.push((await convert(q)).after);
   names.push('两辅助 · 品质 '+q.join('/'))
  }
 }
 const data=await run(inputs);
 if(data.length!==inputs.length)throw Error('缺少对照结果。');
 const results=data.map((r,i)=>evidence(r,names[i]));
 const expected=q=>q.map((quality,i)=>[flagIds[i],banners[i][3],quality]);
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const ceiling=updated?300:400;
 const rows=samples.map(([name,quality,free026],i)=>{
  const ordinary=results[i*2],granted=results[i*2+1];
  const matches=[ordinary,granted].every(s=>s.ceiling===ceiling)&&ordinary.reserved===400-free026&&
   granted.reserved===(updated?60*quality.length:400-free026)&&
   !ordinary.grantLine&&!ordinary.legacyGroups&&same(ordinary.outside,expected(quality))&&
   granted.bound&&granted.enabled===true&&same(granted.attached,expected(quality))&&!granted.outside.length;
  return {name,ordinary,granted,matches}
 });
 const [disabled,removed,converted,repaired,fullBefore,fullAfter]=results.slice(2*samples.length);
 const three=expected([0,0,0]);
 const controls=[disabled,removed].every(s=>s.ceiling===ceiling&&s.reserved===0&&!s.outside.length)&&
  disabled.bound&&disabled.enabled===false&&same(disabled.attached,three)&&!removed.grantLine&&!removed.legacyGroups;
 const separate=converted?.bound&&converted.enabled===true&&!converted.attached.length&&same(converted.outside,three);
 const fixed=repaired?.bound&&repaired.enabled===true&&same(repaired.attached,three)&&!repaired.outside.length;
 const qualityChecks=results.slice(2*samples.length+6).map((r,i)=>{
  const [q,n]=qualities[i];
  return {quality:q,reserved:r.reserved,matches:r.bound&&r.enabled&&r.reserved===n&&
   same(r.attached,expected(q))&&!r.outside.length&&same(r.supports,fullAfter.supports)}
 });
 const fullOK=qualityChecks.length===qualities.length&&qualityChecks.every(r=>r.matches)&&
  fullBefore?.reserved===112&&fullAfter?.reserved===208&&fullAfter.bound&&fullAfter.enabled&&
  fullBefore.ceiling===fullAfter.ceiling&&same(fullAfter.attached,expected([20,20,0]))&&!fullAfter.outside.length&&
  same(fullAfter.supports.slice().sort(),['SupportExpansePlayer','SupportRefractionPlayerThree']);
 const reproduced=pob.engine===engine&&rows.every(r=>r.matches)&&controls&&separate&&fixed&&(!updated||fullOK)&&
  converted.ceiling===repaired.ceiling&&converted.reserved===rows[2].ordinary.reserved&&repaired.reserved===rows[2].granted.reserved;
 const adapter=updated?'PoB2 v0.28.0 · e149e23a / v0.26 host · MCP 3432c48c':pob.engine;
 return {adapter,status:reproduced?(updated?'isolated-grants-verified':'known-gap-reproduced'):'review-required',rows,controls:{disabled,removed,matches:controls},
  converted:converted??null,convertedSeparate:separate??null,repaired:repaired??null,repairedBound:fixed??null,
  ...(updated?{withSupports:{fullBefore,fullAfter,qualityChecks,matches:fullOK}}:{}),
  note:(!cn?'未安装本地国服转换器，中文输入路径尚未核对。':'')+
   '这是合成装备和技能组的引擎诊断。授予或分组正常也不能证明国服实际保留和启动条件。'}
}
if(require.main===module){
 const alternate=process.argv.indexOf('--pob28');
 const run=alternate>0?()=>probeGrants(inputs=>require('./pob28-snapshot.cjs').stage(process.argv[alternate+1],dir=>runEngine(inputs,dir)),cnInput,true):
  process.argv.includes('--grants')?probeGrants:probe;
 run().then(result=>{
  console.log(JSON.stringify(result,null,2));
  if(result.status==='review-required')process.exitCode=2
 }).catch(error=>{
  console.error(error.publicMessage||error.message);
  process.exitCode=1
 })
}
module.exports={probe,probeGrants,evidence};

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const w=require('../wegame-pob.cjs'),p=require('../pob.cjs');
const role={level:81,class_name:'Ranger',name:'secret',role_id:'secret',openid:'secret'};
const skill={baseType:'Spark',typeLine:'Spark',id:'secret',properties:[{name:'等级',values:[['17',0]],icon:'secret'}]};
const source=()=>w.bundle(role,[],[skill],{hashes:[]},'[]');
test('转换时核对可识别的英文职业或升华名称',()=>{
 const x=p.example.replace('<Build ','<Build className="Witch" ascendClassName="Lich" ').replace('</PathOfBuilding2>','<Spec treeVersion="1_0"/></PathOfBuilding2>');
 assert.throws(()=>w.validateOutput({ok:true,xml:x},source()),/职业或升华/);
 const s=source();s.role.class_name='Lich';
 assert.equal(w.validateOutput({ok:true,xml:x},s).groups[0].name,'Spark')
});
test('WeGame 转换只保留游戏字段，灵体主宝石和嵌入辅助没有被丢弃',()=>{
 const x=w.bundle(role,[{inventoryId:'Flask',baseType:'蓝玉咒符',name:'测试',id:'secret',explicitMods:[{description:'火焰抗性 +5%',account:'secret'}]}],
 [{...skill,baseType:'灵体：测试怪',socketedItems:[{baseType:'穿透 III',icon:'secret'}]}],{hashes:[2],skill_overrides:{2:{grantedStrength:5,id:'secret',icon:'secret'},3:null}},JSON.stringify([{socket_id:'1',jewel:{display_name:'测试',id:'secret',account:'secret'}}]));
 assert.ok(!JSON.stringify(x).includes('secret'));
 const out=w.converterInput(x);assert.equal(out.equipments[0].baseType,'Sapphire Charm');
 assert.equal(x.skills[0].baseType,'灵体：测试怪');assert.equal(out.skills[0].baseType,'Spectre: {0}');
 assert.equal(out.skills[0].socketedItems[0].baseType,'穿透 III');
 for(const v of [undefined,'{}','[{','[{"socket_id":"a"}]'])assert.throws(()=>w.bundle(role,[],[skill],{hashes:[]},v));
 assert.throws(()=>w.bundle(role,[],[skill],{hashes:[],tree_version:'0_5'},'[]'),/版本/)
});
test('转换前后复核角色哈希，拒绝陈旧天赋和同步中变动的快照',async()=>{
 const profile={talents:{allocated:[]}},card={key:'private',archive:{hash:'ok',profile}};
 const read=async()=>({source:source(),profile});
 const run=async x=>({level:x.role.level});
 assert.deepEqual(await w.fromCard(card,'ok',read,()=> 'ok',run),{hash:'ok',level:81});
 await assert.rejects(w.fromCard(card,'bad',read,()=> 'ok',run),/同步/);
 await assert.rejects(w.fromCard(card,'ok',read,()=> 'other',run),/不一致/);
 profile.talents.stale=true;await assert.rejects(w.fromCard(card,'ok',read,()=> 'ok',run),/天赋/);
 profile.talents.stale=false;
 await assert.rejects(w.fromCard(card,'ok',read,()=> 'ok',async()=>{card.archive.hash='other';return {}}),/变化/)
});
test('战役奖励只接受未指定选项，拒绝越界、伪造键、错误武器组与非活动技能组',()=>{
 const code=p.example.replace('</PathOfBuilding2>','<Config><Input name="questAct 4Eye of HinekoraTribal Medicine" string=""/></Config></PathOfBuilding2>');
 const trial=p.prepare({code,group:1,checkRewards:true});assert.deepEqual(trial.request.probe,['Tribal Medicine']);
 assert.equal(p.prepare({code,rewards:{tribal:2},life:10}).request.baseline[0].index,2);
 for(const bad of [{rewards:{tribal:3}},{rewards:{fire:2}},{rewards:{tribal:'1'}},{group:3},{weaponSet:2},{weaponSet:3},{checkRewards:1}])assert.throws(()=>p.prepare({code,life:1,...bad}));
 assert.throws(()=>p.prepare({code:code.replace('string=""','string="known"'),life:10,rewards:{tribal:1}}));
});
test('只提示所有相符面板都支持的奖励，缺值、缺样本或本身吻合时不猜测',()=>{
 const profile={life:1234,es:50,mana:400,str:40,dex:50,int:20,spirit:100,res:[75,75,67,0]};
 const sheet={Life:1233,EnergyShield:50,Mana:400,Str:40,Dex:50,Int:20,Spirit:100,FireResist:75,ColdResist:75,LightningResist:67,ChaosResist:0};
 const trials=Array.from({length:9},(_,i)=>({choice:i.toString(3).padStart(2,'0'),sheet:{...sheet,EnergyShield:i===3||i===5?50:30}}));
 const probe=['Tribal Medicine',"Ngamahu's Test"];
 assert.deepEqual(p.calibration(trials,probe,profile),{matched:2,tested:9,hints:['全局护甲、闪避和能量护盾提高 30%']});
 assert.equal(p.calibration(trials.slice(1),probe,profile),null);assert.equal(p.calibration(trials,probe,{...profile,int:undefined}),null);
 trials[0].sheet.EnergyShield=50;assert.equal(p.calibration(trials,probe,profile),null);
});
test('顾问仅接受当前角色最新一次试算的有效引用',()=>{
 const card={lastPob:{key:'a',hash:'current',data:{marker:true}},archive:{hash:'current'}};
 assert.equal(w.checkedEvidence(card,''),null);assert.ok(w.checkedEvidence(card,'a').marker);
 assert.throws(()=>w.checkedEvidence(card,'other'),/失效/);
 card.archive.hash='new';assert.throws(()=>w.checkedEvidence(card,'a'),/失效/);
});
const installed=process.platform==='win32'&&w.ready()&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实中文转换只合并同件胸甲下可核实的旗帜与辅助，保留主组、技能等级与品质', {skip:!installed,timeout:45000},async()=>{
 const gem=(name,level,q=0,support=false)=>({baseType:name,typeLine:name,support,
  properties:[{name:'等级',values:[[String(level),0]]},{name:'品质',values:[['+'+q+'%',1]]}]});
 const source=w.bundle({level:82,class_name:'Knight'},[{inventoryId:'BodyArmour',baseType:'层叠锁甲',typeLine:'层叠锁甲',
  name:'溃灭之阵',frameType:3,ilvl:82,grantedSkills:[{name:'技能',values:[['等级 18 不灭传承',0]]}]}],
  [{...gem('召唤侍从',18),socketedItems:[gem('旋风击',18),gem('风雷钟',18)]},
   {...gem('不灭传承',18),socketedItems:[gem('战旗',6,20),gem('抗争战旗',12,20),gem('开疆',1,0,true),
    gem('恐怖战旗',17),gem('强控',1,0,true)]}],{hashes:[15395,52006]},'[]');
 let initial;
 const out=await w.convert(source,undefined,x=>{initial=x});
 const xml=p.decode(out.code).xml,bind=require('../banner-source.cjs').bind;
 assert.match(initial,/Enduring Legacy \(Supports\)/);
 assert.doesNotMatch(xml,/Enduring Legacy \(Supports\)/);
 assert.equal(out.groups.find(g=>g.name==='Enduring Legacy').gems,6);
 assert.equal(out.counts.gems,out.actual.gems+1); // Disabled Tree:52006 placeholder
 assert.deepEqual(xml.match(/<Gem\s[^>]*>/g),initial.match(/<Gem\s[^>]*>/g));
 assert.equal(xml.match(/<Build\s[^>]+>/)[0],initial.match(/<Build\s[^>]+>/)[0]);
 assert.equal(bind(xml,source).xml,xml);
 for(const changed of [initial.replace('source="Item:1:', 'source="Item:7:'),initial.replace('WarBannerReservationPlayer','Bogus'),
  initial.replace('mainSocketGroup="2"','mainSocketGroup="4"'),initial.replace('quality="20"','quality="0"'),
  initial.replace('enabled="true" mainActiveSkill="nil"','enabled="false" mainActiveSkill="nil"')]){
  assert.notEqual(changed,initial);assert.equal(bind(changed,source).xml,changed)
 }
 source.skills.push(source.skills[1]);
 assert.equal(bind(initial,source).xml,initial)
});
test('真实离线转换器和 PoB2 验证合成的 WeGame 1.0 灵体与主动技能，顾问不接收导出码', {skip:!installed,timeout:70000},async()=>{
 const b=source();
 b.skills.push({...skill,baseType:'灵体：测试怪',typeLine:'灵体：测试怪',socketedItems:[{baseType:'穿透 III',typeLine:'穿透 III',support:true}]});
 const a=await w.convert(b);
 assert.equal(a.groups.length,2);assert.ok(a.groups[1].spectre);assert.equal(a.groups[1].gems,2);assert.equal(a.counts.gems,3);
 const trial=await p.compare({code:a.code,group:1,weaponSet:1,upgrade:true});
 assert.equal(trial.before.map.skill,'Spark');assert.ok(trial.delta.boss.dpsPct>0);
 const defense=await p.compare({code:a.code,group:2,weaponSet:1,life:100});
 assert.equal(defense.before.map.dps,null);assert.equal(defense.before.map.unsupported,true);
 // This fixture has no quest nodes, including the 5% Molten Shrine reward.
 assert.ok(!p.decode(a.code).xml.includes('Molten Shrine" boolean="true"'));
 assert.equal(defense.after.map.pools.Life-defense.before.map.pools.Life,100);
 const data=w.evidence(defense,{life:1073,es:0,mana:386},a.groups[1]);
 assert.equal(data.伤害已覆盖,false);assert.ok(!JSON.stringify(data).includes(a.code));
});
test('顾问只把服务端复核过的 PoB2 摘要发给所选接口，忽略传入的虚构摘要',async t=>{
 const local=require('../ai-settings.cjs'),dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'journal-evidence-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 let seen;
 t.mock.method(local,'getSettings',()=>({mode:'responses',revision:'test'}));
 t.mock.method(local,'runAPI',async prompt=>{
  seen=prompt;
  const step={title:'试验',reason:'核对结果',verify:'复测',page:'skills'};
  return JSON.stringify({summary:'核对试算',gear:'装备',skills:'技能',passives:'天赋',combat:'打法',road:'异界',season:'赛季',steps:[step,step,step],question:'',pick:'none'})
 });
 const proof={技能:'试验',主技能理论DPS:null,伤害已覆盖:false};
 const report=await require('../ai.cjs').advise({profile:require('../demo.js')()},{pobKey:'hidden123',PoB2对照:'fake-claim',answers:{主技能:'灵体：混沌狂热者'}},dir,proof);
 assert.ok(seen);assert.ok(!seen.includes('fake-claim')&&!seen.includes('hidden123'));
 assert.deepEqual(JSON.parse(seen.split('\n资料如下\n').at(-1)).PoB2对照,proof);
 assert.equal(report.report?.summary,'核对试算',report.error)
});

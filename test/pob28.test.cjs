'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {deflateSync}=require('node:zlib');
const engine=require('../pob28.cjs'),p=require('../pob.cjs'),{callTool}=require('../mcp.cjs');
const engineVersion=engine.current,code=deflateSync(p.example).toString('base64url');
const installed=process.platform==='win32'&&engine.available().versions.some(x=>x.version===engineVersion&&x.installed);
const group=(name='SparkPlayer')=>'<Skill enabled="true"><Gem skillId="'+name+'" enabled="true"/></Skill>';
test('固定引擎目录和版本，禁止静默回落与旧版任务叠加',async()=>{
 assert.equal(engine.version(),'0.26.0');
 for(const v of [null,'','0.28','../engines',true,28]){
  await assert.rejects(p.compare({code,engineVersion:v}),/版本/);
  assert.ok((await callTool('pob_compare',{code,engineVersion:v})).error)
 }
 assert.throws(()=>p.prepare({code,checkRewards:true,engineVersion,rewards:{fire:2}}),/任务天赋/);
 assert.throws(()=>engine.validate({ok:true,result:{questNodes:[{id:9}]}},{expected:[{id:9,effectId:2}]}),/任务回读/);
 assert.throws(()=>engine.validate({error:'tree28'}),/任务节点/);
 assert.throws(()=>engine.validate({error:'reward28'}),/原生任务/);
 assert.throws(()=>p.prepare({code,life:1,disabledAuras:['TimeOfNeedPlayer']}),/开关/)
});
test('技能组重排只接受唯一启用的同一技能，重复同名和替换主技能都拒绝',()=>{
 const gem='SquireCompanionPlayer',xml=group()+group(gem);
 const list={mainSocketGroup:1,groups:[{index:1,enabled:true,gems:[{skillId:gem,enabled:true}]}]};
 const compare=x=>engine.matchGroup({xml:x,group:2},{group:1},list);
 assert.equal(compare(xml),2);
 assert.throws(()=>compare(xml+group(gem)),/唯一/);
 assert.throws(()=>compare(xml.replace(gem,'SparkPlayer')),/技能/);
 list.groups.push({...list.groups[0],index:2});
 assert.throws(()=>compare(xml),/唯一/)
});
test('精魂开关仅接受已有独立组，禁用结果必须在引擎回读中存在',()=>{
 const id='TimeOfNeedPlayer',xml=p.example.replace('</Skills>',group(id)+'</Skills>');
 const run=(disabledAuras,code=xml)=>p.prepare({engineVersion,code,disabledAuras},false,true).request;
 const req=run([id]);engine.adapt(req,null);
 assert.ok(req.xml.includes(group(id).replace('enabled="true"','enabled="false"')));
 assert.deepEqual(engine.readSwitches(req,{groups:[{enabled:false,gems:[{skillId:id}]}]}),['紧急时刻']);
 for(const groups of [[],[{enabled:true,gems:[{skillId:id}]}]])assert.throws(()=>engine.readSwitches(req,{groups}),/确认关闭/);
 for(const ids of [[id,id],['WarBannerReservationPlayer'],[],id])assert.throws(()=>run(ids),/开关/);
 for(const x of [p.example,xml.replace('mainSocketGroup="1"','mainSocketGroup="2"'),xml.replace(group(id),group(id)+group(id)),xml.replace(group(id),group(id).replace('<Skill ','<Skill source="Item:1" '))])
  assert.throws(()=>run([id],x),/单独关闭/)
});
test('回读允许新增节点，禁止静默丢失原节点、专精、涂油、属性、珠宝与变体',()=>{
 const xml='<Spec nodes="1,2"><WeaponSet1 nodes="2"/><Socket nodeId="3" itemId="8"/><AttributeOverride strNodes="2"/><VariantOverride nodeId="1" effectId="9"/></Spec>\nAllocates Test\n';
 assert.equal(engine.validateTree(xml,xml.replace('1,2','1,2,3')).retained,2);
 for(const item of ['1,2','<WeaponSet1','strNodes','Allocates','itemId','effectId'])
  assert.throws(()=>engine.validateTree(xml,xml.replace(item,'unknown')),/天赋|涂油/);
 assert.equal(engine.validateTree(xml,xml.replace('Allocates',''),[{slot:'Amulet'}]).oilLines,null)
});
test('旗帜抗性独立计算，不能覆盖主结果伤害、承伤或推算常驻精魂',()=>{
 const sim=on=>{
  const pool=n=>({FireResist:n,ColdResist:n,LightningResist:n});
  const row={sheet:pool(on?77:75),pools:pool(on?140:101),dps:on?200:100,skillId:'Test',tree:'1_0',group:1,weaponSet:1};
  const stage={map:row,boss:row};
  return {before:stage,after:stage,audit28:{verifiedGrants:true,disabled:[],quests:{summary:'test'},scenario:[{remaining:-38}]},limits:'test'}
 };
 const base=sim(false),trial=sim(true);
 engine.compareBanner(base,trial);
 assert.deepEqual(base.audit28.banner.before.totalGain,[39,39,39]);
 assert.equal(base.before.map.dps,100);
 assert.equal(JSON.stringify(engine.summary(base)).includes('200'),false);
 assert.equal(engine.summary(base).国服已实测,false);
 trial.audit28.scenario[0].remaining=1;
 assert.throws(()=>engine.compareBanner(base,trial),/保留/);
 const req={xml:'<ConfigSet id="1"></ConfigSet>'};
 const x=engine.bannerRequest(req,base.audit28);
 assert.match(x.xml,/bannerPlanted/);assert.doesNotMatch(req.xml,/bannerPlanted/);
 assert.equal(engine.bannerRequest(x,base.audit28),null);
 assert.equal(engine.bannerRequest(req,{...base.audit28,quests:null}),null)
});
test('带 enchant 标记的涂油需由改动前后地图和首领的生效节点共同证明',()=>{
 const xml='<Spec nodes="1,2"/>\n{enchant}Allocates Test\n';
 const tree=engine.validateTree(xml,xml),item={name:'Test',id:133};
 const row={grantedNodes:[item]},scene={map:row,boss:row};
 assert.equal(tree.oilLines,1);
 engine.grants({xml},{before:scene,after:scene},tree);
 assert.deepEqual(tree.granted,[item]);assert.equal(tree.unconfirmed,0);
 engine.grants({xml},{before:scene,after:{map:row,boss:{}}},tree);
 assert.deepEqual(tree.granted,[]);assert.equal(tree.unconfirmed,1)
});
test('规划不能跨引擎或精魂开关使用上次的辅助目录',async()=>{
 const state={hash:'h',group:1,weaponSet:1,available:0,engineVersion,supportKey:'A'};
 const saved={imported:'B',key:'A',menu:{group:1,weaponSet:1}};
 const card={pobSupports:saved,archive:{hash:'h'},importedCode:'B',pobGroups:[{index:1,enabled:true,name:'Spark'}]};
 const run=()=>require('../pob-plan.cjs').suggest(card,state,()=>assert.fail('不得调用模型'));
 await assert.rejects(run(),/辅助目录/);
 saved.engineVersion=engineVersion;saved.disabledAuras=['MagmaBarrierPlayer'];
 await assert.rejects(run(),/辅助目录/)
});
test('新版 MCP 使用合成导出码完成比较、辅助和灵体查询，摘要不包含源码或构筑', {skip:!installed,timeout:90000},async()=>{
 const input={code,engineVersion,group:1};
 const result=await callTool('pob_compare',{...input,upgrade:true,life:100,fire:35});
 assert.equal(result.error,undefined);assert.equal(result.engine,engine.engine);
 assert.equal(result.before.map.dps,125.35);
 assert.equal(result.before.map.pools.Life,1002);assert.equal(result.after.boss.pools.Life,1102);
 assert.equal(result.after.boss.maximumHit.Fire,882);
 assert.deepEqual(result.steps.map(x=>x.kind),['upgrade','mods']);
 assert.equal(result.audit28.quests,null);
 const evidence=require('../wegame-pob.cjs').evidence(result,{life:1002,es:0,mana:500});
 assert.equal(evidence.模拟环境.国服已实测,false);
 assert.equal(require('../pob-research.cjs').assess(result).engine,engine.engine);
 assert.doesNotMatch(JSON.stringify([result,evidence]),/PathOfBuilding2|SkillGemSpark/);
 assert.ok(!JSON.stringify([result,evidence]).includes(code));
 const menu=await callTool('pob_supports',input);
 assert.equal(menu.engineVersion,engineVersion);assert.equal(menu.skillId,'SparkPlayer');assert.ok(menu.total>0);
 const minions=await callTool('pob_minions',{engineVersion,query:'混沌狂热者'});
 assert.ok(minions.total>0)
});

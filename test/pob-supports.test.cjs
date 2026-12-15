'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const sup=require('../pob-supports.cjs'),p=require('../pob.cjs'),planner=require('../pob-plan.cjs'),{callTool}=require('../mcp.cjs');
const zip=x=>require('node:zlib').deflateSync(x).toString('base64url');
const add=(xml,gem)=>xml.replace('</Skill>',gem+'</Skill>');
const pierce='<Gem gemId="Metadata/Items/Gems/SupportGemPierceThree" variantId="PierceSupportThree" nameSpec="Pierce III" level="1" quality="0" enabled="true"/>';
const controlled='<Gem gemId="Metadata/Items/Gems/SupportGemControlledDestruction" variantId="ControlledDestructionSupport" nameSpec="Controlled Destruction" level="1" quality="0" enabled="true"/>';
const spark=add(p.example,controlled),code=zip(spark);
const swap={index:2,from:'Controlled Destruction',to:'Pierce II'};
const menu={group:1,weaponSet:1,skillId:'SparkPlayer',current:[{index:2,name:swap.from,family:swap.from,editable:true},{index:3,name:'Pierce III',family:'Pierce',editable:true}],options:[{name:'Pierce II',family:'Pierce'},{name:'Rapid Casting II',family:'Rapid Casting'}]};
test('辅助必须对应现有组内位置和原宝石，模型不能塞入新孔、同族或未通过目录核对的辅助',()=>{
 assert.equal(sup.label(swap.from),'精准破坏');
 for(const bad of [null,[],[swap,swap],[swap,{...swap,index:3}],...[{index:0},{index:8},{from:swap.to},{to:'https://secret'},{level:20},{quality:30}].map(x=>[{...swap,...x}])])
  assert.throws(()=>p.prepare({code,supports:bad}),/辅助/);
 assert.throws(()=>sup.plan([swap],menu),/同族/);
 assert.throws(()=>sup.validate({ok:true,result:{supports:[{...swap,index:4}]}},{supports:[swap]}),/核验/);
 const ctx={routes:[],menu:{sockets:[]},supports:menu};
 const answer={reason:'验证',tradeoff:'核对覆盖',upgrade:false,attributes:[],target:0,runes:[],supports:[{index:2,to:'Rapid Casting II'}]};
 assert.deepEqual(planner.validate(answer,ctx).supports,[{...swap,to:'Rapid Casting II'}]);
 for(const supports of [[{index:1,to:'Rapid Casting II'}],[{index:2,to:'Unknown'}],[{index:2,to:'Pierce II'}],null])assert.throws(()=>planner.validate({...answer,supports},ctx));
 assert.throws(()=>sup.format({ok:true,id:1,result:menu},{group:2}),/无法获取/);
 assert.throws(()=>sup.format({ok:true,id:1,result:menu},{minion:{action:'Other'}}),/无法获取/);
 assert.throws(()=>sup.validate({error:'supportDisabled2'},{}),/第 2 颗/)
});
test('辅助候选绑定当前构筑和武器组，勾选才提供动作与候选，拒绝过期建议',async()=>{
 const profile=require('../demo.js')(),card={archive:{hash:'h',profile},importedCode:'private-code',pobGroups:[{name:'Spark',enabled:true,index:1}],pobSupports:{key:'private-quote',imported:'private-code',menu}};
 const input={group:1,hash:'h',weaponSet:1,available:0,settingsRevision:'r',supportKey:'private-quote'};
 const reply={target:0,attributes:[],runes:[],supports:[],upgrade:false,reason:'保留',tradeoff:'没有明确提升'};
 const fake=async(prompt,schema)=>{
  assert.ok(schema.required.includes('supports'));assert.ok(!prompt.includes('private-'));
  const facts=JSON.parse(prompt.split('\n资料如下\n').at(-1));
  assert.equal(facts.辅助候选[1][0],'Rapid Casting II');assert.equal(facts.所选动作,'SparkPlayer');return reply
 };
 assert.deepEqual((await planner.suggest(card,input,fake)).supports,[]);
 await assert.rejects(planner.suggest(card,{...input,weaponSet:2},fake),/目录/);
 await planner.suggest(card,{...input,supportKey:undefined},async(prompt,schema)=>{assert.ok(!prompt.includes('Rapid Casting II'));assert.ok(!schema.required.includes('supports'));return reply});
 await assert.rejects(planner.suggest(card,input,async()=>{card.pobSupports=null;return reply}),/变化/)
});
const installed=process.platform==='win32'&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 PoB2 与 MCP 核对普通辅助目录、保留原族、魔耗和理论伤害，拒绝不存在的位置',{skip:!installed,timeout:90000},async()=>{
 const list=await callTool('pob_supports',{code,query:'穿透'});
 assert.ok(!list.error,list.error);assert.equal(list.current[0].label,'精准破坏');assert.ok(list.current[0].applied);
 assert.ok(list.options.some(x=>x.name===swap.to&&x.label==='穿透 II'));
 const r=await callTool('pob_compare',{code,supports:[swap]});
 assert.ok(!r.error,r.error);assert.equal(r.steps[0].kind,'supports');
 assert.equal(r.before.map.manaCost,41);assert.ok(r.before.map.manaRate>0);assert.equal(r.after.map.requirements.Dex,5);
 assert.ok(r.delta.boss.dpsPct<0);assert.equal(r.supports[0].index,2);
 await assert.rejects(p.compare({code:add(spark,pierce),supports:[swap]}),/同族/);
 await assert.rejects(p.compare({code,supports:[{...swap,index:3}]}),/原孔位/);
 await assert.rejects(p.compare({code,supports:[{...swap,from:'Pierce III'}]}),/原孔位/)
});
test('真实 PoB2 验证灵体动作，替换辅助后重新计算精魂，超保留不外推整组',{skip:!installed,timeout:90000},async()=>{
 const xml=add(p.example.replace('Spark','Spectre: {0}').replace('SkillGemSpark','SkillGemSummonSpectre').replace('variantId="Spark"','skillId="SummonSpectrePlayer" variantId="SummonSpectre"'),pierce);
 const minion={id:'Metadata/Monsters/VaalMonsters/Zealots/VaalFlayedSpearLightningUltimatium_',action:'VaalZealotLightningSpark',count:1,nextCount:2,uptime:80};
 const selected=await p.supportMenu({code:xml,minion});assert.ok(selected.options.some(x=>x.name==='Hulking Minions'&&x.label==='魁梧仆从'));
 const r=await p.compare({code:xml,minion,supports:[{index:2,from:'Pierce III',to:'Hulking Minions'}]});
 assert.deepEqual(r.steps.map(x=>x.kind),['supports','quantity']);
 assert.ok(Math.abs(r.steps[0].boss.hitDps-155.7295833)<.001);
 assert.ok(Math.abs(r.delta.boss.unitPct-20.24096386)<.001);
 assert.deepEqual(r.steps.map(x=>x.freeSpirit),[28,-44]);assert.ok(r.steps[0].freeSpirit<r.before.map.freeSpirit);
 assert.ok(r.gaps.some(x=>x.includes('精魂')));assert.equal(r.after.boss.unit.scenario,null);
 await assert.rejects(p.supportMenu({code:xml}),/灵体/)
});

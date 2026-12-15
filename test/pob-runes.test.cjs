'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const r=require('../pob-runes.cjs'),p=require('../pob.cjs'),planner=require('../pob-plan.cjs'),{callTool}=require('../mcp.cjs');
const installed=process.platform==='win32'&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
const edit={slot:'Helm',index:1,from:'Glacial Rune',to:'Greater Resolve Rune'};
const menu={sockets:[{slot:'Helm',index:1,from:'Glacial Rune'}],options:[{id:'Greater Resolve Rune'}]};
const nodes=[{id:56651},{id:38143,attribute:'dex'}];
const code=p.example.replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><Item id="1">\nRarity: RARE\nTest\nKamasan Tiara\nItem Level: 81\nSockets: S\nRune: Glacial Rune\nImplicits: 1\n{enchant}{rune}+14% to Cold Resistance\n+22 to maximum Life\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Helmet" itemId="1"/></ItemSet></Items></PathOfBuilding2>');
test('符文参数不允许添加孔位、重复、改动锁定件或同次试穿部位',async()=>{
 assert.equal(r.plan([edit],menu)[0].slot,'Helmet');
 for(const x of [{slot:'Ring'},{index:0},{index:2},{from:'None'},{to:'Unknown'},{raw:'mods'},{to:edit.from},{to:'Iron Rune'}])
  assert.throws(()=>r.plan([{...edit,...x}],menu));
 assert.throws(()=>r.plan([edit,edit]));assert.throws(()=>r.plan([edit],menu,['Helm']));
 assert.throws(()=>r.validate({runes:[edit]},{ok:true,result:{runes:[{...edit,index:2}]}}));
 await assert.rejects(p.compare({code,runes:[edit]},undefined,null,null,{items:[{slot:'Helm'}]}),/同时更换/)
});
test('从固定版引擎读取 36 项符文等级与效果，校验 WeGame 和导出码的孔位及旧符文',{skip:!installed},()=>{
 const g={inventoryId:'Helm',frameType:2,sockets:[{type:'rune'}],socketedItems:[{socket:0,typeLine:'冰川符文'}]};
 const inspect=x=>r.inspect({equipments:[{...g,...x}],role:{level:81}},code);
 assert.equal(inspect({}).sockets[0].from,'Glacial Rune');assert.equal(inspect({}).options.length,36);
 assert.equal(r.catalogue(29).length,18);
 assert.match(r.catalogue(30).find(x=>x.id===edit.to).effect,/12.*智慧/);
 for(const x of [{frameType:3},{corrupted:true},{mirrored:true},{sanctified:true},{socketedItems:[]},{sockets:[]},{socketedItems:[{socket:0,typeLine:'高级冰川符文'}]}])
  assert.equal(inspect(x).sockets.length,0)
});
test('真实 PoB2 替换符文扣除旧冰抗，先试算天赋和符文再升技能，原孔错误时拒绝',{skip:!installed,timeout:60000},async()=>{
 const compressed=require('node:zlib').deflateSync(code).toString('base64url');
 const x=await callTool('pob_compare',{code:compressed,runes:[edit],passives:{available:2,nodes},upgrade:true});
 assert.ok(!x.error,x.error);
 assert.deepEqual(x.steps.map(a=>a.kind),['passives','runes','upgrade']);
 const [a,b]=x.steps;assert.equal(a.sheet.ColdResist-b.sheet.ColdResist,14);assert.equal(b.sheet.Int-a.sheet.Int,12);
 assert.equal(x.before.map.pools.Life,x.after.map.pools.Life);
 for(const v of [{from:'None'},{index:2}])await assert.rejects(p.compare({code,runes:[{...edit,...v}]}),/符文/)
});
const answer={target:38143,attributes:[{id:38143,attribute:'dex'}],runes:[{slot:'Helm',index:1,to:edit.to}],upgrade:true,reason:'补足智慧',tradeoff:'损失冰抗'};
test('模型不能伪造路线、属性点或符文，点数不足时不改动手动设置',()=>{
 const ctx={menu,available:2,routes:[{target:38143,path:[{id:56651},{id:38143,attribute:true}]}]};
 assert.deepEqual(planner.validate(answer,ctx).nodes,nodes);
 for(const x of [{target:1},{attributes:[]},{attributes:[{id:56651,attribute:'int'}]},{runes:[{slot:'Ring'}]},{runes:[{slot:'Helm',index:1,to:'Greater Storm Rune'}]},{upgrade:'true'}])assert.throws(()=>planner.validate({...answer,...x},ctx));
 assert.throws(()=>planner.validate(answer,{...ctx,available:1}),/还缺/);
 assert.throws(()=>planner.validate(answer,{...ctx,menu:{...menu,sockets:[]}}),/孔位/)
});
test('按玩家配置调用一次选案接口，过滤私人字段、保护锁定件、拒绝过期构筑',async()=>{
 const profile=require('../demo.js')(),card={archive:{hash:'h',profile},importedCode:'private-code',pobGroups:[{name:'Spark',enabled:true,index:1}],pobRunes:menu};
 const input={group:1,hash:'h',weaponSet:1,available:0,settingsRevision:'r',strategy:{locked:['Helm']}};
 const a={...answer,target:0,attributes:[],runes:[]};
 let calls=0;
 const call=async(text,schema,revision)=>{
  calls++;assert.equal(revision,'r');assert.ok(!text.includes('private-code')&&!text.includes(profile.hero));
  const data=JSON.parse(text.split('\n资料如下\n').at(-1));assert.deepEqual(data.天赋路线,[]);assert.deepEqual(data.允许调整的孔,[]);
  assert.ok(schema.required.includes('runes'));return a
 };
 assert.equal((await planner.suggest(card,input,call)).upgrade,true);assert.equal(calls,1);
 await assert.rejects(planner.suggest(card,input,async()=>{card.importedCode='another';return a}),/变化/)
});

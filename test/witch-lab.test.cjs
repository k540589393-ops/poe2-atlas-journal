'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const lab=require('../witch-lab.cjs'),trigger=require('../witch-triggers.cjs'),pob=require('../pob.cjs');
const route={driver:'天雷之珠',mode:'CoA+CoC',spell:'风暴漩涡',second:'电弧'};
const row=()=>({driver:route.driver,sockets:[{name:'CoA',mana:95},{name:'CoC',mana:60}],mode:route.mode,entry:71,issues:[]});
const profile={hero:'secretHero',share:'private-share',level:81,role:'Lich',gear:[],skills:[]};
test('女巫研究记录快照隔离，按实测次数算资源，保留零触发与计时反例',t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'witch-'));t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const journal=lab.journal(folder,'main');
 assert.throws(()=>lab.journal(folder,'../escape'));
 journal.add({rows:[{id:1,route:row()}]},'first');
 const [first]=journal.list('first');
 assert.equal(first.current,true);assert.equal(first.snapshot,undefined);
 journal.sample(first.id,1,20,12,[0,3]);
 journal.record(first.id,1,'演示',[10,30,20],[25,24,26]);
 const [result]=journal.list('next');
 assert.equal(result.current,false);
 assert.equal(result.samples[0].rate,51.6);assert.deepEqual(result.samples[0].idle,['CoA']);
 assert.equal(result.runs[0].saved,-25);
 assert.throws(()=>journal.sample(first.id,1,0,12,[3,1]));
 assert.throws(()=>journal.sample(first.id,1,15,12,[3]));
 assert.throws(()=>journal.record(first.id,1,'演示',[2,4,0],[1,1,2]));
 for(let i=0;i<13;i++)journal.add({rows:[]},'abc');
 assert.equal(journal.list('abc').length,12)
});
test('双辅助必须比两种单换更好。独立相乘不算超额收益。保留增加和未覆盖伤害不能推荐',()=>{
 const result=after=>({issues:[],map:{before:100,after},boss:{before:100,after}});
 const r={a:result(110),b:result(120),both:result(132),secondary:[]};
 assert.deepEqual(lab.decide(r),[]);assert.ok(Math.abs(r.both.boss.extra)<1e-9);
 r.both=result(119);assert.match(lab.decide(r).join(''),/单换/);
 const unit=cost=>({unit:{hitDps:120,spiritCost:cost}});
 const m={before:{map:unit(49),boss:unit(49)},after:{map:unit(64),boss:unit(64)}};
 assert.match(lab.measurement(m,true).issues[0],/保留增加/);
 m.after.boss.unit.hitDps=null;
 assert.throws(()=>lab.measurement(m,true),/没有覆盖/)
});
test('模型不能绕过选定角色、技能组和构筑快照，重复孔位与同族组合拒绝',async()=>{
 const card={archive:{profile,hash:'h'},pobGroups:[],importedCode:'ok'};
 await assert.rejects(lab.study(card,{code:'abc',hash:'h'},()=> 'wrong'),/变化/);
 const menu={current:[{index:2,editable:true,name:'First',family:'F'},{index:3,editable:true,name:'Second',family:'S'}],options:[{name:'New',family:'S'}]};
 assert.throws(()=>lab.hypothesis({hypothesis:'理由',risk:'风险',a:{index:2,to:1},b:{index:2,to:1}},menu),/同族|重复/);
 await assert.rejects(lab.study(card,{code:'abc',hash:'h',group:1,weaponSet:1},()=> 'ok'),/主技能/)
});
test('跨流派两轮读取实测摘要，审核不接受失败编号，模型看不到角色名与构筑码',async()=>{
 const book=Object.fromEntries([...trigger.targets,...Object.values(trigger.keys),'魔侍神射手'].map(k=>[k,{xml:'not-sent'}]));
 let calls=0;
 const ask=async body=>{
  assert.doesNotMatch(body,/secretHero|private-share|private-code|not-sent/);
  calls++;
  if(calls===2)assert.match(body,/精魂还缺/);
  if(calls===3)return {pick:1,reason:'不合法',falsify:'验证'};
  return {...route,...(calls===2?{mode:'CoC',spell:'电弧',second:''}:{}),hypothesis:'验证',risk:'风险',adapt:'法术',firstTest:'复测'}
 };
 const r=await lab.explore(profile,{code:'private-code',weaponSet:1},[],ask,()=>{},{catalog:()=>book,evaluate:async()=>({...row(),issues:calls===1?['精魂还缺 20']:[]})});
 assert.equal(calls,3);assert.equal(r.pick,0);assert.match(r.reason,/复核/);
 assert.ok(!JSON.stringify(r).includes('private-code'))
});
const installed=fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 PoB2 资源试算只报告精魂与魔耗，触发法术不返回虚假 DPS',{skip:!installed,timeout:120000},async()=>{
 const book=trigger.catalog();
 const xml=pob.example.replace('<Skills>','<Items weaponSet="1"><ItemSet id="1" weaponSet="1"></ItemSet></Items><Skills activeSkillSet="1"><SkillSet id="1">').replace('</Skills>','</SkillSet></Skills>');
 assert.throws(()=>trigger.assemble(xml,book,{...route,second:route.spell}),/重复/);
 assert.throws(()=>trigger.assemble(xml,book,{...route,driver:'<Gem />'}),/起手/);
 const {build}=trigger.assemble(xml,book,route);
 const r=await trigger.evaluate(xml,1,route,book);
 assert.equal(r.spirit-r.free,200);assert.deepEqual(r.sockets.map(c=>c.energy),[80,110]);
 assert.ok(r.cost>r.entry&&r.issues.length);assert.equal(r.dps,undefined);
 const compare=await pob.compare({code:build,group:2,weaponSet:1,life:1});
 assert.equal(compare.before.boss.dps,null);assert.equal(compare.before.boss.triggerUnverified,true);
 assert.equal(compare.delta.boss.dpsPct,null)
});

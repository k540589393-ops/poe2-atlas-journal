'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),t=require('../trade-live.cjs'),r=require('../rules.js'), {attach}=require('../loadout.cjs');
function profile(owners=['Weapon','Weapon2'],ordinary=false){
 const p=demo();
 p.gear=p.gear.filter(g=>!/^(Weapon|Offhand)/.test(g.slot));
 p.gear.push(...['Weapon','Weapon2'].map(slot=>({slot,kind:'法杖',name:'样例'+slot,base:'法杖',mods:['法术伤害提高 40%'],req:'等级 30',props:'法杖'})));
 const name='样例法术',req='智慧 50',supports=[];
 p.skills=[{name,level:'10',count:1,supports,req}];
 const raw=p.gear.filter(g=>owners.includes(g.slot)).map(g=>({inventoryId:g.slot,name:g.name,grantedSkills:[{values:[['等级 10 '+name,0]]}]}));
 const str=v=>String(v??'');
 return attach(p,raw,[{baseType:name,inventoryId:ordinary?'SkillGem':null,requirements:req}],[],str,str);
}
const input=set=>({count:2,wallet:{chaos:3},league:'瓦尔克拉斯征服者',hash:'sample',phase:'plan',strategy:{weaponSet:set},relax:true});
const search=slot=>({searches:[{slot,key:'spell',min:35},{slot:'Belt',key:'life',min:30}]});

const {callTool}=require('../mcp.cjs');

test('两组武器授予同名技能时不能由联查模型拿任一来源换其他武器',async()=>{
 const p=profile(),card={archive:{profile:p,hash:'sample'}};
 for(const [group,slot] of [['1','Weapon'],['2','Weapon2']]){
  // 模型即使忽略可换列表，服务端仍需在分发查询前阻止丢失授予技能。
  await assert.rejects(t.live(card,input(group),()=>search(slot)),/搜索部位/);
  assert.ok(!t.context(p,input(group)).facts.可换部位.includes(slot))
 }
});

test('来源有歧义时只保留可能部位，兼容 MCP，保留待核需求和关联主动技能',()=>{
 const p=profile(),skill=p.skills[0];
 assert.deepEqual(skill.grantSources,['Weapon','Weapon2']);
 assert.equal(skill.grantedBy,undefined);
 skill.linked.push({name:'内嵌法术',support:false,req:'智慧 90'});
 assert.equal(callTool('build_context',{profile:p}).error,undefined);
 const rules=r(p,()=>({}));
 assert.deepEqual(rules.activeRequirements().filter(x=>!x.slot).map(x=>x.req.int),[50,90]);
 assert.ok(p.gear.slice(-2).every(g=>/授予/.test(rules.protect(g))))
});

test('仅备用武器授予技能时不锁主手，明确标记的来源丢失授予详情仍需保护',()=>{
 const p=profile(['Weapon2']),skill=p.skills[0];
 assert.equal(skill.grantedBy,'Weapon2');
 assert.equal(skill.grantSources,undefined);
 assert.ok(t.context(p,input('1')).facts.可换部位.includes('Weapon'));
 assert.ok(!t.context(p,input('2')).facts.可换部位.includes('Weapon2'));
 delete p.gear.find(g=>g.slot==='Weapon2').grants;
 assert.ok(!t.context(p,input('2')).facts.可换部位.includes('Weapon2'));
 assert.equal(r(p,()=>({})).activeRequirements().find(x=>!x.slot).req.int,50)
});

test('MCP 直接试穿保留多来源标记，不能绕过授予技能保护',async()=>{
 const p=profile(['Gloves','Belt']);
 const items=['Gloves','Ring'].map(slot=>({slot,mods:['+25 全属性'],price:1,currency:'chaos'}));
 const result=await callTool('compare_kits',{profile:p,items,wallet:{chaos:3}});
 assert.match(result.error,/候选 0 的部位受保护/)
});

test('同名普通宝石不锁两组法杖，保留自身需求，模型仍能选中通过的整套',async()=>{
 const p=profile(undefined,true),card={archive:{profile:p,hash:'sample'}};
 assert.equal(p.skills[0].grantSources,undefined);
 assert.equal(p.skills[0].grantedBy,undefined);
 assert.equal(r(p,()=>({})).activeRequirements().find(x=>!x.slot).req.int,50);
 for(const [group,slot] of [['1','Weapon'],['2','Weapon2']]){
  const plan=await t.live(card,input(group),()=>search(slot));
  const batches=plan.queries.map((q,i)=>({queryId:'test'+i,total:1,items:[{id:'sample'+i,price:1,currency:q.currency,
   mods:[i?'+55 生命上限':'法术伤害提高 55%'],req:'等级 30',props:i?'':'法杖',base:i?'腰带':'其他法杖'}]}));
  const result=await t.live(card,{...input(group),phase:'choose',batches,id:plan.id},
   ()=>({decision:'选择通过的整套',choices:[{id:0},{id:1}]}));
  assert.deepEqual(result.items.map(x=>x.slot),[slot,'Belt']);
  assert.deepEqual(result.paid,{chaos:2})
 }
});

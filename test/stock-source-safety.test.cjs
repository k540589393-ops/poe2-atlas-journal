'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),rules=require('../rules.js'),market=require('../market-core.js');
const {context,buildQueries,candidates}=require('../trade-live.cjs');
const input={count:2,wallet:{divine:5},league:'瓦尔克拉斯征服者',strategy:{mode:'improve'}};
const search=slot=>({slot,key:'life',min:40});
const stock=(id,mods)=>({id,price:1,currency:'divine',mods:['+50 生命上限',...mods]});

test('未安装计算组件也保留触发组主动宝石，辅助与侍从子技能另算',()=>{
 const p=demo();
 const linked=[{name:'彗星',support:false,req:'智慧 90'},{name:'辅助',support:true,req:'智慧 98'}];
 p.skills=[{name:'暴击时施放',req:'智慧 40',linked},
  {name:'召唤侍从',req:'',linked:[{name:'旋风击',support:false,req:'智慧 120'}]}];
 const known=rules(p,()=>({})).activeRequirements().filter(g=>g.slot===null);
 assert.deepEqual(known.map(g=>g.req.int),[40,0,90])
});

test('不能用现装的全局宝石豁免证明移除豁免后的装备可用',()=>{
 const profile=demo(),r=rules(profile,()=>({}));
 for(const mod of ['技能宝石对属性无需求','技能宝石对属性需求降低 12% (rune)','装备和技能宝石的属性需求降低 5%',
  '技能宝石属性需求降低 10%','Skill Gems have no Attribute Requirements']){
  const item={slot:'Helm',mods:[mod]};
  assert.match(r.protect(item),/属性倍率或需求/);
  assert.match(market.unsafeReplacement(item),/属性倍率或需求/)
 }
 assert.equal(market.unsafeReplacement({mods:['穿戴对人物属性无需求']}),'')
});

test('技能只有装备来源时保护该槽，同名的普通技能仍有独立需求',()=>{
 const p=demo(),glove=p.gear.find(g=>g.slot==='Gloves');
 glove.grants=['示例技能'];
 const gem={name:'示例技能',level:'18',quality:20,supports:[],req:'智慧 95'};
 p.skills.push({...gem,grantedBy:'Gloves',req:'智慧 180'},gem);
 const r=rules(p,()=>({}));
 const known=r.activeRequirements().filter(s=>s.name===gem.name);
 assert.deepEqual(known.map(s=>s.req.int),[95]);
 assert.match(r.protect(glove),/授予/);
 assert.ok(!r.upgradePlan().picks.some(x=>x.g===glove));
 const c=context(p,input);
 assert.ok(!c.facts.可换部位.includes('Gloves'));
 assert.throws(()=>buildQueries(c,{searches:[search('Gloves'),search('Belt')]}),/部位/);
 p.skills=p.skills.filter(s=>!s.grantedBy);
 assert.equal(r.protect(glove),'');
 assert.ok(context(p,input).facts.可换部位.includes('Gloves'))
});

test('只汇总常驻抗性，兼容前后缀、负值、双抗和符文',()=>{
 const r=rules(demo(),()=>({}));
 const res=mods=>{
  const v=r.itemValues({mods});
  return [v.fire,v.ice,v.light,v.chaos]
 };
 assert.deepEqual(res(['+16% 火焰与混沌抗性 (rune)','冰霜和闪电抗性 +12%','所有元素抗性 +8%',
  '闪电抗性降低 3%','混沌抗性 -5%','+1% 冰霜抗性上限']),[24,20,17,11]);
 assert.deepEqual(res(['全部抗性 +6%','−3％ 冰霜抗性 (desecrated)']),[6,3,6,6]);
 assert.deepEqual(res(['低血时 +20% 火焰抗性','深渊损耗同时作用于 10% 冰霜抗性',
  '每件有冰霜抗性词缀的装备物品，使火焰与闪电抗性 +5%','在场的敌人的火焰抗性 -10%',
  '在场的友军的所有元素抗性 +20%','每个镶嵌的插槽使混沌抗性 +6%','伤害穿透 30% 冰霜抗性']),
  [0,0,0,0])
});

test('改变本人抗性规则的旧装备需保留，不误伤敌方词缀或普通抗性上限',()=>{
 const p=demo(),belt=p.gear.find(g=>g.slot==='Belt');
 for(const mod of ['你没有闪电抗性','你不具有元素抗性','混沌抗性归零',
  '闪电抗性不对承受的闪电伤害生效','你的抗性上限为 45%']){
  belt.mods=[mod];
  assert.match(market.unsafeReplacement(belt),/抗性/);
  assert.ok(!context(p,input).facts.可换部位.includes('Belt'))
 }
 belt.mods=['在场的敌人没有元素抗性','+1% 火焰抗性上限'];
 assert.equal(market.unsafeReplacement(belt),'');
 assert.ok(context(p,input).facts.可换部位.includes('Belt'))
});

test('官方挂单进入 AI 候选前排除禁用抗性物品，低血抗性不算常驻',()=>{
 const c=context(demo(),input);
 const queries=buildQueries(c,{searches:[search('Belt'),search('Gloves')]});
 const pool=candidates(c,queries,[
  {queryId:'belt',items:[stock('unsafe01',['你没有闪电抗性']),stock('normal01',['低血时 +20% 火焰抗性'])]},
  {queryId:'glove',items:[stock('unsafe02',['混沌抗性归零']),stock('normal02',['+20% 火焰抗性'])]}
 ]);
 assert.deepEqual(pool.map(i=>[i.id,i.listing,i.values.fire]),[[0,'normal01',undefined],[1,'normal02',20]])
});

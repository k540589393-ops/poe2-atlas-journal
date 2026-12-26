'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {squireAttributes}=require('../squire-attributes.cjs');
const {passiveFacts}=require('../squire-passives.cjs');
// Requirements below are synthetic. They do not describe a particular item.
const sample=()=>({
 level:80,str:150,dex:199,int:400,role:'Knight',talents:{allocated:[8791]},gear:[],
 skills:[{name:'召唤侍从',level:'18',quality:20,supports:['单属性','双属性','元素军械 II'],
  linked:[{name:'单属性',req:'等级 70 · 敏捷 120',support:false},
   {name:'双属性',req:'76 力量 · 40 智慧',support:false},
   {name:'元素军械 II',req:'力量 20',support:true}]}]
});
test('国服侍从 · 角色减一级，技能等级和普通品质只加全属性，力量继承只加一次',()=>{
 const p=sample(),snapshot=structuredClone(p),tree=passiveFacts(p,'1');
 assert.equal(tree.sturdyAlly,true);
 const a=squireAttributes(p,tree);
 assert.equal(a.level,79);assert.equal(a.skillLevel,18);assert.equal(a.base,108);
 assert.equal(a.quality,20);assert.equal(a.qualityBonus,20);assert.equal(a.inheritedStr,150);
 assert.deepEqual(a.gems,[{name:'单属性',keys:['dex'],bonus:50},{name:'双属性',keys:['str','int'],bonus:25}]);
 assert.deepEqual(a.fromGems,{str:25,dex:50,int:25});
 assert.deepEqual(a.known,{str:303,dex:178,int:153});assert.equal(a.complete,true);
 assert.ok(a.notes.some(n=>n.includes('独立装备')));
 assert.deepEqual(squireAttributes(p,tree,{str:175}).known,{str:328,dex:178,int:153});
 assert.deepEqual(squireAttributes(p,{sturdyAlly:false}).known,{str:153,dex:178,int:153});
 assert.deepEqual(p,snapshot)
});
test('单属性按需求类型计，忽略需求大小和辅助颜色，属性需求不完整时不翻倍',()=>{
 const p=sample(),g=p.skills[0],tree={sturdyAlly:false};
 g.level='20（最高等级）';g.quality=0;
 g.linked[0].req='敏捷 1';g.linked[2].support=false;
 const a=squireAttributes(p,tree);
 assert.equal(a.complete,true);assert.equal(a.base,120);
 assert.deepEqual(a.known,{str:145,dex:170,int:145});
 g.linked[0].req='敏捷 120 · 智慧 ?';
 const b=squireAttributes(p,tree);
 assert.equal(b.complete,false);
 assert.deepEqual(b.fromGems,{str:25,dex:0,int:25});
 assert.deepEqual(b.gems[0],{name:'单属性',keys:[],bonus:null})
});
test('缺失品质、过期天赋、仅有技能名时只报可核实小计',()=>{
 const p=sample(),g=p.skills[0];
 delete g.quality;delete g.linked;
 const a=squireAttributes(p,{sturdyAlly:true,stale:true});
 assert.equal(a.qualityBonus,null);assert.equal(a.inheritedStr,null);
 assert.deepEqual(a.known,{str:108,dex:108,int:108});assert.equal(a.complete,false);
 assert.ok(a.notes.some(n=>n.includes('品质')));
 assert.ok(a.notes.some(n=>n.includes('继承')));
 assert.ok(a.notes.some(n=>n.includes('属性需求')))
});
test('需求来自对应技能组，不能把本体同名技能或重复技能组当作额外镶嵌',()=>{
 const p=sample(),g=p.skills[0],tree={sturdyAlly:false};
 g.linked=[{name:'旋风击',req:'60 敏捷'}];g.supports=['旋风击','风雷钟'];
 p.skills.push({name:'风雷钟',req:'力量 200'});
 const a=squireAttributes(p,tree);
 assert.equal(a.complete,false);assert.deepEqual(a.fromGems,{str:0,dex:50,int:0});
 p.skills.push(structuredClone(g));
 const b=squireAttributes(p,tree);
 assert.equal(b.known,null);assert.equal(b.complete,false)
});
test('侍从等级、技能等级和天赋输入缺失或越界时不填假数',()=>{
 assert.equal(squireAttributes().known,null);
 const p=sample(),g=p.skills[0];
 p.level=1;assert.equal(squireAttributes(p).level,null);
 p.level=100;assert.equal(squireAttributes(p).level,99);
 for(const value of [0,41,'18+2','18.5',undefined]){
  g.level=value;
  const out=squireAttributes(p);
  assert.equal(out.skillLevel,null);assert.equal(out.base,null);assert.equal(out.known,null);assert.equal(out.complete,false)
 }
});

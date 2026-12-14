'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const {analyze}=require('../transition-core.js'),sample=require('../demo.js');
const item=(slot,kind,req,props,...mods)=>({slot,kind,req,props,mods,base:'示例'+kind});
const find=(d,k)=>d.slots.find(s=>s.slot===k);
function dual(){
 return {str:100,dex:80,int:50,life:1500,mana:300,es:450,spirit:120,res:[75,90,65,10],
  skills:[{req:'等级 50 · 力量 68 · 敏捷 60'}],gear:[
   item('Offhand','塔盾','等级 45 · 力量 71','塔盾 · 格挡几率 25%','命中值翻倍'),
   item('Weapon2','双手剑','等级 62 · 力量 90 · 敏捷 65','双手剑 · 元素伤害 4-16','附加 4 - 16 火焰伤害','附加 2 - 18 闪电伤害','+18 力量'),
   item('Weapon','单手剑','等级 36 · 敏捷 40','单手剑 · 每秒攻击次数 1.5','+10 敏捷'),
   item('Ring2','戒指','等级 36, 42 智慧','戒指','+15 力量','所有元素抗性 +10%','冰霜抗性 +12%'),
   item('Flask','药剂','等级 70','','+60 生命上限')
  ]}
}
test('双武器组各有独立底材、词缀和门槛，未指定时不猜当前面板',()=>{
 const p=dual(),copy=structuredClone(p),d=analyze(p,{});
 assert.deepEqual(p,copy);
 assert.deepEqual(d.sets.map(s=>s.items.map(i=>i.kind)),[['单手剑','塔盾'],['双手剑']]);
 assert.deepEqual(d.floor,{level:50,str:68,dex:60,int:42});
 assert.deepEqual(d.sets[0].floor,{level:50,str:71,dex:60,int:42});
 assert.deepEqual(d.sets[1].floor,{level:62,str:90,dex:65,int:42});
 assert.match(d.sets[0].items[1].props,/25%/);
 assert.deepEqual(d.sets[1].items[0].mods,p.gear[1].mods);
 assert.match(d.notes.join(''),/部分元素/);
 assert.equal(find(d,'Flask'),undefined);
 assert.deepEqual(find(d,'Weapon2').loss,{str:18});
 assert.deepEqual(find(d,'Weapon2').after,{});
 assert.match(find(d,'Weapon2').note,/未确认/)
});
test('受影响面板逐件试算，区分溢出、已有缺口、所选武器组与卸下装备自身需求',()=>{
 const first=analyze(dual(),{weaponSet:'1'}),second=analyze(dual(),{weaponSet:'2'});
 assert.deepEqual(find(first,'Weapon2').after,{});
 assert.equal(find(first,'Weapon').after.dex,70);
 assert.equal(find(second,'Weapon2').after.str,82);
 assert.deepEqual(find(second,'Weapon2').gaps,{});
 assert.equal(find(first,'Ring2').gaps.str,undefined);
 const ring=find(second,'Ring2');
 assert.deepEqual(ring.after,{str:85,fire:65,ice:68,light:55});
 assert.deepEqual(ring.gaps,{str:5,fire:10,ice:7,light:20});
 assert.match(ring.note,/火焰抗性溢出未知/);
 assert.doesNotMatch(ring.note,/冰霜/)
});
test('不会把局部护盾和精魂计算两次，也不把条件、保留或百分比当作固定值',()=>{
 const p=sample();
 p.gear.push(item('Offhand2','法器','等级 42','法器 · 能量护盾 145 · 精魂 80',
  '+55 能量护盾上限','+50 精魂','+25 魔力上限','所有法术技能等级 +2','羁绊： +20 生命上限',
  '生命上限提高 10%','附近队友的火焰抗性 +21%','当你移动时，+35 力量','+11 全属性','混沌抗性 +4%'));
 const d=analyze(p,{weaponSet:'2'});
 assert.deepEqual(find(d,'Offhand2').loss,{es:145,spirit:80,mana:25,str:11,dex:11,int:11,chaos:4});
 assert.deepEqual(find(d,'Offhand2').levels,['所有法术技能等级 +2']);
 assert.equal(find(d,'Weapon').loss.spirit,100);
 assert.equal(find(d,'Belt').after.life,p.life-60);
 assert.equal(find(d,'Boots').loss.move,25)
});
test('去除未知约束和隐私数据，保留零预算、去重锁定，空档不生成装备',()=>{
 const p=dual();
 p.hero='private-account';p.share='private-link';p.gear[1].src='private-icon';
 const d=analyze(p,{weaponSet:'2',target:' 冰系   近战 https://example.com/abc sk-private-token ',budget:0,locked:['Ring2','Ring2','Helmet','Flask','__proto__','Offhand']});
 assert.equal(d.target,'冰系 近战');
 assert.equal(d.budget,0);
 assert.deepEqual(d.locked,['Ring2','Offhand']);
 assert.equal(find(d,'Ring2').locked,true);
 assert.equal(find(d,'Weapon2').locked,false);
 assert.doesNotMatch(JSON.stringify(d),/example\.com|private-/);
 for(const budget of [null,-1,1.9,Infinity,'15',100000]){
  const empty=analyze({gear:[],skills:[]},{weaponSet:'2',budget,target:'转型'.repeat(80),locked:['Weapon2']});
  assert.equal(empty.budget,null);
  assert.equal(empty.target.length,100);
  assert.equal(empty.weaponSet,'auto');
  assert.deepEqual([empty.locked,empty.slots,empty.sets],[[],[],[]])
 }
 assert.doesNotThrow(()=>analyze(null,null))
});
test('浏览器和 CommonJS 共用同一模型，不依赖 UI 或服务端模块',()=>{
 const ctx=vm.createContext({p:sample()});
 vm.runInContext(fs.readFileSync(require.resolve('../transition-core.js'),'utf8'),ctx);
 const result=vm.runInContext('transitionCore.analyze(p,{budget:55})',ctx);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),analyze(ctx.p,{budget:55}))
});

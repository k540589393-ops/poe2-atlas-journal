'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const sample=require('../demo.js'),rules=require('../rules.js');
function dual(){
 const p=sample();
 const mod=n=>'所有召唤生物技能等级 +'+n;
 p.gear.find(g=>g.slot==='Weapon').req='力量 90';
 Object.assign(p.gear.find(g=>g.slot==='Offhand'),{req:'智慧 70',mods:[mod(1)]});
 p.gear.push({slot:'Weapon2',req:'敏捷 120',mods:[mod(2)]},{slot:'Offhand2',kind:'法器',req:'智慧 130',mods:[mod(4)]});
 p.skills[0].req='力量 40 · 敏捷 50';
 return p
}
test('切换武器组只读取对应主副手，保留共用属性要求及原始装备列表',()=>{
 const p=dual(),original=structuredClone(p),strategy={weaponSet:'1'};
 const r=rules(p,()=>({strategy}));
 const first=r.buildNeeds();
 assert.equal(first.job.plus,8);
 assert.deepEqual(first.floor,{str:90,dex:50,int:70});
 assert.ok(!first.job.kit.some(x=>['Weapon2','Offhand2'].includes(x.g.slot)));
 assert.ok(r.marketGear().some(g=>g.slot==='Offhand'));
 strategy.weaponSet='2';
 const second=r.buildNeeds();
 assert.equal(second.job.plus,10);
 assert.deepEqual(second.floor,{str:40,dex:120,int:130});
 assert.ok(!second.job.kit.some(x=>['Weapon','Offhand'].includes(x.g.slot)));
 assert.ok(!r.marketGear().some(g=>g.slot.startsWith('Offhand')));
 assert.ok(!r.upgradePlan().picks.some(x=>x.g.slot.startsWith('Offhand')));
 assert.deepEqual(p,original)
});
test('双武器未指定时取较高单组加成，各项门槛取最大值，暂不推荐副手',()=>{
 const p=dual(),r=rules(p,()=>({}));
 assert.equal(r.vocation().plus,10);
 assert.equal(r.vocation().kitSet,'2');
 assert.deepEqual(r.buildNeeds().floor,{str:90,dex:120,int:130});
 assert.ok(!r.marketGear().some(g=>g.slot.startsWith('Offhand')));
 p.gear.find(g=>g.slot==='Weapon').mods=['所有召唤生物技能等级 +6'];
 assert.equal(r.vocation().plus,11);
 assert.equal(r.vocation().kitSet,'1');
 assert.ok(!r.marketGear().some(g=>g.slot.startsWith('Offhand')))
});
test('只有一套武器时自动使用已显示的主副手，空档不虚构副手',()=>{
 const p=sample(),r=rules(p,()=>({strategy:{weaponSet:'auto'}}));
 assert.equal(r.vocation().plus,7);
 assert.ok(r.marketGear().some(g=>g.slot==='Offhand'));
 p.gear.find(g=>g.slot==='Weapon').slot='Weapon2';
 p.gear.find(g=>g.slot==='Offhand').slot='Offhand2';
 assert.equal(r.vocation().plus,7);
 assert.equal(r.vocation().weaponSet,'2');
 assert.ok(!r.marketGear().some(g=>g.slot.startsWith('Offhand')));
 p.gear=[];
 assert.equal(r.vocation().plus,0);
 assert.deepEqual(r.marketGear(),[])
});

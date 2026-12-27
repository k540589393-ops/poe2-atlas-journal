'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const graph=require('../passive-core.js');
const {passiveFacts}=require('../squire-passives.cjs');
const {config,review}=require('../squire-growth.cjs');
const {bannerDifference}=require('../pob28.cjs');
const data=require('../jewel-radii.json');
const slot=32;
const jewel=()=>({slot,base:'失落的蓝玉',name:'测试',mods:[
 '范围内的核心天赋同时提供 召唤生物的攻击和施法速度提高 2%',
 '范围内的核心天赋同时提供 召唤生物的暴击率提高 8%',
 '范围内的核心天赋同时提供 在场范围提高 5%',
 '将范围升级为大型','范围内的小型天赋效果降低 25%']});
const profile=(allocated=[20785,4661,6623,43370])=>({role:'Knight',talents:{allocated},jewels:[jewel()],gear:[]});
const path=n=>graph.route([],n,'Knight').path.map(x=>x.id);
function evaluate(p){
 const tree=passiveFacts(p,'1');
 return review(p,{tree,set:'1',growth:config({available:6}),combat:{},environment:{}},{mods:tree.mods})
}
test('大型蓝玉合并三圈，含武器组与涂油，覆盖的核心只收一次，小天赋缩放',()=>{
 const p=profile();
 assert.equal(Object.keys(data.slots).length,60);
 assert.ok(data.slots[20785][2].includes(43370));
 p.gear=[{slot:'Amulet',mods:['其他\n{enchant}配置 领袖英姿 (enchant)']}];
 p.talents.set1=[43370];
 const copy=structuredClone(p),t=passiveFacts(p,'1');
 assert.deepEqual(t.radius.gains,{minionSpeed:4,minionCrit:16,presence:10});
 assert.equal(t.mods.minionSpeed,4);
 assert.equal(t.mods.minionCrit,16);
 assert.equal(t.presence,10);
 assert.equal(t.banner.treeIncreased,9);
 assert.equal(t.anoints.length,1);
 assert.deepEqual(p,copy);
 assert.equal(passiveFacts(p,'2').radius.notables.length,1);
 p.talents.allocated=[20785];
 assert.equal(passiveFacts(p,'2').radius.notables.length,1);
 p.talents.set2=[20785];
 assert.equal(passiveFacts(p,'1').radius,null)
});
test('小点逐条截断，不把原始数值或全部树上的词缀统一缩放',()=>{
 const p=profile([25970,8737,18519]);p.jewels[0].slot=59;
 const t=passiveFacts(p,'1');
 assert.equal(t.mods.minionDamage,7+12);
 assert.equal(t.contributions.find(x=>x.id===8737&&x.key==='minionDamage').value,7);
 assert.equal(t.contributions.find(x=>x.id===18519&&x.key==='minionDamage').value,12)
});
test('已核实范围允许外部路线，未核实范围不放行',()=>{
 const p=profile([...new Set([...path(20785),...path(30910)])]);
 const r=evaluate(p);
 assert.ok(r.routes.some(x=>x.nodes.some(n=>n.id===18519)));
 for(const edit of [
  x=>x.jewels.push(jewel()),
  x=>x.jewels.push({slot:7,mods:['范围内的天赋被替换']}),
  x=>x.jewels[0].radius=840,
  x=>x.jewels[0].mods.pop(),
  x=>x.jewels[0].mods[0]='额外改写节点',
  x=>x.jewels[0].slot=55,
  x=>x.jewels[0].slot=24,
  x=>x.talents.stale=true,
  x=>x.talents.version='0.3',
  x=>x.role='Witch'
 ]){
  const other=structuredClone(p);edit(other);
  assert.equal(passiveFacts(other,'1').radius,null);
  assert.equal(evaluate(other).selectedPath,null)
 }
});
test('战旗开关与分享差异仅作解释，未核实、已一致或增量不符都不猜取整',()=>{
 const p=profile([4661,9863]);p.jewels=[];
 p.skills=[{name:'不灭传承',level:'18',grantedBy:'BodyArmour',supports:['战旗','抗争战旗','恐怖战旗']}];
 p.gear=[{slot:'BodyArmour',name:'溃灭之阵',mods:[]}];
 p.res=[72,73,77,0];
 const pair={off:{total:[30,31,40]},on:{effective:[69,70,77],caps:[77,77,77]},totalGain:[39,39,39]};
 const r={before:{map:{weaponSet:1}},audit28:{verifiedGrants:true,banner:{before:pair}}};
 const x=bannerDifference(r,p);
 assert.deepEqual(x.shareGapsAtSameCaps,[5,4,0]);
 assert.deepEqual(x.simulatedGaps,[8,7,0]);
 assert.equal(x.hypothesis.nearest,42);
 assert.equal(x.verifiedInGame,false);
 assert.equal(bannerDifference(r,{...p,res:[70,71,77]}).hypothesis,undefined);
 assert.equal(bannerDifference(r,{...p,res:[69,70,77]}),undefined);
 pair.totalGain[1]=40;
 assert.equal(bannerDifference(r,p).hypothesis,undefined);
 r.audit28.verifiedGrants=false;
 assert.equal(bannerDifference(r,p),undefined)
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {adjustLink}=require('../squire-link.cjs');
const {link}=require('../squire-combat.cjs');
const name='圣焰羁绊',secret='PRIVATE-SYNTHETIC-MARKER';
const ring=(...mods)=>({slot:'Ring',mods,name:secret});
function fixture(linkPct=50){
 const p={life:2001,str:101,profile:secret,skills:[{name,level:18,quality:16,grantedBy:'Amulet'}],
  gear:[{slot:'Amulet',grants:[name],mods:[],name:secret},ring('+50 生命上限')]};
 const c={combat:{holyflame:link(p,{linkPct})}};
 function run({next=c,items=[ring('+50 生命上限','冰霜抗性 +20%')],str=101,lifeDelta=0,life}={}){
  const data=[p,c,next,items,{str},lifeDelta,life],copy=structuredClone(data);
  const result=adjustLink(...data);
  assert.deepEqual(data,copy);
  assert.ok(!JSON.stringify(result).includes(secret));
  return result;
 }
 return {p,c,run};
}
function unknown(result,match){
 assert.equal(result.mode,'unknown');
 assert.equal(result.before,null);
 assert.equal(result.after,null);
 assert.match(result.note,match);
}
test('未启用羁绊时，实测生命不能凭空产生点伤',()=>{
 const {c,run}=fixture();
 c.combat.holyflame=null;
 assert.deepEqual(run({life:3000}),{mode:'absent',before:null,after:null,note:null});
});
test('只换侍从节杖或本体抗性，覆盖率和火伤保持原值，不修改基线',()=>{
 const {c,run}=fixture();
 for(const r of [run(),run({items:[]})]){
  assert.equal(r.mode,'same');
  assert.equal(r.note,null);
  assert.deepEqual(r.after,c.combat.holyflame);
  assert.deepEqual(r.before,r.after);
  r.after.added[0]=0;
  assert.deepEqual(r.before,c.combat.holyflame);
 }
});
test('按全套净变化处理固定生命和力量，单件词缀差异不覆盖已抵消的差值',()=>{
 const {run}=fixture();
 const items=[ring('+30 生命上限'),{slot:'Boots',mods:['+20 生命上限']}];
 assert.equal(run({items}).mode,'same');
 unknown(run({str:100}),/力量/);
 unknown(run({str:103}),/力量/);
 unknown(run({str:111,items:[]}),/力量/);
 unknown(run({lifeDelta:-12}),/固定生命/);
 unknown(run({lifeDelta:26}),/固定生命/);
});
test('倍率和转化的增加与移除都要实测，同一词缀改空格与排序不影响结果',()=>{
 const {p,run}=fixture();
 for(const line of ['生命上限提高 10%','将最大生命的 10% 转化为魔力','力量提高 12%','所有属性提高 8%']){
  const items=[ring('+50 生命上限',line)];
  unknown(run({items}),/倍率|转化/);
  p.gear[1].mods.unshift(line.replaceAll(' ',''));
  assert.equal(run({items}).mode,'same');
  unknown(run(),/倍率|转化/);
  p.gear[1].mods.shift();
 }
 const items=[ring('+50 生命上限','每秒再生 20 生命','召唤生物生命上限提高 20%')];
 assert.equal(run({items}).mode,'same');
});
test('实测本体生命复用原技能规则和覆盖，不叠加猜测的力量或生命差值',()=>{
 for(const pct of [0,50,100,null]){
  const {p,c,run}=fixture(pct);
  const r=run({life:3007,lifeDelta:-25,str:234,items:[ring('最大生命提高 12%')]});
  assert.equal(r.mode,'observed');
  assert.deepEqual(r.before,c.combat.holyflame);
  assert.deepEqual(r.after,link({...p,life:3007},{linkPct:pct}));
  assert.equal(r.after.extra,60.14);
 }
 for(const life of [0,-1,3.4,Infinity,'2500'])unknown(fixture().run({life}),/正整数/);
});
test('授予来源缺失、明确失去和仍然授予分开处理，实测生命不能替代来源',()=>{
 const {p,c,run}=fixture();
 const changed={slot:'Amulet',name:secret,mods:[secret]};
 unknown(run({items:[changed],life:3400}),/授予/);
 const r=run({items:[{...changed,grants:[]}],life:3400});
 assert.equal(r.mode,'lost');
 assert.equal(r.after,null);
 assert.deepEqual(r.before,c.combat.holyflame);
 assert.match(r.note,/不再授予/);
 const items=[{...changed,grants:[name]}];
 unknown(run({items}),/等级/);
 const next={combat:{holyflame:link({...p,skills:[{...p.skills[0],level:20}]},{linkPct:50})}};
 const known=run({items,next,life:2650});
 assert.equal(known.mode,'observed');
 assert.equal(known.before.level,18);
 assert.equal(known.after.level,20);
 assert.equal(known.after.life,2650);
});

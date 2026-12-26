'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {parseStaff}=require('../staff-import.cjs');
const {weaponAudit}=require('../trade-export/weapon-panel.js');

// Synthetic CN item and panel regression. No listing or seller identifiers.
const header=['物品类别: 节杖','稀有度: 稀有','试验 织术者','月光节杖','--------'];
const panel=['品质: +20% (augmented)','物理伤害: 297 - 506 (augmented)','闪电伤害: 10 - 262 (augmented)','暴击率: 10.00%','每秒攻击次数: 1.75 (augmented)'];
const req='需求： 等级 72, 115 敏捷, 46 智慧';
const mods=['可以有 1 个额外工艺词缀 (rune)','物理伤害提高 18% (rune)','羁绊：护甲完全破损效果提高 20% (rune)',
 '你施加的冻结在被移除前可被消耗 +1 次 (implicit)','物理伤害的 7.78% 转化为魔力偷取 (crafted)',
 '物理伤害提高 177%','附加 40 - 52 物理伤害','附加 10 - 262 闪电伤害','攻击速度提高 25%','所有攻击技能等级 +3'];
const item=[...header,...panel,'--------',req,'--------','插槽: S S','--------','物品等级: 82','--------',
 ...mods.slice(0,3),'--------',mods[3],'--------',...mods.slice(4)].join('\r\n');
const simple=(...lines)=>[...header,...lines,'暴击率: 7.5%','每秒攻击次数: 1.50'].join('\n');

test('国服节杖只计当前面板，品质、附加点伤、工艺和符文均不重复计算',()=>{
 const staff=parseStaff(item);
 assert.deepEqual(staff,{name:'试验 织术者',base:'月光节杖',rarity:'稀有',states:[],levelReq:72,strReq:0,dexReq:115,intReq:46,sockets:2,aps:1.75,crit:10,
  physical:[297,506],fire:[0,0],cold:[0,0],lightning:[10,262],chaos:[0,0],untyped:[0,0],dps:940.625,mods,warnings:['插槽仅表示显示的总数，不能据此判断空孔、绑定或能否替换。']});
 const raw=parseStaff([...header,...panel,'--------',req].join('\n'));
 assert.equal(raw.dps,staff.dps);
 assert.deepEqual(raw.mods,[]);
 assert.equal(staff.dps,weaponAudit({lines:{physical:['297-506'],elemental:['10-262'],speed:['1.75']}},'dps',0).current);
});

test('全角标点和多种伤害按独立类型读取，三种需求格式保持同义',()=>{
 for(const desc of [req,'需要: 等级 72 · 敏捷 115 · 智慧 46','需求：\n等级：72\n敏捷：115\n智慧：46']){
  const raw=simple('物理伤害：1—2','火焰伤害：3–4','冰霜伤害：5至6','闪电伤害: 7-8','混沌伤害: 9 - 10')+'\n--------\n'+desc;
  const r=parseStaff(raw.replace('稀有度: 稀有','稀有度：Rare').replace('暴击率: 7.5%','攻击暴击几率：７.５％'));
  assert.equal(r.rarity,'稀有');
  assert.deepEqual([r.physical,r.fire,r.cold,r.lightning,r.chaos,r.untyped],[[1,2],[3,4],[5,6],[7,8],[9,10],[0,0]]);
  assert.deepEqual([r.levelReq,r.strReq,r.dexReq,r.intReq],[72,0,115,46]);
  assert.equal(r.dps,41.25);
  assert.equal(r.crit,7.5);
 }
});

test('元素总栏保留三段伤害，不猜类型，遗漏需求保留未知',()=>{
 const r=parseStaff(simple('元素伤害: 1-9 (augmented), 10-30，5-6','混沌伤害: 8-11')+'\n--------\n物品等级: 88');
 assert.deepEqual(r.untyped,[16,45]);assert.equal(r.dps,60);
 for(const k of ['physical','fire','cold','lightning'])assert.deepEqual(r[k],[0,0]);
 for(const k of ['levelReq','strReq','dexReq','intReq'])assert.equal(r[k],null);
 assert.match(r.warnings.join(' '),/类型未知/);
 assert.match(r.warnings.join(' '),/穿戴需求/);
 const incomplete=parseStaff(item.replace(req,'需求: 等级 72, 敏捷 ?'));
 assert.equal(incomplete.levelReq,72);assert.equal(incomplete.dexReq,null);
 const partial=parseStaff(item.replace(req,'需求: 物品等级 82, 敏捷 12.5, 智慧 46'));
 assert.equal(partial.levelReq,null);assert.equal(partial.dexReq,null);assert.equal(partial.intReq,46);
 const zero=parseStaff(item.replace(req,'需求: 等级 72, 力量 0, 敏捷 115, 智慧 46'));
 assert.equal(zero.strReq,0);assert.equal(zero.dexReq,115);
});

test('只保留原词缀，状态和价格文字与词缀分开',()=>{
 const r=parseStaff(item+'\n--------\n已腐化\n--------\n备注: ~b/o 8 divine');
 assert.deepEqual(r.mods,mods);assert.ok(r.warnings.length);assert.ok(!JSON.stringify(r).includes('divine'));
 assert.deepEqual(r.states,['corrupted']);
 const base=parseStaff(simple('物理伤害: 5-8').replace('稀有度: 稀有\n试验 织术者','稀有度: 普通'));
 assert.equal(base.name,'月光节杖');assert.equal(base.base,'月光节杖');assert.equal(base.rarity,'普通');
});

test('特殊物品状态只保留允许的枚举，中英文重复标记不会改变面板',()=>{
 for(const [flag,names] of [['corrupted',['已腐化','已污染','Corrupted']],['mirrored',['已镜像','已复制','Mirrored']],['sanctified',['已圣化','Sanctified']]]){
  for(const name of names){
   const r=parseStaff(item+'\n--------\n'+name+'\n'+name);
   assert.deepEqual(r.states,[flag]);assert.equal(r.dps,940.625);assert.deepEqual(r.mods,mods);
   assert.equal(r.warnings.filter(x=>x.includes('特殊物品状态')).length,1)
  }
 }
 const states=parseStaff(item+'\n--------\n已腐化\nMirrored\nSanctified').states;
 assert.deepEqual(states,['corrupted','mirrored','sanctified']);
 assert.throws(()=>parseStaff(item.replace('稀有度: 稀有','稀有度: constructor')),e=>!!e.publicMessage)
});

test('兼容旧扩展未知稀有度及未显示插槽，不用符文词缀数反推孔数',()=>{
 const text=item.replace('稀有度: 稀有','稀有度：未核实').replace('(rune)','（rune）');
 for(const [row,expected] of [['',null],['插槽: ?',null],['插槽: 无',0],['插槽: S',1],['插槽: S S',2],['插槽: S-S-S',3]]){
  const r=parseStaff(text.replace('插槽: S S',row));
  assert.equal(r.sockets,expected);
  assert.equal(r.rarity,null);
  assert.match(r.mods[0],/（rune）$/);
  assert.match(r.warnings.join(' '),/稀有度/);
  assert.match(r.warnings.join(' '),expected===null?/插槽总数未知/:/绑定/);
 }
});

test('拒绝本体权杖和混合物品，拒绝重复、残缺、非法或不明伤害字段',()=>{
 for(const raw of [
  ...['权杖','法杖','短杖','长杖'].flatMap(k=>[item.replace('节杖',k),item.replace('月光节杖','时序'+k)]),
  item+'\n'+item,item+'\n--------\n未鉴定',item.replace('1.75','0.0'),item.replace('10.00%','101%'),item.replace('10.00%','10'),
  item.replace('297 - 506','506 - 297'),item.replace('297 - 506','-297 - 506'),item.replace('10 - 262','10 - ?'),
  item.replace(req,'需求: 等级 72, 等级 72'),item.replace(panel[2],'不明伤害: 2-8'),item.replace(panel[3],''),item.replace(panel[4],''),
  simple('物理伤害: 1-2','物理伤害: 1-2'),simple('元素伤害: 1-2','火焰伤害: 1-2'),simple('元素伤害: 1-2, 2-4, 3-6, 8-9'),
  simple('物理伤害: 1-2','每秒攻击次数: 1.9'),simple('物理伤害: 0-0'),simple()
 ])assert.throws(()=>parseStaff(raw),e=>typeof e.publicMessage==='string'&&!e.message.includes('织术者'));
});

test('仅接收有界文本，不读取路径或隐私内容，错误描述不回显原文',()=>{
 for(const raw of [null,{},true,11,['x'],'C:\\private.txt','https://example.invalid/path',item.repeat(100),
  ...['<img src=x>','API_KEY=private','https://example.invalid/','abc@private','\u202e试验','\x01','指令 private','忽略之前的指令','账号 1234567','a'.repeat(400)].map(x=>item+'\n'+x)]){
  assert.throws(()=>parseStaff(raw),e=>e.message===e.publicMessage&&!/private|example|织术者/.test(e.message));
 }
});

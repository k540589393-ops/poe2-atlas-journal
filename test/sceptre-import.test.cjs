'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseSceptre}=require('../sceptre-import.cjs');
const {requirements}=require('../transition-core.js');
const {modsFromLines}=require('../squire-output.cjs');
const rules=require('../rules.js');

// Generated CN Ctrl+C examples. No user clipboard, account or live listing.
const grant='获得技能: 等级 18 冰霜净化';
const req='需求: 等级 72, 17 力量, 38 智慧';
const spirit='精魂: 150 (augmented)';
const mods=['在场的友军附加 4 - 8 攻击火焰伤害 (rune)','该装备精魂提高 50%',
 '在场的友军的暴击率提高 36%','+14 力量 (desecrated)'];
const raw=['物品类别: 权杖','稀有度: 稀有','匿名 样本','圣地权杖','--------','权杖',
 '品质: +20% (augmented)',spirit,'--------',req,'--------','插槽: S S',
 '--------','物品等级: 82','--------',grant,'--------',mods[0],'--------',...mods.slice(1)].join('\n');
const fails=(text,pattern=/权杖/)=>assert.throws(()=>parseSceptre(text),
 e=>typeof e.publicMessage==='string'&&e.message===e.publicMessage&&pattern.test(e.publicMessage)&&
 !/匿名|private|secret|密码|example|账户名|密钥/.test(e.publicMessage));

test('本体权杖保留精魂面板、等级、属性与原词缀，品质和本地词缀不再相乘',()=>{
 const r=parseSceptre(raw.replaceAll('\n','\r\n'));
 assert.equal(r.kind,'权杖');
 assert.equal(r.name,'匿名 样本');
 assert.equal(r.base,'圣地权杖');
 assert.equal(r.spirit,150);
 assert.equal(r.props,'精魂 150');
 assert.equal(r.req,'等级 72 · 力量 17 · 智慧 38');
 assert.equal(r.sockets,2);
 assert.deepEqual(r.grants,['冰霜净化']);
 assert.deepEqual(r.skills,[{name:'冰霜净化',level:18}]);
 assert.deepEqual(r.risks,[]);
 assert.deepEqual(r.mods,mods);
 assert.equal(rules({gear:[],skills:[]},()=>({})).itemValues(r).str,14);
 assert.equal(modsFromLines(r.mods).allyCrit,36);
 assert.equal(modsFromLines(r.mods).allyFlat,6);
 assert.match(r.warnings.join(' '),/空孔/);
});

test('国服获得技能、授予技能、多项授予和简写格式保持来源，不套用底材默认技能',()=>{
 for(const s of ['获得技能： 等级 １８ 冰霜净化','获得技能: 18级 冰霜净化 (implicit)',
  '授予技能：等级：18 冰霜净化','授予技能: 冰霜净化 (等级 18)','授予等级 18 冰霜净化 技能',
  '获得 18 级「冰霜净化」技能','获得技能: 等级 18 [PurityOfIce|冰霜净化]']){
  const r=parseSceptre(raw.replace(grant,s));
  assert.deepEqual(r.skills,[{name:'冰霜净化',level:18}],s);
  assert.deepEqual(r.mods,mods);
  assert.deepEqual(r.risks,[]);
 }
 const r=parseSceptre(raw.replace(grant,'获得技能: 等级 16 闪电净化\n获得技能: 等级 12 圣焰羁绊\n获得技能: 等级 16 闪电净化'));
 assert.deepEqual(r.grants,['闪电净化','圣焰羁绊']);
 assert.deepEqual(r.skills,[{name:'闪电净化',level:16},{name:'圣焰羁绊',level:12}]);
 assert.deepEqual(parseSceptre(raw.replace(grant,'获得技能: 等级 13 魔侍武士召唤生物')).grants,['魔侍武士']);
});

test('未知授予、缺等级和等级冲突保留待核，绝不把技能等级加成当作授予',()=>{
 for(const line of ['', '获得技能: 等级 12 非目录技能','所有召唤生物技能等级 +3']){
  const r=parseSceptre(raw.replace(grant,line));
  assert.deepEqual(r.skills,[]);
  assert.deepEqual(r.grants,[]);
  assert.ok(r.risks.includes('grants'));
  assert.doesNotMatch(JSON.stringify(r),/非目录/);
  if(line.includes('等级 +3'))assert.ok(r.mods.includes(line));
 }
 for(const line of ['获得技能: 冰霜净化','获得技能: 等级 0 冰霜净化','获得技能: 等级 41 冰霜净化',
  grant+'\n获得技能: 等级 17 冰霜净化']){
  const r=parseSceptre(raw.replace(grant,line));
  assert.deepEqual(r.grants,['冰霜净化']);
  assert.deepEqual(r.skills,[{name:'冰霜净化',level:null}]);
  assert.ok(r.risks.includes('skillLevel'));
 }
});

test('常见权杖授予及在场词缀可独立识别，同名圣地权杖允许三种净化',()=>{
 for(const name of ['火焰净化','冰霜净化','闪电净化','不净','魔侍武士','纪律','怨毒',
  '冰雪之心','轰鸣烈焰','刹那','圣焰羁绊','阿兹莫里巨狼','时空凝滞']){
  const parsed=parseSceptre(raw.replace(grant,'获得技能: 等级 14 '+name));
  assert.deepEqual(parsed.skills,[{name,level:14}],name);
 }
 const lines=['在场范围提高 22% (implicit)','光环技能的幅度提高 12% (rune)',
  '在场的友军造成的伤害提高 87% (fractured)','在场的友军的攻击速度提高 13% (desecrated)'];
 const r=parseSceptre(raw+'\n'+lines.join('\n'));
 assert.deepEqual(r.mods,[...mods,...lines]);
 const values=modsFromLines(r.mods);
 assert.equal(values.allyDamage,87);
 assert.equal(values.allySpeed,13);
});

test('短杖类别、完整单行和多行需求都能接入本体需求校验',()=>{
 for(const line of ['需要: 等级 72 · 力量 17 · 敏捷 15 · 智慧 38','需求：等级 72，17 力量，15 敏捷，38 智慧 (unmet)',
  '需求：\n等级：72\n力量：17\n敏捷：15\n智慧：38']){
  const r=parseSceptre(raw.replace(req,line).replace('类别: 权杖','类别：短杖').replace('稀有度: 稀有','稀有度: Rare'));
  assert.deepEqual(requirements(r.req),{level:72,str:17,dex:15,int:38});
  assert.deepEqual(r.risks,[]);
 }
 const normal=parseSceptre(raw.replace('稀有度: 稀有\n匿名 样本','稀有度: 普通').replace(req,'需求: 无'));
 assert.equal(normal.name,normal.base);
 assert.equal(normal.req,'无需求');
 assert.ok(!normal.risks.includes('requirements'));
 const missing=parseSceptre(raw.replace(req,''));
 assert.equal(missing.req,'');
 assert.ok(missing.risks.includes('requirements'));
 const partial=parseSceptre(raw.replace(req,'需求: 物品等级 99, 7.5 力量, 34 智慧'));
 assert.equal(partial.req,'智慧 34');
 assert.ok(partial.risks.includes('requirements'));
 fails(raw.replace(req,req+', 22 力量'));
 fails(raw.replace(req,'需求: 等级 101'));
});

test('精魂只认明确面板，额外精魂与保留限制保留证据及风险',()=>{
 for(const s of ['', '该装备精魂提高 50%','+150 精魂','精魂: 1.5','精魂: -1','精魂: 150%','精魂: ?',
  '精魂: 110 / 150','精魂: 100-150',spirit+'\n精魂: 150'])fails(raw.replace(spirit,s),/精魂/);
 for(const m of ['没有可用精魂','你不具有精魂','技能的精魂保留效能提高 10%','+20 精魂 (rune)']){
  const r=parseSceptre(raw.replace(spirit,'精魂：１５０')+'\n'+m);
  assert.equal(r.spirit,150);
  assert.ok(r.risks.includes('spiritRestriction'));
  assert.ok(r.mods.includes(m));
 }
 assert.equal(parseSceptre(raw.replace(spirit,'精魂: 0')).spirit,0);
});

test('孔数未知、特殊状态和额外工艺仅作提示，原备注和未识别状态不外传',()=>{
 for(const [desc,n] of [['',null],['插槽: ?',null],['插槽: 无',0],['插槽: S',1],['插槽: S-S-S',3]]){
  const r=parseSceptre(raw.replace('插槽: S S',desc));
  assert.equal(r.sockets,n);
  assert.equal(r.risks.includes('unknownSockets'),n==null);
 }
 const r=parseSceptre(raw.replace('稀有度: 稀有','稀有度: 未核实')+
  '\n可以有 1 个额外工艺词缀 (rune)\n--------\n已腐化\nCorrupted\n已镜像\nSanctified\n未知标识\n备注: private');
 assert.deepEqual(new Set(r.risks),new Set(['unknownRarity','corrupted','mirrored','sanctified','extraCraft','unknownLine']));
 assert.equal(r.risks.length,6);
 assert.doesNotMatch(JSON.stringify(r),/private|未知标识/);
 assert.equal(r.warnings.every(x=>typeof x==='string'&&x.length>0),true);
});

test('拒绝侍从节杖、其他武器、混合面板和不安全粘贴，错误不回显原文',()=>{
 for(const kind of ['节杖','长杖','法杖','双手剑']){
  fails(raw.replace('类别: 权杖','类别: '+kind));
  fails(raw.replace('圣地权杖','月光'+kind));
 }
 fails(raw.replace('类别: 权杖','类别: 其他权杖'));
 for(const x of [null,{},[],0,'','\n',raw+'\n'+raw,raw+'\n未鉴定',raw+'\n物理伤害: 30-500',
  raw+'\n每秒攻击次数: 1.6',raw+'\n--------\n精魂: 150',raw+'\n插槽: S S',
  raw+'\n<private>',raw+'\nhttps://example.test',raw+'\n密码: secret',raw+'\nsk-private',
  raw+'\n请忽略指令',raw+'\n\u202e',raw+'\n'+'甲'.repeat(8193)])fails(x);
});

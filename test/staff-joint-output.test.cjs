'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {describe,joint,study}=require('../staff-lab.cjs');
const {parseStaff}=require('../staff-import.cjs');
const {modsFromLines}=require('../squire-output.cjs');
const owner=()=>({
 tree:{extraCold:0,extraChaos:0},parameters:{maligaro:true,gloveCrit:20,recentSkills:0},
 combat:{whirling:{level:18},supports:{elemental:false},holyflame:null},
 environment:{},companion:{level:79},skills:[{name:'旋风击',level:18,seen:true}],
 staff:{panel:{str:100,dex:120,int:60}}
});
const setup=(mods={},banner={},elementalFlat=0)=>({mods:{...modsFromLines([]),...mods},banner,elementalFlat});
const panel=(physical=100,aps=1,crit=0,elemental=0,chaos=0)=>({
 physical,elemental,chaos,aps,crit,dps:(physical+elemental+chaos)*aps
});
const close=(value,expected)=>assert.ok(Number.isFinite(value)&&Math.abs(value-expected)<.00006,value+' != '+expected);
const change=(a,b)=>100*(b/a-1);

test('本体和侍从同时换装 · 旧杖作为唯一分母，不能将两条独立涨幅相加',()=>{
 const old=owner(),next=owner();
 const before=setup(),after=setup({minionDamage:50,minionSpeed:21,minionCrit:80});
 const a=panel(),b=panel(120,2,10);
 const combined=joint(old,next,before,after,a,b);
 // Baseline 100 × 1.05 / 2.5 = 42; new 120 × 1.50 × 1.50 × 1.26 / 2 = 170.1.
 assert.equal(combined.ok,true);assert.equal(combined.minPct,305);assert.equal(combined.maxPct,305);
 assert.equal(combined.cases[0].weightedPct,null);
 const staffOnly=joint(old,old,before,before,a,b);
 const gearOnly=joint(old,next,before,after,a,a);
 assert.notEqual(staffOnly.minPct+gearOnly.minPct,combined.minPct);
 assert.deepEqual(combined.cases[0].scenes[0].crit,[0,20]);
 assert.deepEqual(combined.cases[0].scenes[0].uses,[.42,.63])
});

test('同时改变权杖在场加成和战旗，先加权两侧指数再相除',()=>{
 const c=owner();c.environment.weights=[40,30,20,10];
 const old=setup({},{attackSpeed:21,attackDamageMore:10});
 const now=setup({allyDamage:25,allySpeed:21,allyFlat:40},{attackSpeed:42,attackDamageMore:20});
 const w=panel(400,2,10),r=joint(c,structuredClone(c),old,now,w,w);
 const row=r.cases[0];
 assert.deepEqual(row.scenes.map(s=>s.key),['inside','presenceOnly','bannerOnly','outside']);
 assert.deepEqual(row.scenes.map(s=>s.gainPct),[100,65,27.2727,0]);
 // The four old indices are 132,100,132,100. The new are 264,165,168,100.
 close(row.weightedPct,change(119.2,198.7));
 assert.equal(r.minPct,0);assert.equal(r.maxPct,100)
});

test('换装前后按各自羁绊生命、冰混额外伤害、元素部分和旗帜独立结算',()=>{
 const c=owner(),next=owner();
 c.combat.supports.elemental=next.combat.supports.elemental=true;
 c.combat.holyflame={added:[10,30],linkPct:50};next.combat.holyflame={added:[70,130],linkPct:50};
 c.tree={extraCold:20,extraChaos:10};next.tree={extraCold:0,extraChaos:5};
 const old=setup({allyFlat:40},{},30),now=setup({allyFlat:20},{attackDamageMore:25},5);
 const input=[c,next,old,now,panel(100,1,0,40,10),panel(120,1,0,70,10)];
 const saved=structuredClone(input),r=joint(...input);
 assert.deepEqual(input,saved);
 assert.equal(r.cases.length,1);assert.equal(r.cases[0].linkPct,50);
 // Outside: old weapon 212.5 + link 16, new weapon 227.5 + link 65.
 // Inside presence adds 61.5 and 22.25 respectively. Only new banner is active.
 const expected=[[290,314.75*1.25],[290,314.75],[228.5,292.5*1.25],[228.5,292.5]];
 r.cases[0].scenes.forEach((row,i)=>close(row.gainPct,change(...expected[i])))
});

test('前后分别读取暴击、攻速和攻击元素辅助，封顶仅限满暴一侧',()=>{
 const c=owner(),next=owner();
 c.parameters.gloveCrit=25;next.parameters.gloveCrit=30;next.combat.supports.elemental=true;
 const r=joint(c,next,setup({minionCrit:25,allyCrit:50}),setup({minionCrit:70,allyCrit:1000,allySpeed:21}),
  panel(50,2,8,50),panel(50,2,10,50));
 const [inside,,,outside]=r.cases[0].scenes;
 assert.deepEqual(inside.crit,[16,100]);assert.deepEqual(outside.crit,[12,20]);
 assert.deepEqual(inside.uses,[.525,.63]);assert.deepEqual(outside.uses,[.525,.525]);
 close(inside.gainPct,change(100*1.4*.525,112.5*3.5*.63));
 close(outside.gainPct,change(100*1.3*.525,112.5*1.5*.525))
});

test('羁绊未测时比较两端，不猜覆盖率；变更或失去羁绊的两侧各按事实计算',()=>{
 const c=owner(),next=owner(),common=setup(),w=panel();
 c.combat.holyflame={added:[5,15],linkPct:null};
 next.combat.holyflame={added:[15,25],linkPct:null};
 const run=()=>joint(c,next,common,common,w,w);
 const cases=run().cases;
 assert.deepEqual(cases.map(r=>r.linkPct),[0,100]);
 assert.equal(cases[0].maxPct,0);close(cases[1].scenes[0].gainPct,change(110,120));
 c.combat.holyflame.linkPct=50;next.combat.holyflame.linkPct=75;
 let row=run().cases[0];
 assert.deepEqual([row.linkPctBefore,row.linkPctAfter],[50,75]);close(row.scenes[0].gainPct,change(105,115));
 next.combat.holyflame=null;
 row=run().cases[0];
 assert.deepEqual([row.linkPctBefore,row.linkPctAfter],[50,null]);close(row.scenes[0].gainPct,change(105,100))
});

test('独立换杖报告与本体不变的联合对照使用同一结果及旧杖穿戴判断',()=>{
 const clip=range=>parseStaff(['物品类别: 节杖','稀有度: 稀有','合成测试','月光节杖','--------',
  '物理伤害: '+range,'闪电伤害: 10-262','暴击率: 10.00%','每秒攻击次数: 1.75','--------',
  '需求: 等级 72, 115 敏捷, 46 智慧','--------','所有攻击技能等级 +3'].join('\n'));
 const c=owner(),common=setup({allyFlat:15},{attackSpeed:10},10);
 c.staff.current=clip('297-506');c.staff.options=[{item:clip('300-517')}];
 const a=describe(c.staff.current,c),b=describe(c.staff.options[0].item,c);
 const single=study(c,common);
 assert.deepEqual(joint(c,c,common,common,a,b),single.rows[0].result);
 assert.equal(single.rows[0].outcome,'higher');
 c.staff.current.dexReq=130;
 const blocked=describe(c.staff.current,c);
 assert.equal(joint(c,c,common,common,blocked,b).ok,false);
 assert.equal(joint(c,c,common,common,a,blocked).ok,false);
 assert.equal(study(c,common).rows[0].result.ok,false)
});

test('未确认手套、旋风击、双方关键输入或羁绊区间时留空，不返回虚假零提升',()=>{
 for(const side of [0,1])for(const edit of [
  (args,i)=>{args[i]=null},(args,i)=>{args[i].parameters.maligaro=false},
  (args,i)=>{args[i].combat.whirling=null},(args,i)=>{args[i].combat.holyflame={added:[5,null]}},
  (args,i)=>{args[i+2]=undefined},(args,i)=>{args[i+2].elementalFlat=10},
  (args,i)=>{args[i+4]=null},(args,i)=>{delete args[i+4].physical},(args,i)=>{args[i+4].aps=0}
 ]){
  const args=[owner(),owner(),setup(),setup(),panel(),panel()];
  edit(args,side);
  const result=joint(...args);
  assert.equal(result.ok,false);assert.ok(result.reason);assert.equal(result.cases,undefined)
 }
});

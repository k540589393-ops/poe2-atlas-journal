'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sequence,checkRequirements}=require('../squire-sequence.cjs');
const {parseStaff}=require('../staff-import.cjs');

// Deliberately distinct player, companion subtotal and measured unequipped
// attributes. No real profile or listing is needed to exercise swap order.
function staff(str,level=72){
 return parseStaff(['物品类别: 节杖','稀有度: 稀有','样本','月光节杖','--------',
  '物理伤害: 275-520','暴击率: 10%','每秒攻击次数: 1.7','--------',
  '需求: 等级 '+level+', '+str+' 力量, 115 敏捷, 46 智慧','--------',
  '物品等级: 86','--------','+100 力量','所有攻击技能等级 +3'].join('\n'))
}
const choice=(str,lv)=>({item:staff(str,lv),id:1});
const gear=(slot,values={},req='')=>({slot,name:slot,values,req,mods:[]});
function state(){
 const stats={str:100,dex:120,int:75};
 const allowed=[gear('Belt',{str:20}),gear('Ring',{int:20}),gear('Boots'),gear('Helm')];
 const p={level:80,...stats,gear:allowed};
 const c={rates:{},tree:{sturdyAlly:true,stale:false},companion:{level:79,known:{str:999,dex:999,int:999}},
  staff:{current:staff(105),panel:{str:110,dex:115,int:46}}};
 return {p,c,stats,flat:{str:0,dex:0,int:0},facts:{等级:80},allowed,r:{itemValues:g=>g.values}}
}
const fails=(category,pattern)=>e=>e.category===category&&e.message===e.publicMessage&&pattern.test(e.publicMessage);

test('必须先换杖，旧杖不能在降力量后继续穿，侍从两把杖的自身力量都不算',()=>{
 const ctx=state(),items=[gear('Belt')],next=choice(90);
 const snap=structuredClone({c:ctx.c,p:ctx.p,items,next});
 assert.deepEqual(sequence(ctx,[],items,null,next),[
  {slot:'SquireWeapon',str:100,dex:120,int:75,squireStr:110},
  {slot:'Belt',str:80,dex:120,int:75,squireStr:90}
 ]);
 assert.deepEqual({c:ctx.c,p:ctx.p,items,next},snap);
 assert.throws(()=>sequence(ctx,[],items,null,choice(91)),fails('侍从节杖需求',/候选.*还缺 1 力量/));
 const final={...ctx.stats,str:80},used=new Set(['Belt']);
 assert.throws(()=>checkRequirements([],used,items,ctx.facts,final,ctx,{str:-20}),fails('保留侍从节杖',/还缺 15 力量/));
 assert.doesNotThrow(()=>checkRequirements([],used,items,ctx.facts,final,ctx,{str:-20},next));
});

test('必须先换本体装备加力量，整套只传本体的力量差值',()=>{
 const ctx=state(),items=[gear('Belt',{str:35,dex:50,int:50})];
 assert.deepEqual(sequence(ctx,[],items,null,choice(125)),[
  {slot:'Belt',str:115,dex:170,int:125,squireStr:125},
  {slot:'SquireWeapon',str:115,dex:170,int:125,squireStr:125}
 ]);
 const candidate=choice(125);candidate.item.dexReq=116;
 assert.throws(()=>sequence(ctx,[],items,null,candidate),fails('侍从节杖需求',/可用 115.*还缺 1 敏捷/));
 ctx.c.tree.sturdyAlly=false;
 assert.throws(()=>sequence(ctx,[],items,null,choice(125)),fails('侍从节杖需求',/可用 110.*还缺 15 力量/));
});

test('只换侍从节杖仍检查现用杖和本体当前需求，等级按侍从自身',()=>{
 const ctx=state();
 assert.deepEqual(sequence(ctx,[],[],null,choice(110,79)),[{slot:'SquireWeapon',...ctx.stats,squireStr:110}]);
 assert.throws(()=>sequence(ctx,[],[],null,choice(105,80)),fails('侍从节杖需求',/可用 79.*还缺 1 等级/));
 ctx.c.staff.current=staff(111);
 assert.throws(()=>sequence(ctx,[],[],null,choice(100)),fails('侍从节杖需求',/现用.*还缺 1 力量/));
 ctx.c.staff.current=staff(100);
 const req=[{slot:'Belt',name:'现用腰带',req:{int:76}}];
 assert.throws(()=>sequence(ctx,req,[gear('Belt',{int:10})],null,choice(90)),fails('保留装备需求',/现用腰带.*还缺 1 智慧/));
});

test('侍从小计不代替卸杖面板，缺字段、需求不明与过期天赋不伪造确认',()=>{
 const ctx=state(),next=choice(105),measured=ctx.c.staff.panel;
 delete ctx.c.staff.panel;
 assert.throws(()=>sequence(ctx,[],[],null,next),fails('侍从穿戴待核',/卸下旧节杖/));
 ctx.c.staff.panel={str:110,dex:115};
 assert.throws(()=>sequence(ctx,[],[],null,next),fails('侍从穿戴待核',/智慧/));
 ctx.c.staff.panel=measured;
 next.item.dexReq=null;
 assert.throws(()=>sequence(ctx,[],[],null,next),fails('侍从穿戴待核',/敏捷/));
 ctx.c.tree.stale=true;
 assert.throws(()=>sequence(ctx,[],[gear('Belt',{str:24})],null,choice(105)),fails('侍从穿戴待核',/顽强的战友/));
});

test('卡兰德复制与天赋倍率只计一次，先合并净变化再向下取整，缓存结果一致',()=>{
 const ctx=state();
 ctx.p.gear.push({slot:'Ring2',name:'卡兰德之触'});
 ctx.allowed[1].values={str:10};
 ctx.c.rates.str=7;ctx.flat.str=5;
 const items=[gear('Ring',{str:12})]; // already doubled
 const steps=sequence(ctx,[],items,null,choice(106));
 assert.equal(steps.at(-1).str,96);assert.equal(steps.at(-1).squireStr,106);
 const cache={old:new Map([['Ring',{str:20}]])};
 assert.deepEqual(sequence(ctx,[],items,cache,choice(106)),steps);
});

test('本体自身不能支撑新件，保留技能在中间步骤也不能掉，四个部位最多五步',()=>{
 const ctx=state(),staffChoice=choice(90);
 const self=[gear('Belt',{str:35},'等级 80, 100 力量')];
 assert.throws(()=>sequence(ctx,[],self,null,staffChoice),fails('候选装备需求',/可用 80.*还缺 20 力量/));
 const items=[gear('Belt',{int:20}),gear('Ring',{str:20}),gear('Boots'),gear('Helm')];
 const req=[{name:'技能',slot:null,req:{str:90,int:70}}];
 assert.throws(()=>sequence(ctx,req,items,null,staffChoice),fails('逐件替换',/逐件替换.*保留技能/));
 items[2].values={int:15};
 const steps=sequence(ctx,req,items,null,staffChoice);
 assert.equal(steps.length,5);
 const slots=steps.map(x=>x.slot);
 assert.ok(slots.indexOf('Boots')<slots.indexOf('Ring')&&slots.indexOf('Ring')<slots.indexOf('Belt'));
 assert.ok(steps.every(x=>x.str>=90&&x.int>=70));
});

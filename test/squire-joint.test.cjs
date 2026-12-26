'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {callTool}=require('../mcp.cjs');
const {digest}=require('../squire-joint.cjs');

// Synthetic owner, unequipped companion panel and manual quotes. Go through
// the public MCP schema and the real calculator, without a saved profile.
const gear=(slot,name,mods=[],extra={})=>({slot,name,base:name,mods,...extra});
function group(name,active,supports=[],grantedBy){
 const linked=[...active,...supports].map(n=>({name:n,level:18,quality:20,support:supports.includes(n),
  req:active.includes(n)?'等级 70 · 敏捷 65 · 智慧 65':''}));
 return {name,level:'18',quality:20,count:linked.length,supports:linked.map(g=>g.name),linked,
  ...(grantedBy?{grantedBy}:{})}
}
function clip(str=0,physical='297-506'){
 return ['物品类别: 节杖','稀有度: 稀有','匿名测试节杖','月光节杖','--------',
  '物理伤害: '+physical,'闪电伤害: 10-262','暴击率: 10.00%','每秒攻击次数: 1.75',
  '--------','需求: 等级 72, '+(str?str+' 力量, ':'')+'115 敏捷, 46 智慧','--------',
  '插槽: S S','--------','物品等级: 82','--------','物理伤害提高 177%','攻击速度提高 25%',
  '所有攻击技能等级 +3'].join('\n')
}
const body=(slot,mods,price=2,currency='chaos')=>({slot,mods,req:'无需求',price,currency});
const staff=(str=0,price=3,currency='divine',physical='400-600')=>({text:clip(str,physical),price,currency});
function request(){
 const profile={role:'Knight',league:'瓦尔克拉斯征服者',hero:'private-character',share:'private-snapshot',
  level:80,life:1800,mana:640,es:180,def:[10,10,0],spirit:280,str:100,dex:120,int:100,res:[25,40,35,10],
  talents:{allocated:[4661,9863,52006,8791]},jewels:[],
  gear:[gear('Weapon','测试权杖',['在场的友军附加 2 - 8 攻击火焰伤害'],{kind:'权杖',props:'精魂 120'}),
   gear('BodyArmour','溃灭之阵',['+60 精魂'],{grants:['不灭传承']}),
   gear('Ring','样品戒指',['召唤生物的暴击率提高 20%']),gear('Ring2','卡兰德之触',['映射另一枚戒指']),
   gear('Belt','样品腰带'),gear('Boots','样品靴子')],
  skills:[group('召唤侍从',['旋风击','风雷钟'],['沃拉娜的围城','元素军械 II','狂噬 II']),
   group('不灭传承',['战旗','恐怖战旗','抗争战旗'],[],'BodyArmour')]};
 return {joint:true,profile,items:[body('Belt',['+10 力量'])],
  wallet:{divine:12,chaos:31,exalted:7},strategy:{weaponSet:'1'},targets:{price:9,chaos:30},
  squire:{neutral:[45,45,45],map:[78,82,77],caps:[77,77,77],maligaro:true,gloveCrit:25,
   environment:{recent:1,weights:[60,20,10,10]},
   staff:{current:clip(),panel:{str:110,dex:120,int:70},candidates:[staff()]}}}
}
const old=(a,slot)=>a.profile.gear.find(g=>g.slot===slot);
const compare=a=>callTool('compare_kits',a);
async function run(a){
 const r=await compare(a);
 assert.ok(!r.error,r.error);
 assert.equal(r.summary.total,r.summary.passed+Object.values(r.summary.rejected).reduce((n,x)=>n+x,0));
 assert.equal(r.samples.length,r.summary.shown);
 return r
}
function row(r,ids,staffId){
 const found=r.samples.find(s=>s.staffId===staffId&&s.ids.join()===ids.join());
 assert.ok(found,'未找到本体 ['+ids+'] 节杖 '+staffId+'，已拦截 '+JSON.stringify(r.summary.examples));
 return found
}

test('联合试穿从原装独立计算单换和合换，候选序号不随输出排序改变',async()=>{
 const a=request();
 a.items.push(body('Boots',['+5 敏捷'],1,'exalted'));
 a.squire.staff.candidates.push(staff(0,1,'chaos','100-120'));
 const r=await run(a);
 assert.equal(r.summary.total,11);
 assert.equal(r.summary.passed,11);
 assert.deepEqual(r.baseline.totals,[78,82,77]);
 assert.deepEqual(r.baseline.caps,[77,77,77]);
 assert.equal(r.baseline.confirmed,true);
 assert.equal(row(r,[],1).outcome,'higher');
 assert.equal(row(r,[],2).outcome,'lower');
 assert.equal(row(r,[0],0).outcome,'equal');
 assert.deepEqual(row(r,[1],0).order,['Boots']);
 const all=row(r,[0,1],1);
 assert.deepEqual(all.paid,{chaos:2,exalted:1,divine:3});
 assert.deepEqual(all.after,{str:110,dex:125,int:100,fire:78,ice:82,light:77,chaos:10});
 assert.ok(all.low>0&&all.byTime);
 assert.equal(all.low,row(r,[],1).low);
 assert.deepEqual(row(r,[0,1],2).paid,{chaos:3,exalted:1});
});

test('同币种按千分位累计，跨币种不折价，武器子预算独立生效',async()=>{
 const a=request();
 a.wallet.divine=1;
 a.items=[body('Belt',['+5 力量'],0.333,'divine'),body('Belt',['+8 力量'],0.334,'divine')];
 a.squire.staff.candidates=[staff(0,0.667),staff(0,7,'exalted'),staff(0,3,'chaos')];
 a.squire.staff.budget={divine:1,chaos:2,exalted:7};
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'神圣石预算':1,'混沌石预算':3});
 assert.deepEqual(row(r,[0],1).paid,{divine:1});
 assert.deepEqual(row(r,[1],2).paid,{divine:0.334,exalted:7});
 assert.deepEqual(row(r,[1],0).paid,{divine:0.334});
 assert.deepEqual(r.summary.examples['神圣石预算'].ids,[1]);
 assert.equal(r.summary.examples['神圣石预算'].staffId,1);
});

test('卡兰德复制戒指的属性净差，顽强的战友只继承该差值，先换戒才能持杖',async()=>{
 const a=request();
 old(a,'Ring').mods.push('+5 力量','火焰抗性 +4%');
 a.items=[body('Ring',['+10 力量','火焰抗性 +7%'])];
 a.squire.staff.candidates=[staff(120)];
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'侍从节杖需求':1});
 const pair=row(r,[0],1);
 assert.deepEqual(pair.order,['Ring','SquireWeapon']);
 assert.deepEqual(pair.sequence.map(x=>[x.str,x.squireStr]),[[110,120],[110,120]]);
 assert.equal(pair.after.fire,84);
 assert.equal(row(r,[0],0).outcome,'lower');
 assert.ok(pair.low>row(r,[0],0).low);
 a.profile.talents.allocated.pop();
 const without=await run(a);
 assert.deepEqual(without.summary.rejected,{'侍从节杖需求':2});
 assert.equal(row(without,[0],0).after.str,110);
});

test('换腰带导致现杖失效时先换节杖，缺卸杖独立面板则不能靠本体推断',async()=>{
 const a=request();
 old(a,'Belt').mods=['+20 力量'];
 a.items=[body('Belt',['+12 生命上限'])];
 a.squire.staff.current=clip(105);
 a.squire.staff.candidates=[staff(90)];
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'保留侍从节杖':1});
 const pair=row(r,[0],1);
 assert.deepEqual(pair.order,['SquireWeapon','Belt']);
 assert.deepEqual(pair.sequence.map(x=>[x.str,x.squireStr]),[[100,110],[80,90]]);
 delete a.squire.staff.panel;
 const pending=await run(a);
 assert.equal(pending.summary.rejected['侍从穿戴待核'],2);
 assert.equal(pending.samples.some(x=>x.staffId),false);
});

test('关旗取无旗基线，分享或推算的余量不能拿来降低装备抗性',async()=>{
 const a=request();
 old(a,'Belt').mods=['火焰抗性 +1%'];
 assert.equal(row(await run(a),[0],1).after.fire,77);
 a.squire.mapFromShare=true;
 const shared=await run(a);
 assert.equal(shared.baseline.confirmed,false);
 assert.deepEqual(shared.summary.rejected,{'战旗余量待实测':2});
 delete a.squire.map;
 delete a.squire.mapFromShare;
 const predicted=await run(a);
 assert.deepEqual(predicted.summary.rejected,{'战旗余量待实测':2});
 assert.ok(predicted.baseline.totals.every(n=>n>=77));
 a.squire.map=[105,102,104];
 a.squire.disableFlags=true;
 const off=await run(a);
 assert.deepEqual(off.baseline.totals,[45,45,45]);
 assert.equal(off.baseline.permanent,false);
 assert.deepEqual(off.summary.rejected,{'元素抗性':3});
 assert.equal(off.samples.length,0);
});

test('只有合换才补回混抗时保留合换，异界抗性上限下降单独拦截',async()=>{
 const a=request();
 old(a,'Belt').mods=['混沌抗性 +6%'];
 a.items.push(body('Boots',['混沌抗性 +6%']));
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'混沌抗性':2});
 assert.equal(row(r,[0,1],1).after.chaos,10);
 assert.equal(row(r,[1],0).after.chaos,16);
 old(a,'Belt').mods=['火焰抗性上限 +1%'];
 a.squire.map=[120,120,120];
 const lost=await run(a);
 assert.deepEqual(lost.summary.rejected,{'抗性上限':4});
 assert.equal(lost.summary.passed,3);
 assert.ok(lost.samples.every(x=>!x.ids.includes(0)));
});

test('同一报价不能同时戴两次，输出与 AI 摘要不携带来源、角色或剪贴板原文',async()=>{
 const a=request();
 Object.assign(old(a,'Ring2'),gear('Ring2','普通戒指'));
 a.items=['Ring','Ring2'].map(slot=>({...body(slot,['+10 力量','样本私有词缀']),ref:97821}));
 a.profile.src='private-source';
 a.profile.gear[0].history=[{seller:'private-history'}];
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'重复挂单':2});
 assert.equal(r.summary.passed,5);
 assert.equal(row(r,[1],1).after.str,110);
 assert.deepEqual(r.items,[{id:0,slot:'Ring',currency:'chaos',price:2},{id:1,slot:'Ring2',currency:'chaos',price:2}]);
 assert.doesNotMatch(JSON.stringify(r),/private-|97821|样本私有词缀|匿名测试节杖|月光节杖|物品类别|所有攻击技能等级/);
 const d=digest(r);
 assert.ok(!Object.hasOwn(d.summary,'examples'));
 assert.deepEqual(d.summary.rejected,r.summary.rejected);
 assert.equal(d.samples.length,r.samples.length);
 for(const x of d.samples){
  assert.ok(!Object.hasOwn(x,'cases')&&!Object.hasOwn(x,'sequence'));
  const original=row(r,x.ids,x.staffId);
  assert.deepEqual(x.order,original.order);
  assert.deepEqual(x.paid,original.paid);
  assert.deepEqual(x.coverage,original.coverage);
 }
 assert.ok(row(r,[0],1).sequence.length&&row(r,[0],1).cases.length);
});

test('缺价、超精度和锁定独立拦截，保留现杖的组合仍可查看',async()=>{
 const a=request();
 a.squire.staff.candidates=[{text:clip()},staff(0,0.0001),staff()];
 const quotes=await run(a);
 assert.deepEqual(quotes.summary.rejected,{'报价待核':4});
 assert.deepEqual(row(quotes,[0],3).paid,{chaos:2,divine:3});
 a.strategy.locked=['SquireWeapon'];
 const locked=await run(a);
 assert.deepEqual(locked.summary.rejected,{'锁定部位':6});
 assert.deepEqual(row(locked,[0],0).paid,{chaos:2});
});

test('圣焰羁绊只给本体全换组合套用实测生命，单换与部分替换均独立核算',async()=>{
 const a=request();
 a.profile.skills.push(group('圣焰羁绊',[]));
 a.squire.combat={linkPct:100};
 a.items.push(body('Boots',['+60 生命上限']));
 a.jointLife=2050;
 const r=await run(a);
 assert.equal(row(r,[],1).linkMode,'same');
 for(const id of [0,1]){
  const all=row(r,[0,1],id);
  assert.equal(all.linkMode,'observed');
  assert.equal(all.lifeAfter,2050);
  for(const ids of [[0],[1]]){
   const x=row(r,ids,id);
   assert.equal(x.lifeAfter,null);
   assert.equal(x.linkMode,'unknown');
   assert.ok(x.notes.some(s=>s.includes('圣焰羁绊')));
  }
 }
 assert.ok(row(r,[0,1],0).low>0);
 a.items.push(body('Belt',['+20 力量']));
 assert.match((await compare(a)).error,/生命/);
});

test('三部位择样限 18 套，保留单换与合换，超过每部位上限拒绝',async()=>{
 const a=request();
 a.items=['Ring','Belt','Boots'].flatMap(slot=>[1,2,3].map(n=>body(slot,['+'+n+' 力量'],n)));
 const r=await run(a);
 assert.equal(r.summary.total,127);
 assert.equal(r.summary.passed,127);
 assert.equal(r.summary.shown,18);
 assert.ok(r.samples.some(x=>!x.staffId&&x.ids.length));
 assert.ok(r.samples.some(x=>x.staffId&&!x.ids.length));
 assert.ok(r.samples.some(x=>x.staffId&&x.ids.length));
 assert.equal(new Set(r.samples.map(x=>[x.staffId,...x.ids].join())).size,18);
 a.items=Array.from({length:9},()=>body('Belt',['+5 力量']));
 assert.match((await compare(a)).error,/8 件/);
});

test('本体装备自带力量不能满足自身要求，假设加点对本体和侍从各计一次',async()=>{
 const a=request();
 a.items[0].req='需要 105 力量';
 assert.deepEqual((await run(a)).summary.rejected,{'候选装备需求':2});
 a.points={str:1};
 a.squire.staff.candidates=[staff(125)];
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'侍从节杖需求':1});
 assert.equal(r.baseline.points.str,5);
 const pair=row(r,[0],1);
 assert.deepEqual(pair.order,['Belt','SquireWeapon']);
 assert.equal(pair.after.str,115);
 assert.equal(pair.sequence.at(-1).squireStr,125);
});

test('本体保留技能、涂油和精魂发生变化时分别拦截，不影响独立换杖',async()=>{
 const a=request();
 old(a,'Belt').mods=['+10 力量'];
 a.profile.skills[0].req='等级 72, 100 力量';
 a.items=[body('Belt',['+5 敏捷']),body('Belt',['配置 坚定之手']),
  body('Belt',['+20 精魂']),body('Belt',['所有召唤生物技能等级 +1'])];
 const r=await run(a);
 assert.deepEqual(r.summary.rejected,{'保留技能需求':2,'涂油变化':2,'技能或精魂':4});
 assert.equal(r.samples.length,1);
 assert.deepEqual(row(r,[],1).order,['SquireWeapon']);
});

test('只填含旗分享值时，不能据此断言可卖掉多余的火抗',async()=>{
 const a=request();
 delete a.squire.neutral;a.squire.mapFromShare=true;
 a.squire.map=[87,78,78];old(a,'Belt').mods=['火焰抗性 +4%'];
 assert.deepEqual((await run(a)).summary.rejected,{'战旗余量待实测':2});
 delete a.squire.mapFromShare;
 assert.equal(row(await run(a),[0],1).after.fire,83)
});

test('额外换杖与合换分别基于换好本体与原装，先换杖才能戴腰带时不虚构对照',async()=>{
 const a=request();a.items=[body('Ring',['召唤生物的暴击率提高 40%'])];
 const r=await run(a),single=row(r,[0],0),both=row(r,[0],1),staffOnly=row(r,[],1);
 assert.equal(single.marginal,null);assert.equal(staffOnly.marginal,null);
 assert.ok(single.low>0&&both.marginal.low>0);
 assert.ok(Math.abs(both.low-100*((1+single.low/100)*(1+both.marginal.low/100)-1))<.002);
 assert.equal(both.marginal.price,3);assert.equal(both.marginal.currency,'divine');
 const next=request();next.squire.staff.current=clip(106);
 old(next,'Belt').mods=['+20 力量'];
 assert.equal(row(await run(next),[0],1).marginal,null)
});

test('开关精魂实测差值保留 0 和未知，基础保留不抵扣第二次',async()=>{
 const a=request();
 assert.deepEqual((await run(a)).baseline.measured,{on:null,off:null,reserved:null,other:null});
 a.squire.freeSpirit=0;
 const first=await run(a);
 assert.deepEqual(first.baseline.measured,{on:0,off:null,reserved:null,other:null});
 a.squire.freeWithoutFlags=151;
 const seen=await run(a);
 assert.equal(seen.baseline.flagBase,180);
 assert.deepEqual(seen.baseline.measured,{on:0,off:151,reserved:151,other:129});
 assert.ok(!seen.samples.some(s=>s.notes.some(n=>n.includes('精魂保留未做'))));
 a.squire.freeSpirit=152;assert.match((await compare(a)).error,/剩余精魂/);
 a.squire.freeWithoutFlags=290;assert.match((await compare(a)).error,/上限/)
});

test('本机网页和 MCP 同步校验输入并重算候选，拒绝沿用伪造的结果与基线',async()=>{
 const a=request(),{profile,items,wallet,...other}=a;
 const {fromWeb}=require('../squire-joint.cjs');
 const kit={items,wallet,profile:{life:1},samples:[{outcome:'higher',low:9000}]};
 const data=await fromWeb(profile,{...other,kit});
 assert.deepEqual(data,await run(a));
 assert.ok(data.samples.every(r=>r.low<9000));
 const ui= require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../squire-joint-ui.js'),'utf8')+'\njointUI',
  {cleanText:String,coinText:JSON.stringify,slots:{Belt:'腰带'},tradeNames:{chaos:'混沌抗性'},coinNames:{divine:'神圣石'}});
 const view=ui.result(data);
 assert.match(view,/再花 3 神圣石/);assert.match(view,/腰带 #0/);
 const mixed={...items[0],slot:'Ring',listing:'local-id',queryId:'query-id',fingerprint:'private-token',name:'测试装备'};
 const snapshot=ui.snapshots([{items:[mixed,mixed,{...mixed,slot:'Ring2'}]}]);
 assert.equal(snapshot.length,2);assert.equal(snapshot[0].ref,snapshot[1].ref);
 assert.doesNotMatch(JSON.stringify(snapshot),/local-id|query-id|private-token|测试装备/)
});

test('AI 顾问从本机服务取重算摘要，缺少权限时不经外部模型传送原文或玩家标识',async t=>{
 const a=request(),{profile,items,wallet,squire}=a;
 // Normalized gear fields are also present on a real WeGame import.
 profile.gear=profile.gear.map(g=>({kind:'',req:'',props:'',runes:[],...g}));
 profile.skills=profile.skills.map(g=>({req:'',...g}));
 items[0].mods.push('模拟的候选私有标记');
 const api=require('../ai-settings.cjs');let sent;
 t.mock.method(api,'getSettings',()=>({mode:'chat',revision:'test'}));
 t.mock.method(api,'runAPI',async text=>{sent=text;throw Error('stop-after-local-capture')});
 t.mock.method(global,'fetch',async()=>{throw Error('offline')});
 await require('../ai.cjs').advise({profile},{squire,kit:{items,wallet,samples:['虚假试穿标记']},force:true},__dirname);
 assert.ok(sent);assert.doesNotMatch(sent,/模拟的候选私有标记|虚假试穿标记|匿名测试节杖|物品类别: 节杖|private-character|private-snapshot/);
 const d=JSON.parse(sent.split('\n资料如下\n').at(-1));
 assert.equal(d.骑士联合试穿.summary.total,3);
 assert.ok(d.骑士联合试穿.samples.some(x=>x.marginal?.price===3));
 assert.equal(d.旋风击侍从.常驻精魂.差分实测.reserved,null)
});

test('本体与侍从合换时只将旋风击等级比应用一次，单换本体不动技能倍率',async()=>{
 const a=request();
 const b=a.squire.staff.candidates[0];
 b.text=b.text.replace('所有攻击技能等级 +3','所有攻击技能等级 +5');
 a.squire.staff.observed={whirling:21};b.observed={whirling:23};
 const result=await run(a);
 const combo=row(result,[0],1);
 const cases=Object.fromEntries(combo.levels.map(x=>[x.mode,x]));
 assert.equal(row(result,[0],0).levels,undefined);
 assert.deepEqual(cases.extra.whirling,[21,23]);
 assert.deepEqual(cases.observed.whirling,[21,23]);
 assert.ok(Math.abs(cases.extra.low-((100+combo.low)*204/176-100))<1e-5);
 assert.equal(cases.observed.high,cases.extra.high);
 assert.deepEqual(cases.included.whirling,[18,20])
});

test('联合试穿的命中期望按新旧本体重算，AI 摘要保留分歧，不把旧杖读数当成候选',async()=>{
 const a=request(),s=a.squire.staff;
 s.precision={chance:85};s.candidates[0].precision={chance:55};
 a.items=[body('Ring',['召唤生物的暴击率提高 85%','在场的友军附加 8 - 16 攻击闪电伤害'])];
 const data=await run(a);
 const only=data.samples.find(x=>x.staffId&&!x.ids.length),pair=data.samples.find(x=>x.staffId&&x.ids.length);
 assert.ok(only&&pair);
 const measure=x=>x.expectation.rows[0].targets[0].pace;
 assert.ok(measure(only)[1]<0&&only.expectation.conflict);
 assert.ok(measure(pair)[0]>measure(only)[0]);
 assert.ok(only.notes.some(n=>n.includes('收益方向')));
 assert.ok(digest(data).samples.some(x=>x.expectation.conflict));
 delete s.candidates[0].precision;
 const second=await run(a);
 assert.deepEqual(second.samples.find(x=>x.staffId).expectation.assumed,[false,true]);
 assert.deepEqual(second.samples.find(x=>!x.staffId).expectation.assumed,[false,false]);
 const ui=require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../squire-joint-ui.js'),'utf8')+'\njointUI',
  {cleanText:String,coinText:JSON.stringify,slots:{Ring:'戒指'},tradeNames:{chaos:'混沌抗性'},coinNames:{divine:'神圣石'}});
 assert.match(ui.result(second),/整套旋风击 · 计入命中、暴击与减伤/)
});

function training(){
 const a=request(),s=a.squire.staff;
 const path=require('../passive-core.js').route([],18519,'Knight');
 a.profile.talents.allocated=path.path.slice(0,-1).map(n=>n.id);
 a.squire.growth={available:2,whirling:1,bell:1};
 a.squire.combat={bellElements:'火电',bellStacks:2,replay:{durationMs:4000,
  log:'0 击\n100 击\n200 击\n300 击\n500 钟 1 中\n600 敲 1 中\n720 敲 1 中\n910 敲 1 中 无\n1600 敲 1 中 火'}};
 s.precision={chance:87};s.candidates[0].precision={chance:85};
 a.items=[body('Ring',['召唤生物的伤害提高 45%','召唤生物的暴击率提高 25%'])];
 return a
}
test('联合重算天赋、技能、装备和回放，天赋与换装的增幅相加或直接相乘都不正确',async()=>{
 const a=training(),input=structuredClone(a);
 const r=await run(a),all=row(r,[0],1),alone=row(r,[0],0);
 assert.deepEqual(a,input);
 assert.equal(r.training.selected,1);
 assert.equal(r.training.routes[0].nodes[0].id,18519);
 assert.equal(r.training.delta.minionDamage,12);
 const passive=r.reference.passives.rows[0],skill=r.reference.skills.rows[0],both=r.reference.both.rows[0];
 assert.ok(passive.pace[0]>0&&skill.pace[0]>0&&both.pace[0]>passive.pace[0]);
 assert.ok(both.window[0]>passive.window[0]&&both.window[0]>skill.window[0]);
 assert.ok(all.growthTrial.rows[0].window[0]>all.view.rows[0].window[0]);
 assert.ok(all.bellTrial.cases.every(c=>c.rows.length>0));
 assert.notDeepEqual(all.growthTrial,alone.growthTrial);
 const combined=all.growthTrial.rows[0].pace[0],base=all.view.rows[0].pace[0];
 assert.ok(Math.abs(combined-(base+both.pace[0]))>.1);
 assert.ok(Math.abs(combined-((100+base)*(1+both.pace[0]/100)-100))>.1);
 assert.deepEqual(all.paid,{chaos:2,divine:3});
 delete a.squire.growth;
 const other=row(await run(a),[0],1);
 assert.equal(other.growthTrial,null);assert.deepEqual(other.view,all.view);
 assert.deepEqual(other.evidence,all.evidence);assert.deepEqual(other.bellTrial,all.bellTrial);
 const slim=digest(r);
 assert.deepEqual(slim.reference,r.reference);
 assert.doesNotMatch(JSON.stringify(slim),/private-character|匿名测试节杖|910 敲|timeline/);
 assert.deepEqual(row(slim,[0],1).growthTrial,all.growthTrial)
});
test('可只对照本体，不强迫购买新杖。实际命中、等级、回放条件共同决定可否分档',async()=>{
 const a=training(),s=a.squire.staff;
 delete s.candidates;
 let r=await run(a);
 assert.equal(r.summary.total,1);assert.equal(r.tiers.length,1);
 assert.deepEqual(r.tiers[0].labels,['低预算','性价比','长期']);
 assert.equal(r.tiers[0].staffId,0);assert.equal(r.tiers[0].currency,'chaos');
 delete s.precision;
 r=await run(a);
 assert.equal(r.tiers.length,0);assert.equal(r.samples[0].evidence.assumed,true);
 s.precision={chance:80};
 a.squire.combat.replay.log+='\n1950 敲 1';
 r=await run(a);
 assert.equal(r.tiers.length,0);assert.equal(r.summary.evidence.unknown,1);
 assert.equal(r.samples[0].view.rows[0].window,null);
 a.squire.combat.replay.log+=' 中';
 s.observed={whirling:39,bell:39};
 assert.equal((await run(a)).reference.skills.observed,true);
 a.squire.growth.bell=2;
 assert.match((await run(a)).reference.skills.unavailable,/范围/);
});
test('只用当前职业已连通普通节点，过期、另一组、珠宝改写和未知余额不能白拿增伤',async()=>{
 const a=training(),knight=require('../squire.cjs');
 const local=()=>knight.report(a.profile,a).growth;
 const withCurrent=local();
 const d=await callTool('squire_review',{profile:a.profile,squire:a.squire,strategy:a.strategy});
 assert.deepEqual(d.growth,withCurrent);
 assert.equal(withCurrent.skills.next[1].segments.length,2);
 const orig=a.profile.talents.allocated;
 a.profile.talents.set2=[18519];
 assert.equal(local().selected,null);
 a.profile.talents.set2=[];
 a.profile.talents.allocated=orig.slice(-1);
 assert.equal(local().selected,null);
 a.profile.talents.allocated=orig;
 a.profile.talents.stale=true;
 assert.equal(local().selected,null);
 a.profile.talents.stale=false;
 a.profile.jewels=[{radius:500,mods:['范围内小点被改写']}];
 assert.equal(local().selected,null);
 a.profile.jewels=[];
 delete a.squire.growth.available;
 assert.equal(local().selected,null);assert.ok(local().routes.length);
 a.squire.growth.available=0;
 assert.equal(local().delta,null);
 a.squire.growth.whirling=9;assert.match((await compare(a)).error,/whirling 格式或范围错误/);
});
test('三档不套汇率、不捏造缺失方案，混合币种保留在原表',()=>{
 const {tiers}=require('../squire-comparison.cjs');
 const setup=(paid,n,stress=0)=>({paid,evidence:{state:'higher',assumed:false,low:n},stress:[stress,0,0],missing:{}});
 const small=setup({chaos:2},3),best=setup({chaos:3},7,9),high=setup({chaos:10},12),other=setup({exalted:9},6);
 const invalid=setup({chaos:1},70);invalid.evidence.assumed=true;
 const mixed=setup({exalted:1,chaos:3},90);
 const t=tiers([high,other,best,mixed,invalid,small]);
 assert.deepEqual(t.map(x=>x.row),[other,small,best,high]);
 assert.deepEqual(t.slice(1).map(x=>x.labels[0]),['低预算','性价比','长期']);
 assert.deepEqual(tiers([mixed,invalid]),[]);
});
test('手填最终均伤、出手速度和独立杖对照不会重复计入整套已命中回放',async()=>{
 const a=training(),s=a.squire.staff;
 const base=row(await run(a),[],1);
 const standalone=require('../squire.cjs').report(a.profile,a).staff.rows[0];
 assert.deepEqual(base.bellTrial,standalone.bellTrial);
 a.squire.combat.replay.damage={strike:1e8,impact:50,wave:4};
 s.candidates[0].text=s.candidates[0].text.replace('1.75','2.20');
 const b=row(await run(a),[],1);
 assert.deepEqual(b.bellTrial,base.bellTrial);
 assert.notDeepEqual(b.view.rows[0].pace,base.view.rows[0].pace);
 assert.deepEqual(b.growthTrial.rows[0].window,base.growthTrial.rows[0].window)
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {report,setup,facts}=require('../squire.cjs');
const {callTool}=require('../mcp.cjs');
const {gunzipSync}=require('node:zlib');

// Synthetic knight, clipboard and extension-shaped responses. No profile,
// credentials, live queries or vendor data are needed for these tests.
const gear=(slot,name,mods=[],extra={})=>({slot,name,base:name,kind:'',req:'',props:'',mods,runes:[],...extra});
function group(name,active,supports=[],grantedBy){
 const linked=[...active,...supports].map(n=>({name:n,level:18,quality:20,support:supports.includes(n),
  req:active.includes(n)?'等级 70 · 敏捷 65 · 智慧 65':''}));
 return {name,level:'18',quality:20,count:linked.length,req:'',supports:linked.map(g=>g.name),linked,
  ...(grantedBy?{grantedBy}:{})}
}
function profile(){
 return {...require('../demo.js')(),role:'Knight',hero:'private-character',share:'private-snapshot',
  league:'瓦尔克拉斯征服者',level:80,life:1800,spirit:280,str:40,dex:20,int:35,res:[25,40,35,10],
  talents:{allocated:[4661,9863,52006]},jewels:[],
  gear:[gear('Weapon','测试权杖',['在场的友军附加 2 - 8 攻击火焰伤害'],{kind:'权杖',props:'精魂 120'}),
   gear('BodyArmour','溃灭之阵',['+60 精魂'],{grants:['不灭传承']}),
   gear('Ring','样品戒指',['召唤生物的暴击率提高 20%']),gear('Ring2','卡兰德之触',['映射另一枚戒指'])],
  skills:[group('召唤侍从',['旋风击','风雷钟'],['沃拉娜的围城','元素军械 II','狂噬 II']),
   group('不灭传承',['战旗','恐怖战旗','抗争战旗'],[],'BodyArmour')]}
}
function clip(roll='所有攻击技能等级 +3',name='本地样本'){
 return ['物品类别: 节杖','稀有度: 稀有',name,'月光节杖','--------',
  '物理伤害: 297-506','闪电伤害: 10-262','暴击率: 10.00%','每秒攻击次数: 1.75',
  '--------','需求: 等级 72, 115 敏捷, 46 智慧','--------','插槽: S S','--------','物品等级: 82',
  '--------','物理伤害提高 177%','攻击速度提高 25%',roll].join('\n')
}
const offer=(changes={})=>({id:'listing0001',fingerprint:'b'.repeat(64),currency:'divine',price:11.875,
 name:'市集样本',base:'月光节杖',req:'等级 72 · 敏捷 115 · 智慧 46',
 mods:['物理伤害提高 177%','攻击速度提高 25%','所有[Attack|攻击]技能等级 +3 (explicit)'],
 weapon:{rarity:2,ilvl:82,sockets:2,counts:[0,0,0,0,3,0,0,0],elementTypes:['lightning'],
  lines:{physical:['297-506'],elemental:['10-262'],crit:['10.00%'],speed:['1.75']},
  listed:{dps:940.63,pdps:702.63,edps:238}},...changes});
const batch=(...items)=>({queryId:'syntheticQuery',total:items.length,inspected:items.length,items});
const request=()=>({wallet:{divine:25,chaos:31,exalted:50},strategy:{weaponSet:'1',budget:7},targets:{price:9},
 squire:{neutral:[40,43,37],map:[78,82,77],caps:[77,77,77],maligaro:true,gloveCrit:25,
  environment:{recent:1,weights:[60,20,10,10]},staff:{current:clip(),panel:{str:30,dex:120,int:70},
   budget:{divine:12,chaos:45,exalted:30}}}});
function search(input,currency,variant,data){
 return report(profile(),{...input,staffSearch:{currency,variant,...(data?{batch:data}:{})}})
}
function sceptreCase(){
 const p=profile(),input=request();
 p.str=90;p.int=80;p.dex=120;p.talents.allocated.push(52660,46213,14354,55625,34570);
 p.gear[0].grants=['冰霜净化'];
 p.skills.push(group('冰霜净化',[],[],'Weapon'));
 input.squire.freeSpirit=10;
 input.squire.sceptre=['物品类别: 权杖','稀有度: 稀有','独立样品','圣地权杖','--------','精魂: 150 (augmented)',
  '--------','需求: 等级 72, 17 力量, 38 智慧','--------','插槽: S S','--------','物品等级: 82',
  '--------','获得技能: 等级 18 冰霜净化','--------','该装备精魂提高 50%','在场的友军造成的伤害提高 119%'].join('\n');
 return {p,input}
}
test('本体权杖更换只取成品精魂，独立节杖和站位影响攻击。MCP 与 AI 摘要不外发物品原文',()=>{
 const {p,input}=sceptreCase(),snapshot=structuredClone({p,input});
 const v=report(p,input),a=v.sceptre;
 assert.deepEqual(a.spirit,{printed:120,free:10,minimum:110,searchMin:110,candidate:150,delta:30,ceiling:310,left:40});
 assert.deepEqual(a.skills,[{name:'冰霜净化',from:18,to:18,status:'same'}]);
 assert.deepEqual(a.blocked,[]);assert.deepEqual(a.order,['Weapon']);
 assert.equal(v.resistance.confirmed,true);assert.deepEqual(v.resistance.total,input.squire.map);
 assert.equal(a.attack.byTime,true);assert.ok(a.attack.low>0);
 assert.deepEqual(v.queries.filter(q=>q.slot==='Weapon').map(q=>q.min),Array(6).fill(110));
 const ai=callTool('build_context',{profile:p,squire:input.squire,strategy:input.strategy});
 assert.deepEqual(ai.旋风击侍从?.仅试换本体权杖,a,ai.error);
 assert.doesNotMatch(JSON.stringify(ai),/物品类别|独立样品|119%|--------/);
 const m=callTool('squire_review',{profile:p,...input});
 assert.deepEqual(m.sceptre,a,m.error);
 assert.deepEqual({p,input},snapshot)
});
test('权杖净化丢失、等级变化、上限差额与开旗剩余 0 严格区分',()=>{
 const {p,input}=sceptreCase();
 const withChange=(from,to)=>report(p,{squire:{...input.squire,sceptre:input.squire.sceptre.replace(from,to)}});
 const lost=withChange('冰霜净化','火焰净化');
 assert.equal(lost.sceptre.state,'blocked');assert.equal(lost.sceptre.spirit.left,null);
 assert.equal(lost.resistance.confirmed,false);assert.equal(lost.sceptre.skills[0].status,'lost');
 const lower=withChange('18 冰霜','17 冰霜');
 assert.equal(lower.sceptre.skills[0].status,'changed');assert.equal(lower.sceptre.spirit.left,null);
 assert.equal(lower.resistance.confirmed,false);
 input.squire.freeSpirit=0;
 const insufficient=withChange('150','100').sceptre;
 assert.equal(insufficient.spirit.left,-20);assert.equal(insufficient.state,'blocked');
 assert.equal(withChange('150','120').sceptre.spirit.left,0);
 delete input.squire.freeSpirit;
 assert.equal(report(p,input).sceptre.spirit.left,null);
 input.squire.freeSpirit=10;p.spirit++;
 const gap=report(p,input).sceptre.spirit;
 assert.equal(gap.left,null);assert.equal(gap.ceiling,null);assert.equal(gap.searchMin,120)
});
test('权杖合换校验穿戴顺序，不靠自身属性，禁止跨组重用及重复部位',()=>{
 const {p,input}=sceptreCase();
 input.squire.sceptre=input.squire.sceptre.replace('38 智慧','100 智慧')+'\n+20 智慧';
 const alone=report(p,input);
 assert.equal(alone.sceptre.state,'blocked');
 assert.deepEqual(alone.unmet,[{item:'Weapon',key:'int',missing:20}]);
 input.trial=[{slot:'Ring',req:'等级 65',mods:['+10 智慧']}];
 const full=report(p,input);
 assert.deepEqual(full.sceptre.order,['Ring','Weapon']);assert.equal(full.sceptre.spirit.left,40);
 input.trial[0].mods.push('+12 精魂');
 assert.equal(report(p,input).sceptre.spirit.left,null);
 input.trial[0].slot='Weapon';assert.throws(()=>report(p,input),/重复/);
 input.strategy.weaponSet='2';assert.throws(()=>report(p,input),/武器组/);
 input.strategy={weaponSet:'1',locked:['Weapon']};assert.throws(()=>report(p,input),/锁定/)
});
test('授予来源、单旗开关、重复折射家族一致作用于精魂和抗性',()=>{
 const {p,input}=sceptreCase();
 const a=p.skills[1];
 a.linked[1].enabled=false;
 const v=report(p,input);
 assert.equal(v.basis.spirit.flagBase,120);
 assert.deepEqual(v.basis.spirit.details.map(g=>[g.rawRadiusM,g.efficiencyPct]),[[5.9,10],[5.9,10]]);
 assert.equal(v.tree.banner.effects.maxEleRes,undefined);
 assert.equal(v.basis.spirit.source,'verified');
 delete input.squire.freeSpirit;
 a.linked.push({name:'强控',support:true},{name:'折射 II',support:true});
 assert.equal(report(p,input).resistance.permanent,false);
 assert.equal(report(p,input).tree.banner.multiplier,null);
 a.linked.splice(-2);
 p.gear[1].grants=['其他技能'];
 const bad=report(p,input);
 assert.equal(bad.basis.spirit.source,'conflict');assert.equal(bad.tree.banner.multiplier,null);
 assert.equal(bad.resistance.permanent,false)
});

test('节杖导入到整套报告 · 主副装备分开，实测不加第二遍旗帜，等级仅作假设',()=>{
 const p=profile(),input=request();
 input.squire.staff.candidates=[{text:clip('所有近战技能等级 +5','手动候选'),currency:'divine',price:12}];
 const save=structuredClone({p,input});
 const r=report(p,input),a=r.staff.current,b=r.staff.rows[0];
 assert.deepEqual(r.resistance.total,[78,82,77]);
 assert.deepEqual(r.calibration,{prediction:[79,82,76],observed:[78,82,77],delta:[-1,0,1]});
 assert.equal(r.companion.level,79);
 assert.equal(a.requirements.available.dex,120);assert.equal(a.requirements.wearable,true);
 assert.equal(a.dps,940.625);assert.equal(a.elemental,136);assert.equal(a.physical,401.5);
 assert.equal(a.levels.verified,false);
 assert.deepEqual(a.levels.possibilities,[{skill:'旋风击',base:18,assumed:21,attack:176},
  {skill:'风雷钟',base:18,assumed:21,impact:440,wave:123}]);
 assert.equal(b.staff.levels.melee,5);assert.equal(b.needsCheck,true);
 assert.equal(b.outcome,'equal');assert.equal(b.result.cases[0].weightedPct,0);
 assert.equal(r.staff.context.allyElemental,5);
 assert.equal(r.output.before.minionCrit,40);
 assert.equal(r.output.estimate.dps,null);assert.equal(r.output.estimate.inputs.weapon.dps,940.625);
 assert.deepEqual({p,input},save)
});

test('人工报价逐币独立取上限，真实面板、缺失面板和侍从硬等级门槛分开',()=>{
 const input=request(),p=profile(),s=input.squire.staff;
 s.candidates=[['divine',12.001],['chaos',31],['exalted',8]].map(([currency,price])=>({currency,price,text:clip()}));
 const a=report(p,input).staff;
 assert.deepEqual(a.budget,{divine:12,chaos:31,exalted:7});
 assert.deepEqual(a.rows.map(x=>x.affordable),[false,true,false]);
 assert.deepEqual(a.rows.map(x=>x.outcome),['blocked','equal','blocked']);
 s.panel.dex=114;
 const b=report(p,input).staff.rows[1];
 assert.equal(b.outcome,'blocked');assert.equal(b.staff.requirements.short.dex,1);
 delete s.panel;
 const c=report(p,input).staff.rows[1];
 assert.equal(c.staff.requirements.source,'subtotal');assert.equal(c.staff.requirements.wearable,null);
 assert.equal(c.needsCheck,true);
 p.level=72;
 const d=report(p,input).staff.rows[1];
 assert.equal(d.staff.requirements.short.level,1);assert.equal(d.outcome,'blocked')
});

test('国服市集形状的合成响应回填后，与同一把节杖的手动面板和 +3 假设一致',()=>{
 const input=request(),data=batch(offer()),saved=structuredClone(data);
 const r=search(input,'divine','primary',data);
 assert.deepEqual(data,saved);assert.equal(r.league,'瓦尔克拉斯征服者');
 assert.deepEqual(r.feed.rejected,[]);assert.equal(r.canRelax,false);
 const row=r.staff.rows[0];
 assert.equal(r.staff.source,'market');assert.equal(row.price,11.875);assert.equal(row.currency,'divine');
 assert.equal(row.affordable,true);assert.equal(row.staff.requirements.wearable,true);
 assert.equal(row.staff.dps,r.staff.current.dps);
 assert.deepEqual(row.staff.levels,r.staff.current.levels);assert.equal(row.outcome,'equal');
 assert.equal(row.result.cases[0].scenes.length,4);
 assert.doesNotMatch(JSON.stringify(r.staff),/listing0001|syntheticQuery|b{64}/)
});

test('放宽查询只放宽指定伤害和等级词缀，仍执行角色、属性、孔位及每币预算',()=>{
 const input=request();
 for(const [currency,cap] of [['divine',12],['chaos',31],['exalted',7]]){
  for(const variant of ['primary','fallback']){
   const {spec}=search(input,currency,variant);
   assert.equal(spec.slot,'SquireWeapon');assert.equal(spec.price,cap);
   const filters=spec.query.filters,req=filters.req_filters.filters;
   assert.equal(filters.trade_filters.filters.price.option,currency);
   assert.equal(filters.trade_filters.filters.price.max,cap);
   assert.equal(filters.equipment_filters.filters.rune_sockets.min,2);
   assert.deepEqual([req.lvl.max,req.str.max,req.dex.max,req.int.max],[79,30,120,70]);
   assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(spec.url.split('/').pop(),'base64url'))),spec.query);
   const ok=offer({currency,price:cap}),different=currency==='chaos'?'divine':'chaos';
   const samples=[ok,{...ok,price:cap+.001},{...ok,currency:different},{...ok,req:'等级 80'},
    {...ok,req:'等级 72 · 敏捷 121'},{...ok,weapon:{...ok.weapon,sockets:1}}];
   const data=batch(...samples.map((v,i)=>({...v,id:'entry00'+i})));
   const r=search(input,currency,variant,data);
   assert.equal(r.feed.rejected.length,5);assert.equal(r.staff.rows.length,1);
   assert.equal(r.staff.rows[0].price,cap);assert.equal(r.staff.budget[currency],cap)
  }
 }
 input.wallet.divine=0;
 assert.throws(()=>search(input,'divine','fallback'),e=>!!e.publicMessage)
});

test('空主搜允许再查，已有结果但复核失败不误报空市集，备用允许单条近战等级',()=>{
 const input=request(),data=batch(offer({mods:['所有近战技能等级 +4'],weapon:{...offer().weapon,counts:[0,0,0,0,1,0,0,0]}}));
 assert.equal(search(input,'divine','primary',batch()).canRelax,true);
 assert.equal(search(input,'divine','fallback',batch()).canRelax,false);
 const primary=search(input,'divine','primary',data);
 assert.equal(primary.feed.rejected.length,1);assert.equal(primary.canRelax,false);
 const alt=search(input,'divine','fallback',data);
 assert.equal(alt.feed.rejected.length,0);assert.equal(alt.staff.rows[0].staff.levels.bonus,4)
});

test('单独节杖预算不削减本体权杖预算，零预算或锁定不会被备用查询绕过',()=>{
 const input=request();
 input.includeStaff=true;
 input.squire.staff.budget={divine:12,exalted:0,chaos:0};
 const {queries}=report(profile(),input);
 const staff=queries.filter(q=>q.slot==='SquireWeapon');
 assert.equal(staff.length,2);
 assert.ok(staff.every(q=>q.currency==='divine'&&q.price===12));
 assert.ok(queries.some(q=>q.slot==='Weapon'&&q.currency==='divine'&&q.price===25));
 for(const currency of ['chaos','exalted']){
  assert.throws(()=>search(input,currency,'fallback'),e=>!!e.publicMessage)
 }
 input.strategy.locked=['SquireWeapon'];
 assert.throws(()=>search(input,'divine','fallback'),e=>!!e.publicMessage);
 assert.equal(report(profile(),input).queries.some(q=>q.slot==='SquireWeapon'),false)
});

test('放宽查询不接受低于 +3 的两条词缀相加，不以子预算绕过崇高石单件限价',()=>{
 const input=request();
 input.strategy.budget=20;
 input.targets.price=5;
 const candidate=offer({currency:'exalted',price:5,mods:['所有攻击技能等级 +2','所有近战技能等级 +1'],
  weapon:{...offer().weapon,counts:[0,0,0,0,2,0,0,0]}});
 const r=search(input,'exalted','fallback',batch(candidate));
 assert.equal(r.spec.price,5);assert.equal(r.feed.rejected.length,1);assert.equal(r.staff.rows.length,0);
 delete input.squire.staff.budget;
 const fallback=search(input,'divine','fallback');
 assert.equal(fallback.spec.price,25)
});

test('AI 摘要只含数值与约束，MCP 合成档案重放结果与本地整套报告相符',()=>{
 const p=profile(),input=request();
 input.squire.staff.candidates=[{text:clip('所有攻击技能等级 +3','手动候选'),currency:'divine',price:10}];
 const a=facts(p,setup(p,input)).节杖对照;
 assert.equal(a.current.dps,940.625);
 assert.equal(a.rows[0].staff.levels.bonus,3);
 assert.equal(a.rows[0].result.cases[0].scenes,undefined);
 assert.doesNotMatch(JSON.stringify(a),/private-|本地样本|手动候选|月光节杖|物理伤害提高|物品类别|--------|fingerprint|queryId|listing/);
 const result=callTool('squire_review',{profile:p,...input});
 assert.equal(result.error,undefined);
 assert.deepEqual(result.staff,report(p,input).staff);
 assert.doesNotMatch(JSON.stringify(result),/private-|物品类别|--------/);
 const dual=structuredClone(input);
 dual.squire.weapon={dps:500,aps:1.6,crit:10};
 assert.throws(()=>report(p,dual),e=>!!e.publicMessage);
 assert.ok(callTool('squire_review',{profile:p,...dual}).error)
});

test('合成反例 · 面板秒伤上升但单击变弱，旋风击增速不足以补回，按两档羁绊和四种站位验算',()=>{
 const p=profile(),input=request();
 p.talents.allocated.push(3665,28414);
 p.skills.push(group('圣焰羁绊',[]));
 input.squire.staff.candidates=[{text:clip().replace('297-506','266-456').replace('1.75','1.96')}];
 const {context,rows:[row]}=report(p,input).staff;
 assert.deepEqual([context.extraCold,context.extraChaos,context.elementalMore,context.allyElemental],[2,4,25,5]);
 assert.deepEqual(context.link,[79,96]);
 assert.equal(row.staff.dps,974.12);assert.equal(row.panelGainPct,3.5609);
 assert.equal(row.outcome,'lower');assert.deepEqual(row.result.cases.map(x=>x.linkPct),[0,100]);
 for(const branch of row.result.cases){
  for(const scene of branch.scenes){
   const flat=(scene.key==='inside'||scene.key==='presenceOnly'?5:0)+87.5*branch.linkPct/100;
   const mean=phys=>phys*1.065+(136+flat)*1.315;
   const ratio=mean(361)/mean(401.5)*(1/1.75+1.5)/(1/1.96+1.5);
   assert.ok(Math.abs(scene.gainPct-100*(ratio-1))<.00006);
   assert.ok(scene.uses[1]>scene.uses[0]&&scene.gainPct<0)
  }
 }
 input.squire.combat={linkPct:40};
 const measured=report(p,input).staff.rows[0].result.cases;
 assert.deepEqual(measured.map(x=>x.linkPct),[40])
});

test('圣焰羁绊只读取当前穿戴的授予来源，切组可重放，另一组同名技能不冲突',()=>{
 const p=profile(),input=request();
 p.gear.push(gear('Weapon2','备用权杖',[],{kind:'权杖',grants:['圣焰羁绊']}));
 p.skills.push(group('圣焰羁绊',[],[],'Weapon2'));
 input.squire.combat={linkPct:100};
 assert.equal(report(p,input).staff.context.link,null);
 input.strategy.weaponSet='2';assert.deepEqual(report(p,input).staff.context.link,[79,96]);
 p.gear[0].grants=['圣焰羁绊'];p.skills.push(group('圣焰羁绊',[],[],'Weapon'));
 assert.equal(report(p,input).combat.holyflame.source,'Weapon2');
 input.strategy.weaponSet='1';assert.equal(report(p,input).combat.holyflame.source,'Weapon')
});

test('本体逐件试穿时，顽强的战友只传力量差额，不能令保留的节杖失效',async()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 p.talents.allocated.push(8791);p.dex=120;p.int=100;p.str=70;
 p.gear.push(gear('Belt','腰带',['+20 力量']));
 s.current=clip().replace('115 敏捷','100 力量, 115 敏捷');s.panel.str=115;
 const trial=[{slot:'Belt',mods:['+10 生命上限'],currency:'chaos',price:1},
  {slot:'Ring',mods:[...p.gear[2].mods],currency:'chaos',price:1}];
 const kits=()=>callTool('compare_kits',{profile:p,...input,items:trial});
 const run=()=>report(p,{...input,trial});
 assert.deepEqual(run().unmet,[{item:'侍从节杖',key:'str',missing:5}]);
 assert.deepEqual((await kits()).summary.rejected,{'保留侍从节杖':1});
 trial[1].mods.push('+5 力量');
 assert.deepEqual(run().unmet,[]);assert.equal((await kits()).summary.passed,1);
 delete s.panel;
 assert.deepEqual((await kits()).summary.rejected,{'保留侍从节杖':1});
 s.current=clip();
 assert.equal((await kits()).summary.passed,1)
});

test('节杖预览应用总钱包的币种和上限，保存后不放大预算，空行保留候选编号',()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 const ui=vm.runInNewContext(fs.readFileSync(require.resolve('../staff-ui.js'),'utf8')+'\nstaffUI',
  {coinNames:{exalted:'E',divine:'D',chaos:'C'},cleanText:String});
 const values={staffCap_divine:12,staffCap_chaos:9,divine:5,staffPrice1:10};
 const el={staffCurrent:{value:clip()},staffCoin1:{value:'divine'}};
 for(let i=0;i<3;i++){
  el['staffItem'+i]={value:i===1?clip():''};el['staffCoin'+i]={value:'divine'}
 }
 const config=()=>JSON.parse(JSON.stringify(ui.config(el,k=>values[k])));
 const input=request();delete input.wallet;
 input.squire.staff=config();
 assert.deepEqual(input.squire.staff.budget,{divine:5,chaos:0});
 const d=report(profile(),input).staff;
 assert.match(ui.view(d,[2]),/候选 2/);assert.equal(d.rows[0].outcome,'blocked');
 assert.equal(facts(profile(),setup(profile(),input)).节杖对照.rows[0].affordable,false);
 delete values.divine;assert.deepEqual(config().budget,{divine:12,chaos:9})
});

test('市集旧快照缺孔和稀有度、特殊物品状态在 AI 摘要仍需人工确认',()=>{
 const p=profile(),input=request(),o=offer();
 delete o.weapon.sockets;delete o.weapon.rarity;o.weapon.corrupted=true;
 const d=search(input,'divine','primary',batch(o));
 assert.equal(d.staff.rows[0].needsCheck,true);
 input.squire.staff.candidates=[{text:d.feed.offers[0].text,price:10,currency:'divine'}];
 const row=facts(p,setup(p,input)).节杖对照.rows[0];
 assert.equal(row.needsCheck,true);
 assert.deepEqual(row.staff.risks.slice().sort(),['corrupted','unknownRarity','unknownSockets'])
});

test('独立武器的三项基数、时间和等级假设经页面、MCP 与 AI 摘要传递',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 s.current=clip().replace('297-506','100-200').replace('10-262','30-70');
 s.observed={whirling:21,bell:21};
 s.candidates=[{text:s.current.replace('所有攻击技能等级 +3','附加 30 - 70 闪电伤害').replace('100-200','120-220'),
  observed:{whirling:18,bell:18},currency:'divine',price:5}];
 const r=report(p,input),a=r.staff.current.basis,b=r.staff.rows[0];
 assert.equal(a.total,200);
 assert.equal(a.secondsPerUse,2.071429);
 assert.equal(a.usesPerSecond,0.482759);
 assert.equal(a.bellAnimationSeconds,0.47619);
 assert.deepEqual(a.rows[0].mean,{strike:282,impact:704,wave:222});
 assert.deepEqual(a.rows[1].mean,{strike:352,impact:880,wave:246});
 assert.deepEqual(a.rows[2].mean,a.rows[1].mean);
 const [fixed,extra,included,real]=b.comparison.rows;
 assert.deepEqual([fixed.mode,extra.mode,included.mode,real.mode],['fixed','extra','included','observed']);
 assert.deepEqual(included.whirling,[18,15]);assert.deepEqual(extra.whirling,[21,18]);
 assert.equal(fixed.gains.strike,10);
 assert.ok(fixed.index.low>0&&extra.index.high<0&&included.index.high<0);
 assert.deepEqual(real.gains,extra.gains);assert.equal(b.comparison.uncertain,true);
 assert.ok(b.needsCheck);
 assert.deepEqual(callTool('squire_review',{profile:p,...input}).staff,r.staff);
 const ai=facts(p,setup(p,input)).节杖对照;
 assert.deepEqual(ai.rows[0].comparison,b.comparison);
 assert.doesNotMatch(JSON.stringify(ai),/物品类别|本地样本|卖家|月光节杖|private-/);
 const vm=require('node:vm'),fs=require('node:fs');
 const ui=vm.runInNewContext(fs.readFileSync(require.resolve('../staff-ui.js'),'utf8')+'\nstaffUI',{coinNames:{divine:'神圣石'},cleanText:String});
 assert.match(ui.view(r.staff),/等级假设会改变升级判断/);
 assert.match(ui.view(r.staff),/升级结论取决于等级/);
 const elements={};
 for(const name of ['staffCurrent','staffItem0','staffPrice0','staffCoin0','staffItem1','staffItem2','staffCoin1','staffCoin2','staffLevel_whirling','staffLevel_bell0']){
  elements[name]={value:''}
 }
 elements.staffCurrent.value=s.current;elements.staffItem0.value=s.candidates[0].text;
 elements.staffLevel_whirling.value='21';elements.staffLevel_bell0.value='18';
 const config=ui.config(elements,k=>elements[k]?.value?Number(elements[k].value):undefined);
 assert.equal(config.observed.whirling,21);assert.equal(config.candidates[0].observed.bell,18);
 assert.equal(config.candidates[0].observed.whirling,undefined)
});

test('命中回放对照严格复用原击中次数，不叠加实填均伤或攻速',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 const log='0 击\n150 击\n300 击\n450 击\n600 钟 1 中\n700 敲 1 中\n850 敲 1 中\n1000 敲 1 中';
 input.squire.combat={replay:{durationMs:2000,log,damage:{strike:99999,impact:33,wave:42}}};
 s.current=clip().replace('297-506','100-200').replace('10-262','30-70');
 s.candidates=[{text:s.current.replace('所有攻击技能等级 +3','命中值提高 10%').replace('1.75','2.1')}];
 const get=()=>report(p,input).staff.rows[0].comparison.rows;
 const rows=get();
 assert.equal(rows[0].replay[0].pct,0);assert.ok(rows[0].index.low>0);
 const n=100*((282*4+704+222*2)/(352*4+880+246*2)-1);
 assert.ok(rows[1].replay.every(x=>Math.abs(x.pct-n)<1e-5));
 delete input.squire.combat.replay.damage;
 assert.deepEqual(get(),rows);
 input.squire.combat.replay.log=log.replace('钟 1 中','钟 1');
 assert.ok(get()[0].replay.every(x=>x.pct===null));
 input.squire.combat.replay.log='0 挥 #1\n'+log;
 assert.equal(get()[0].replay,null)
});

test('技能关闭、等级不明、材料冲突、超过 40 级及缺少手套的情况',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 delete input.squire.maligaro;
 s.candidates=[{text:clip('所有近战技能等级 +5')}];
 const get=()=>report(p,input).staff;
 assert.equal(get().rows[0].comparison.rows[0].index,null);
 assert.ok(get().current.basis.rows[0].mean.strike>0);
 p.skills[0].linked[0].enabled=false;
 assert.equal(get().current.basis.rows[0].mean.strike,null);
 p.skills[0].linked[0].enabled=true;p.skills[0].linked[0].level=39;
 assert.equal(get().current.basis.rows[1].mean.strike,null);
 s.current+='\n所有近战技能等级 +4';
 assert.deepEqual(get().rows[0].comparison.rows.map(x=>x.mode),['fixed']);
 p.skills[0].enabled=false;
 assert.equal(get().current.basis.rows[0].mean.wave,null);
 for(const observed of [{whirling:41},{whirling:'22'},{bell:2.5},{},{evil:18}]){
  s.observed=observed;assert.throws(get,/有效等级/)
 }
 s.observed={bell:18};delete s.current;assert.throws(get,/现用节杖/)
});

test('同杖同等级按目标分段，旋风和震波反转，落钟不反转。AI、MCP 和普通表单一致',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 s.current=clip('命中值提高 10%').replace('297-506','390-410').replace('10-262','20-40');
 s.candidates=[{text:s.current.replace('390-410','290-310').replace('20-40','110-130'),price:2,currency:'divine'}];
 const result=report(p,input).staff,r=result.rows[0],d=r.comparison.rows[0];
 assert.deepEqual(result.context.targets.map(x=>[x.id,x.level,x.armour,x.cold]),[['map',80,4803,0],['boss',80,4803,30]]);
 assert.deepEqual(d.flips,['strike','wave']);
 assert.equal(r.comparison.sensitive,true);assert.equal(r.needsCheck,true);
 assert.ok(d.vs[0].gains.strike>5&&d.vs[1].gains.strike< -5);
 assert.ok(d.vs.every(x=>x.gains.impact<0));
 assert.deepEqual(facts(p,setup(p,input)).节杖对照.rows[0].comparison,r.comparison);
 assert.deepEqual(callTool('squire_review',{profile:p,...input}).staff,result);
 const vm=require('node:vm'),fs=require('node:fs');
 const ui=vm.runInNewContext(fs.readFileSync(require.resolve('../staff-ui.js'),'utf8')+'\nstaffUI',{coinNames:{divine:'神圣石'},cleanText:String});
 assert.match(ui.view(result),/换敌人后升降反转 · 旋风击、震波/);
 const el=Object.fromEntries(['staffCurrent','staffItem0','staffItem1','staffItem2','staffCoin0','staffCoin1','staffCoin2','staffTargetLevel'].map(k=>[k,{value:''}]));
 el.staffCurrent.value=s.current;el.staffTargetLevel.value='68';
 const config=()=>ui.config(el,k=>el[k]?.value?Number(el[k].value):undefined);
 el.staffEnemy_armour={value:'0'};
 assert.throws(config,/填全/);
 for(const k of ['fire','cold','lightning','chaos'])el['staffEnemy_'+k]={value:k==='cold'?'-25':'0'};
 const cfg=config();assert.equal(cfg.enemy.armour,0);assert.equal(cfg.enemy.cold,-25);assert.equal(cfg.targetLevel,68);
 assert.match(ui.panel(cfg),/staffEnemy_cold[^>]*value="-25"/);
 s.candidates[0].price=18;
 assert.equal(report(p,input).staff.rows[0].comparison,null)
});

test('敌人自定值、元素不分项、回放和预算互不污染',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 p.level=96;
 s.candidates=[{text:clip().replace('闪电伤害: 10-262','元素伤害: 5-21, 11-223')}];
 const read=()=>report(p,input).staff;
 assert.equal(read().context.targets[0].level,85);
 s.targetLevel=1;
 s.enemy={armour:0,fire:-10,cold:30,lightning:0,chaos:0};
 const log='0 击\n150 击\n300 击\n450 击\n600 钟 1 中\n700 敲 1 中';
 input.squire.combat={replay:{durationMs:2000,log,damage:{strike:88888,impact:1,wave:2}}};
 const r=read(),v=r.rows[0].comparison;
 assert.equal(r.context.targets[0].armour,3);assert.equal(v.unresolvedTarget,true);
 assert.ok(v.rows[0].vs[0].replay.every(x=>Number.isFinite(x.pct)));
 const custom=v.rows[0].vs[2];assert.equal(custom.gains.strike,null);
 assert.ok(custom.replay.every(x=>x.pct===null));
 delete input.squire.combat.replay.damage;assert.deepEqual(read().rows[0].comparison,v);
 s.enemy.cold=s.enemy.fire=0;
 const next=read().rows[0].comparison;
 assert.equal(next.unresolvedTarget,false);assert.ok(Number.isFinite(next.rows[0].vs[2].gains.strike));
 assert.deepEqual(next.rows[0].index,v.rows[0].index);
 assert.deepEqual(callTool('squire_review',{profile:p,...input}).staff,read());
 for(const e of [{},{...s.enemy,alias:'untrusted'},{...s.enemy,cold:'0'},{...s.enemy,fire:91},{...s.enemy,armour:-1},{...s.enemy,chaos:-201}]){
  s.enemy=e;assert.throws(read,/自定敌人/)
 }
 delete s.enemy;
 for(const level of [0,86,1.3,'85']){s.targetLevel=level;assert.throws(read,/怪物等级/)}
});

test('PoB 固定版基准 · 先按类型取整再单次过甲，忽略非物理对护甲的影响',()=>{
 const {prepare,hit}=require('../squire-targets.cjs'),[e,b]=prepare({},80);
 const zero=[0,0],staff={physical:[282,480],untyped:[],fire:zero,cold:zero,lightning:zero,chaos:zero};
 assert.ok(Math.abs(hit(staff,141,e)-283.853654942)<1e-8);
 const v={...staff,lightning:[30,80],chaos:[10,20]};
 assert.ok(Math.abs(hit(v,100,e)-hit(staff,100,e)-70)<1e-9);
 assert.ok(Math.abs(hit(v,100,b)-hit(staff,100,b)-53.5)<1e-9);
 assert.equal(hit({...staff,physical:[2,6]},100,e),1);
 assert.equal(hit({...staff,physical:zero,untyped:[[1,1],[1,1]]},141,e),2);
 assert.equal(hit(v,null,b),null);
 assert.deepEqual(prepare({},undefined),[])
});

test('旋风击按每次攻击机会计暴击确认，命中 69% 在两类目标的换杖结论反转',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 s.precision={chance:80};
 s.candidates=[{text:clip().replace('297-506','400-600'),price:3,currency:'divine',precision:{chance:69}}];
 const run=()=>report(p,input).staff.rows[0],r=run(),x=r.expectation;
 assert.deepEqual(x.assumed,[false,false]);assert.ok(x.conflict&&x.reversed&&r.needsCheck);
 assert.ok(r.result.minPct>17);
 const [map,boss]=x.rows[0].targets;
 assert.deepEqual(map.confirmedCrit,[[13.2,13.2],[11.385,11.385]]);
 assert.deepEqual(map.required,[70,70]);assert.deepEqual(boss.required,[69,69]);
 assert.ok(map.pace[1]<0&&boss.pace[0]>0);
 assert.ok(map.attempts.wave[1]<0);
 assert.deepEqual(facts(p,setup(p,input)).节杖对照.rows[0].expectation,x);
 assert.deepEqual(callTool('squire_review',{profile:p,...input}).staff.rows[0].expectation,x);
 s.candidates[0].precision.chance=70;
 assert.ok(run().expectation.rows[0].targets[0].pace[0]>0);
 s.candidates[0].text=clip();s.candidates[0].precision.chance=80;
 for(const t of run().expectation.rows[0].targets){
  assert.deepEqual(t.pace,[0,0]);assert.deepEqual(t.required,[81,81])
 }
 s.candidates[0].price=18;
 assert.equal(run().expectation,null);
 s.candidates[0].price=3;delete input.squire.maligaro;
 assert.equal(run().expectation,null)
});

test('有效命中值与有旗读数分别结算，MCP 支持两种结构，自定敌人闪避未知时停算',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 s.precision={accuracy:400,bannerAccuracy:1000};
 s.candidates=[{text:clip(),precision:{chance:80}}];
 s.enemy={armour:0,fire:10,cold:25,lightning:-15,chaos:0};
 const r=report(p,input),m=callTool('squire_review',{profile:p,...input});
 assert.deepEqual(m.staff,r.staff);
 const x=r.staff.rows[0].expectation.rows[0].targets;
 assert.deepEqual(x[0].hit,[[74,98],[80,80]]);
 assert.deepEqual(r.hitGoals.rows[0].current,[74,98]);
 assert.equal(x[2].missing,true);assert.equal(r.hitGoals.rows[2].at100,null);
 s.enemyEvasion=0;
 const updated=callTool('squire_review',{profile:p,...input});
 assert.deepEqual(updated.staff.rows[0].expectation.rows[0].targets[2].hit[0],[100,100]);
 input.squire.environment.weights=[0,100,0,0];
 assert.deepEqual(report(p,input).staff.rows[0].expectation.rows[0].targets[0].hit[0],[74,74]);
 input.squire.environment.weights=[0,0,100,0];
 assert.deepEqual(report(p,input).staff.rows[0].expectation.rows[0].targets[0].hit[0],[98,98]);
 for(const v of [{},{chance:101},{chance:50,accuracy:3},{bannerAccuracy:5},{accuracy:12.9},{accuracy:99,extra:true},{chance:0,secret:true}]){
  s.precision=v;
  assert.throws(()=>report(p,input),/命中/);
  assert.ok(callTool('squire_review',{profile:p,...input}).error)
 }
 delete s.precision;delete s.enemy;
 assert.throws(()=>report(p,input),/闪避/)
});

test('合成市集候选不继承现用命中，命中不足与全中也无法超过分开显示',()=>{
 const input=request(),s=input.squire.staff;
 s.precision={chance:100};
 const r=search(input,'divine','primary',batch(offer()));
 const x=r.staff.rows[0].expectation;
 assert.deepEqual(x.assumed,[false,true]);
 const map=x.rows[0].targets[0];assert.equal(map.required,null);assert.ok(map.failed===map.count&&map.count>0);
 const vm=require('node:vm'),fs=require('node:fs');
 const ui=vm.runInNewContext(fs.readFileSync(require.resolve('../staff-ui.js'),'utf8')+'\nstaffUI',{coinNames:{divine:'神圣石'},cleanText:String});
 const page=ui.view(r.staff);
 assert.match(page,/候选未填命中/);assert.match(page,/全中也未超过/);
 const el=Object.fromEntries(['staffCurrent','staffItem0','staffItem1','staffItem2','staffCoin0','staffCoin1','staffCoin2',
  'staffPrecision_accuracy','staffPrecision_bannerAccuracy','staffPrecision_chance','staffPrecision_chance0'].map(k=>[k,{value:''}]));
 el.staffCurrent.value=s.current;el.staffItem0.value=clip();
 el.staffPrecision_accuracy.value='580';el.staffPrecision_bannerAccuracy.value='710';el.staffPrecision_chance0.value='82.5';
 const config=()=>ui.config(el,k=>el[k]?.value?Number(el[k].value):undefined);
 const saved=config();assert.equal(saved.precision.bannerAccuracy,710);assert.equal(saved.candidates[0].precision.chance,82.5);
 assert.match(ui.panel(saved),/staffPrecision_bannerAccuracy[^>]*value="710"/);
 el.staffPrecision_chance.value='80';assert.throws(config,/只能选择/);
 const goals=report(profile(),{}).hitGoals;
 assert.match(ui.goalsView(goals),/100% 命中需 1060/);
 assert.equal(goals.rows[0].current,null)
});

test('命中门槛逐级取显示整数最小值，不能因相等或浮点误差报提升',()=>{
 const {goals,needed}=require('../squire-expectation.cjs');
 const {accuracyChance}=require('../squire-targets.cjs');
 for(let n=1;n<=85;n++){
  for(const x of goals(null,n).rows){
   for(const percent of [90,100]){
    const v=x['at'+percent];
    assert.ok(accuracyChance(v,x.evasion)>=percent);
    assert.ok(accuracyChance(v-1,x.evasion)<percent)
   }
  }
 }
 assert.equal(needed(125,100,25),null);assert.equal(needed(100*.8+25*.64,100,25),81);
 assert.equal(needed(15,20,0),76);
 assert.equal(needed(0,100,25),null)
});

test('三段普通与暴击分开过甲，实际回放和控制条件不会再次乘进期望',()=>{
 const p=profile(),input=request(),s=input.squire.staff;
 input.squire.combat={isolated:false};
 input.squire.environment.weights=[0,0,0,100];
 s.precision={chance:80};
 s.candidates=[{text:clip().replace('10.00%','15.00%'),precision:{chance:80}}];
 const model=()=>report(p,input).staff.rows[0].expectation;
 const base=model();
 const row=base.rows[0].targets[0];
 assert.deepEqual(row.confirmedCrit,[[13.2,13.2],[19.8,19.8]]);
 assert.ok(row.attempts.wave[0]!==row.attempts.impact[0]);
 input.squire.combat.replay={durationMs:2000,log:'0 击\n150 击\n300 击\n450 击\n600 钟 1 中',damage:{strike:99999,impact:3,wave:2}};
 assert.deepEqual(model(),base);
 p.skills.push(group('圣焰羁绊',[]));input.squire.combat.linkPct=100;
 assert.notDeepEqual(model(),base);
 s.current=s.current.replace('闪电伤害: 10-262','元素伤害: 10-262');
 assert.match(model().unavailable,/元素伤害/)
});

function waveTest(){
 const p=profile(),a=request(),s=a.squire.staff;
 s.current=clip().replace('297-506','100-100').replace('10-262','300-300');
 s.precision={chance:80};
 s.candidates=[{text:clip().replace('297-506','350-350').replace('10-262','30-30'),precision:{chance:80}}];
 s.enemy={armour:0,fire:0,cold:0,lightning:0,chaos:0};
 const combat=a.squire.combat={bellElements:'火电',bellStacks:2,
  replay:{durationMs:4500,log:'0 击\n100 击\n200 击\n300 击\n500 钟 1 中\n600 敲 1 中\n720 敲 1 中\n910 敲 1 中 无\n1600 敲 1 中 火'}};
 return {p,a,s,combat,get:()=>report(p,a).staff.rows[0]}
}
test('双异常只反转单次震波，不改变落钟和旋风击，全部转伤另算',()=>{
 const {get,combat}=waveTest();
 const selected=get(),read=row=>row.expectation.rows[0].targets.at(-1);
 const x=read(selected);
 assert.equal(x.waveEffect.flip,true);assert.equal(selected.expectation.flip,true);assert.equal(selected.needsCheck,true);
 assert.ok(x.waveEffect.without[1]<-18&&x.attempts.wave[0]>17);
 combat.bellElements='无';combat.bellStacks=0;
 const y=read(get());
 assert.deepEqual(y.attempts.wave,x.waveEffect.without);
 for(const k of ['impact','strike'])assert.deepEqual(x.attempts[k],y.attempts[k]);
 combat.convert={fire:100};
 const z=read(get());
 for(const k of ['strike','impact','wave'])assert.notDeepEqual(y.attempts[k],z.attempts[k]);
});
test('同段命中不再乘手填均伤、攻速或单次层数，末次触发和冷却计数分别对照',()=>{
 const {get,combat,s}=waveTest();
 const r=get().bellTrial;
 assert.deepEqual(r.cases.map(c=>c.variants),[2,4]);
 combat.bellStacks=10;
 combat.replay.damage={strike:1e8,impact:12,wave:44};
 s.candidates[0].text=s.candidates[0].text.replace('1.75','2.11');
 assert.deepEqual(get().bellTrial,r);
 combat.replay.log+='\n1900 敲 1 中\n2200 敲 1 中\n2500 敲 1 中\n2800 敲 1 中\n3100 敲 1 中\n3400 敲 1 中';
 assert.equal(get().bellTrial.cases[0].variants,4);
 s.candidates[0].precision={chance:0};
 assert.match(get().bellTrial.cases[0].rows[0].targets[0].unavailable,/零命中/);
 combat.replay.log+='\n3900 换组';
 assert.match(get().bellTrial.unavailable,/换组/);
 combat.replay.log+='\n4000 挥 #2';
 assert.match(get().bellTrial.unavailable,/出手/);
});
test('回放与等级上限、未知事件、关闭技能冲突时停算，时间与异常信息仅传汇总',async()=>{
 const {p,a,s,combat,get}=waveTest();
 combat.convert={lightning:15};
 const local=get();
 const tool=await callTool('squire_review',{profile:p,squire:a.squire});
 assert.equal(tool.error,undefined);
 assert.deepEqual(tool.staff.rows[0].bellTrial,local.bellTrial);
 const ai=require('../ai.cjs').payload(p,a).旋风击侍从;
 assert.deepEqual(ai.节杖对照.rows[0].bellTrial,local.bellTrial);
 assert.doesNotMatch(JSON.stringify(ai),/敲 1 中|timeline|actionId/);
 s.observed={whirling:18,bell:18};s.candidates[0].observed={whirling:18,bell:7};
 combat.replay.log+='\n1700 击\n1800 击\n1900 击\n2000 击\n2100 钟 2 空';
 assert.match(get().bellTrial.cases[0].rows.at(-1).targets[0].unavailable,/并存/);
 combat.replay.log+='\n2200 敲 2';
 assert.match(get().bellTrial.cases[0].unavailable,/未确认/);
 p.skills[0].enabled=false;delete combat.replay;delete combat.bellStacks;
 assert.equal(get().bellTrial,null)
});

test('高频敲钟超过基础耐久后，按接触累积品质的两个边界都保留且标记未实测',()=>{
 const {combat,get}=waveTest();
 combat.replay.log=combat.replay.log.split('\n').slice(0,5).join('\n')+
  Array.from({length:19},(_,i)=>'\n'+(600+i*150)+' 敲 1 中').join('');
 const result=get();
 assert.equal(result.bellTrial.overLimit,true);assert.equal(result.needsCheck,true);
 assert.deepEqual(result.bellTrial.cases.map(c=>c.maxContacts),[9,19]);
 assert.equal(result.bellTrial.cases[1].variants,12);
 assert.match(result.bellTrial.scope,/封顶和不封顶/);
});

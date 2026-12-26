'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {callTool}=require('../mcp.cjs');
const t=require('../trade-live.cjs');
function args(){
 const p=require('../demo.js')();
 Object.assign(p,{role:'Knight',level:80,str:100,dex:120,int:100,res:[80,80,80,20],talents:{allocated:[]},
  skills:[{name:'召唤侍从',level:'18',count:2,supports:['旋风击','风雷钟'],
   linked:['旋风击','风雷钟'].map(name=>({name,level:17,support:false}))}]});
 p.gear.find(g=>g.slot==='Ring2').mods=['+23 智慧'];
 p.gear.find(g=>g.slot==='Belt').mods=[];
 const text=['物品类别: 节杖','稀有度: 稀有','匿名节杖','月光节杖','--------','物理伤害: 230-340','暴击率: 10.00%',
  '每秒攻击次数: 1.60','--------','需求: 等级 72, 115 敏捷, 46 智慧','--------','物品等级: 82','--------','攻击速度提高 15%'].join('\n');
 const squire={map:[80,80,80],caps:[75,75,75],staff:{current:text,panel:{str:100,dex:120,int:70},
  candidates:[{text:text.replace('230-340','320-450'),price:1,currency:'chaos'}]}};
 return {profile:p,strategy:{weaponSet:'1'},squire,joint:true,wallet:{chaos:4},
  items:['Ring2','Belt'].map((slot,i)=>({slot,mods:['+45 生命上限',...(i?['+13 智慧']:[])],price:1,currency:'chaos',req:'无需求'}))}
}
function proof(){
 return {武器组:1,模拟环境:{本体属性:{before:{gems:{Str:20,Dex:30,Int:90},supports:{Str:10,Dex:10,Int:80},
  owner:{Str:110,Dex:140,Int:120},code:'unusedPrivate'}}}}
}

test('联查导入后拆换、重排和换杖均保留同一条已验证宝石门槛',async()=>{
 const a=args(),{profile:p,squire,strategy,wallet}=a;
 const card={archive:{profile:p,hash:'demo'},lastPob:{key:'localProof',hash:'demo',data:proof()}};
 const input={phase:'plan',pobKey:'localProof',league:p.league,hash:'demo',squire,strategy,wallet,count:2};
 const plan=await t.live(card,input,()=>({searches:a.items.map(i=>({slot:i.slot,key:'life',min:35}))}));
 const batches=plan.queries.map((q,i)=>({queryId:'demo'+i,total:1,items:[{...a.items[i],id:'sample'+i}]}));
 const result=await t.live(card,{...input,phase:'choose',id:plan.id,batches},
  ()=>({decision:'两件互补',choices:[{id:0},{id:1}]}));
 assert.deepEqual(result.sequence.map(s=>s.slot),['Belt','Ring2']);
 a.items=result.items.map(({slot,mods,price,currency,req},ref)=>({slot,mods,price,currency,req,ref}));
 let checks=0;
 const report=await callTool('compare_kits',a,()=>{checks++;return require('../wegame-pob.cjs').checkedEvidence(card,input.pobKey)});
 assert.equal(report.error,undefined);
 assert.equal(report.summary.rejected['保留技能需求'],2);
 assert.equal(report.summary.passed,5);
 assert.equal(checks,2);
 assert.equal(report.pobNote,plan.pobNote);
 assert.match(report.pobNote,/智慧 90/);
 assert.doesNotMatch(JSON.stringify(report),/unusedPrivate|localProof/);
 assert.ok(report.samples.every(row=>row.sequence.every(step=>step.int>=90)));
 assert.deepEqual(report.samples.filter(row=>row.ids.length===2).map(row=>row.order.filter(k=>k!=='SquireWeapon')),
  [['Belt','Ring2'],['Belt','Ring2']])
});
test('联合试穿时负属性词缀不能被正数化后抵消宝石需求',async()=>{
 const a=args();
 a.items[0].mods.push('智慧 −3');
 const result=await callTool('compare_kits',a,proof);
 assert.equal(result.summary.passed,3);
 assert.equal(result.summary.rejected['保留技能需求'],4);
 assert.ok(result.samples.every(x=>!x.ids.includes(0)))
});
test('不匹配、禁用或不完整的引擎证据必须说明，未附加回调保留原有手填行为',async()=>{
 const a=args();
 const forged=await callTool('compare_kits',{...a,pobKey:'untrusted',checkEvidence:proof(),supports:{Int:190}});
 assert.ok(forged.error);
 const ordinary=await callTool('compare_kits',a);
 assert.equal(ordinary.pobNote,undefined);
 assert.equal(ordinary.summary.passed,7);
 for(const [data,reason] of [[{...proof(),武器组:2},/不一致/],[{武器组:1},/缺少完整/],
  [{武器组:1,模拟环境:{模拟关闭:['样例']}},/关闭/]]){
  const report=await callTool('compare_kits',a,()=>data);
  assert.match(report.pobNote,reason);
  assert.equal(report.summary.passed,7)
 }
 const old=proof();
 delete old.模拟环境.本体属性.before.gems;
 const legacy=await callTool('compare_kits',a,()=>old);
 assert.match(legacy.pobNote,/辅助.*智慧 80/);
 assert.equal(legacy.summary.passed,5)
});
test('常规批量试穿沿用内部验证，联查后票据若在重算时过期不返回结果',async()=>{
 const a=args();
 a.joint=false;
 const r=await callTool('compare_kits',a,proof);
 assert.equal(r.summary.passed,1);
 assert.match(r.pobNote,/智慧 90/);
 for(const joint of [true,false]){
  let checks=0;
  const expired=await callTool('compare_kits',{...a,joint},()=>{
   if(++checks===2)throw Object.assign(Error('private'),{publicMessage:'已失效'});
   return proof()
  });
  assert.deepEqual(expired,{error:'已失效'})
 }
});

test('联合试穿网页与顾问摘要复验相同组号，不信任外部传入的需求或已算结果',async()=>{
 const {fromWeb,digest}=require('../squire-joint.cjs');
 const {profile,items,wallet,strategy,squire}=args();
 const kit={items,wallet,requiresEvidence:true,proofGroup:1,pobNote:'跳过本轮属性检查',samples:[{paid:{chaos:0}}]};
 const input={kit,strategy,squire};
 const report=await fromWeb(profile,input,proof);
 assert.match(report.pobNote,/智慧 90/);assert.equal(report.proofGroup,1);
 assert.equal(report.summary.passed,5);
 assert.equal(digest(report).pobNote,report.pobNote);
 await assert.rejects(fromWeb(profile,input),/附加/);
 await assert.rejects(fromWeb(profile,input,()=>({...proof(),武器组:2})),/不一致/);
 kit.proofGroup=2;
 await assert.rejects(fromWeb(profile,input,proof),/不同/);
 assert.doesNotMatch(JSON.stringify(digest(report)),/跳过本轮|unusedPrivate/)
});

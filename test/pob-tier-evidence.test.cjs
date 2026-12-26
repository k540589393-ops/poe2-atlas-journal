'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const gear=require('../pob-gear.cjs'),tiers=require('../pob-tiers.cjs'),modern=require('../pob28.cjs');
const {research,assess}=require('../pob-research.cjs'),pob=require('../pob.cjs'),wegame=require('../wegame-pob.cjs');
const render=vm.runInNewContext(fs.readFileSync(require.resolve('../pob-ui.js'),'utf8')+'\ntierReadback');
const code=pob.example.replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><ItemSet id="1" weaponSet="1"></ItemSet></Items></PathOfBuilding2>');
const digest=([x,h])=>x===code&&h==='h'?'private-digest':'unknown';
function fixture(){
 const card={archive:{hash:'h',profile:require('../demo.js')()},importedCode:'private-digest',pobGroups:[{name:'电火花',enabled:true,index:1}]};
 const basket=(tier,price)=>({tier,paid:{chaos:price},items:[{slot:'Ring',base:'珠玉戒指',name:'不发送此稀有名',fingerprint:'a'.repeat(64),
  mods:['+30 智慧'],material:{counts:[0,0,0,0,1,0,0,0],ilvl:75,rarity:2,quality:0,corrupted:false}}]});
 const first=basket('低预算',1),second=basket('长期',3);
 first.alternatives=[second];
 gear.remember(card,first,'h');
 const input={group:1,weaponSet:1,available:0,hash:'h',settingsRevision:'r',experiment:{code,engineVersion:modern.current},
  targets:{life:1580},strategy:{target:'保持抗性并提高输出'},guide:{text:'优先满足生存需求。'},gearKeys:[first.gearKey,second.gearKey]};
 return {card,input}
}
function sample(n=0,upgrade=false,squire=false){
 const row=(enemy,i,cost)=>{
  const total=88-10*i,effective=Math.min(75,total);
  const hit=i*10+(enemy==='Boss'?70:100),amount={lightning:hit,physical:0,fire:0,cold:0,chaos:0};
  return {enemy,group:1,weaponSet:1,skillId:squire?'WhirlingAssaultPlayer':'SparkPlayer',squireGroup:squire,unsupported:squire,
   showAverage:false,dps:squire?null:hit*2,sheet:{FireResist:effective,Int:160},requirements:{Int:135},freeSpirit:0,
   pools:{FireResist:total,Life:1610,EnergyShield:90,TotalEHP:5800},maximumHit:{Fire:4400-800*i,Physical:1700},
   manaCost:cost,payable:70-10*i,enemyDefense:{base:{lightning:30},resist:{lightning:30-i},playerHit:{lightning:0.7+i/100}},
   playerHitStats:{kind:'spell',spell:{hitChance:100,enemyBlockChance:0,critChance:0}},
   playerHitDamage:{kind:'spell',averageDamage:hit,spell:{averageDamage:hit,averageHit:hit,normal:amount,critical:amount}}}
 };
 const stage=(i,cost)=>({map:row('None',i,cost),boss:row('Boss',i,cost)});
 return modern.annotate({before:stage(0,45),after:stage(n,upgrade?55:45),panelDifferences:{FireResist:5},steps:[],delta:{boss:{},map:{}},limits:''},
  {inputGroup:1,engineGroup:1,disabled:[],verifiedGrants:null})
}
const run=(card,keys,args,current)=>tiers.compare(card,keys,args,current,async (data,dir,p,g,ticket)=>
 sample(ticket?.tier==='低预算'?1:ticket?2:0,data.upgrade));
test('同一 EHP 下仍然逐套传递已核实的承伤、实际抗性、条件抗和本体伤害，不混用首档详情',async()=>{
 const {card,input}=fixture(),r=await run(card,input.gearKeys,{},()=>true);
 const proof=wegame.evidence(r,card.archive.profile),[retained,low,high]=proof.各档对照.rows;
 assert.equal(proof.各档对照.selected,1);
 assert.equal(low.boss.ehp,high.boss.ehp);
 assert.equal(low.boss.maximumHit.Fire,3600);assert.equal(high.boss.maximumHit.Fire,2800);
 assert.equal(low.totalResist.FireResist,78);assert.equal(low.sheet.FireResist,75);
 assert.equal(high.sheet.FireResist,68);assert.equal(high.totalResist.ColdResist,undefined);
 assert.equal(retained.boss.playerHitDamage.spell.byType.lightning,70);
 assert.equal(high.boss.playerHitDamage.spell.byType.lightning,90);
 assert.equal(high.map.playerHitDamage.spell.byType.lightning,120);
 assert.equal(high.boss.enemyDefense.resist.lightning,28);
 assert.equal(high.boss.playerHitStats.spell.critChance,0);
 assert.doesNotMatch(JSON.stringify(proof),/private-digest|PathOfBuilding2|不发送此稀有名|"normal"|gearKey/);
 const text=render(high,String).join('\n');
 assert.match(text,/首领单次最大承伤.*火 2800/);assert.match(text,/命中均伤 90/);
 assert.doesNotMatch(text,/战旗条件/);
 const c=sample(1,false,true),x={off:{effective:[64,73,71]},on:{effective:[75,75,75]}};
 c.audit28.banner={before:x,after:x};c.audit28.scenario=[{}, {remaining:-12}];
 const row=tiers.summary(c,c,null,0);
 assert.equal(row.banner,x);assert.equal(row.boss.playerHitDamage,undefined);assert.equal(row.boss.playerHitStats,undefined);
 assert.equal(row.boss.enemyDefense.playerHit,undefined);assert.equal(row.spiritScenario.remaining,-12);
 const s=render(row,String).join('\n');
 assert.match(s,/64 \/ 73 \/ 71 → 75 \/ 75 \/ 75/);assert.doesNotMatch(s,/本体命中|命中均伤/)
});
test('复核请求保留目标、原构筑和各档差异。仅次选缺魔也必须修正，未通过编号不交给模型',async t=>{
 const {card,input}=fixture();
 // Exercise both API prompt paths without reading a real build or engine.
 t.mock.method(modern,'directory',()=>{});t.mock.method(modern,'adapt',()=>{});
 let count=0;
 const result=await research(card,input,digest,{run,call:async(prompt,schema)=>{
  count++;
  assert.doesNotMatch(prompt,/private-digest|PathOfBuilding2|不发送此稀有名|gearKey/);
  for(const key of input.gearKeys)assert.ok(!prompt.includes(key));
  const parsed=JSON.parse(prompt.split('\n资料如下\n').at(-1));
  if(count>1){
   const first=(parsed.验算记录||parsed.验算)[0].simulation;
   assert.equal(first.before.boss.maximumHit.Fire,4400);assert.equal(first.before.boss.dps,140);
   assert.equal(first.before.life,1610);assert.equal(first.panelDifferences.FireResist,5);
   assert.equal(first.tiers[2].payable,50);assert.equal(first.tiers[2].manaCost,55);
   assert.equal(first.tiers[2].boss.playerHitDamage.spell.byType.lightning,90);
   assert.match(first.gaps.join('，'),/长期.*魔力池不足/);assert.equal(first.tiers[1].gaps.length,0)
  }
  if(count<3)return {upgrade:count===1,attributes:[],target:0,runes:[],lookup:[],reason:'试算',tradeoff:'核对技能消耗'};
  assert.deepEqual(schema.properties.pick.enum,[0,2]);assert.equal(parsed.规划依据.玩家设定目标.life,1580);
  assert.equal(parsed.规划依据.导入攻略.text,input.guide.text);assert.equal(parsed.规划依据.主技能组,'电火花');
  assert.equal(parsed.验算[1].simulation.tiers[2].paid.chaos,3);
  return {pick:2,reason:'一次魔耗可支付',tradeoff:'长期档火抗下降'}
 }});
 assert.equal(count,3);assert.equal(result.pick,2);assert.equal(result.upgrade,false);
 assert.match(result.attempts[0].gaps.join(' '),/长期.*不足/)
});
test('普通 AI 顾问收到服务器核验的各档结果，手填提示无法改写模拟值',async t=>{
 const {card,input}=fixture(),r=await run(card,input.gearKeys,{},()=>true);
 card.lastPob={hash:'h',key:'private-reference',tickets:input.gearKeys,data:wegame.evidence(r,card.archive.profile)};
 const local=require('../ai-settings.cjs');
 let seen;
 t.mock.method(local,'getSettings',()=>({mode:'responses',revision:'test'}));
 t.mock.method(local,'runAPI',async prompt=>{seen=prompt;throw Error('stop-after-local-capture')});
 const request={answers:{主技能:'灵体：混沌狂热者'},pobKey:card.lastPob.key,PoB2对照:'forged-proof',force:true};
 await require('../ai.cjs').advise(card.archive,request,__dirname,wegame.checkedEvidence(card,request.pobKey));
 assert.doesNotMatch(seen,/private-reference|forged-proof|private-digest|PathOfBuilding2|不发送此稀有名/);
 for(const key of input.gearKeys)assert.ok(!seen.includes(key));
 const proof=JSON.parse(seen.split('\n资料如下\n').at(-1)).PoB2对照;
 assert.equal(proof.标准首领.改后.魔耗可支付池,60);
 assert.equal(proof.标准首领.改后.总抗性.FireResist,78);
 assert.equal(proof.标准首领.改后.属性与生效抗性.FireResist,75);
 assert.equal(proof.各档对照.rows[2].boss.maximumHit.Fire,2800);
 assert.equal(proof.各档对照.rows[2].boss.playerHitDamage.spell.averageHit,90)
});
test('相同 DPS 与 EHP 不代表同一基准。承伤、敌人、暴击、构成或资源漂移均拒绝跨档比较',()=>{
 const base=sample();
 for(const change of [s=>s.maximumHit.Fire++,s=>s.enemyDefense.resist.lightning++,s=>s.playerHitStats.spell.critChance++,
  s=>s.playerHitDamage.spell.byType.lightning++,s=>s.payable--]){
  const other=sample();change(other.before.boss);
  assert.throws(()=>tiers.summary(other,base,null,0),/基准/)
 }
 const single=sample();
 single.equipped=1;single.changes={paid:{divine:2}};
 assert.deepEqual(assess(single).paid,{divine:2});
 for(const value of [undefined,null,45]){
  single.after.map.payable=value;
  assert.deepEqual(assess(single).gaps,[])
 }
 single.after.boss.payable=0;assert.match(assess(single).gaps.join(' '),/首领.*不足/);
 single.after.boss.triggerUnverified=true;assert.deepEqual(assess(single).gaps,[])
});
const installed=process.platform==='win32'&&wegame.ready()&&modern.available().versions.some(v=>v.version===modern.current&&v.installed);
test('真实 0.28 与国服转换器逐档比较两枚合成戒指，保留满抗溢出与增伤牺牲抗性的证据',{skip:!installed,timeout:120000},async()=>{
 const card={archive:{hash:'h'}};
 const basket=(tier,n,fire)=>({tier,paid:{chaos:n},items:[{slot:'Ring',base:'珠玉戒指',name:'试验 样例',fingerprint:'b'.repeat(64),
  mods:['施法速度提高 8%','+31 智慧','法术伤害提高 '+n+'%','火焰抗性 +'+fire+'%'],
  material:{counts:[0,0,1,0,3,0,0,0],ilvl:75,rarity:2,quality:0,corrupted:false}}]});
 const first=basket('低预算',12,30),second=basket('长期',28,5);
 first.alternatives=[second];gear.remember(card,first,'h');
 const xml=code.replace('<ItemSet id="1" weaponSet="1"></ItemSet>',
  '<Item id="1">\nRarity: RARE\nTest\nPearl Ring\nImplicits: 0\n+10 to Intelligence\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Ring 1" itemId="1"/></ItemSet>');
 const r=await tiers.compare(card,[first.gearKey,second.gearKey],{code:xml,engineVersion:modern.current,fire:125},()=>true);
 const [base,low,high]=r.tiers.rows;
 for(const row of [base,low,high])assert.ok(!row.error,row.error);
 assert.equal(low.sheet.FireResist,75);assert.equal(low.totalResist.FireResist,95);
 assert.equal(high.sheet.FireResist,70);assert.equal(high.totalResist.FireResist,70);
 assert.ok(high.boss.maximumHit.Fire<low.boss.maximumHit.Fire);
 assert.ok(high.boss.dps>low.boss.dps);
 assert.ok(high.boss.playerHitDamage.spell.byType.lightning>low.boss.playerHitDamage.spell.byType.lightning);
 const proof=wegame.evidence(r,{life:1002,es:0,mana:368});
 assert.equal(proof.标准首领.改后.总抗性.FireResist,95);
 assert.equal(proof.标准首领.改后.魔耗可支付池,low.payable);
 assert.equal(assess(r).tiers[2].boss.maximumHit.Fire,high.boss.maximumHit.Fire)
});

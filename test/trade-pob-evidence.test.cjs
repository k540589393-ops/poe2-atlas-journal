'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const demo=require('../demo.js'),{live}=require('../trade-live.cjs');
const key='privateProofId',settingsRevision='revision',hash='sample';
const input={settingsRevision,hash,phase:'plan',pobKey:key,league:'瓦尔克拉斯征服者',count:2,wallet:{chaos:3}};
const plan={why:'两件互补',searches:['Ring2','Belt'].map(slot=>({slot,key:'life',min:35}))};
const noAI=()=>assert.fail('无效组合或过期试算不能交给 AI');
function sample(){
 const profile=demo();
 // Ring2 supplies 26 of the character's 103 Int. Owner's overall requirement
 // includes old equipment. This older audit only identifies support costs.
 const before={supports:{Str:0,Dex:20,Int:100,secret:'privateInput'},owner:{Str:99,Dex:99,Int:999}};
 const env={模拟关闭:[],本体属性:{before,after:{supports:{Str:999,Dex:999,Int:999}}}};
 const data={武器组:1,模拟环境:env,原始码:'privateCode'};
 const card={archive:{profile,hash},lastPob:{key,hash,data}};
 return {card,profile,before,env,data}
}
function read(prompt){
 assert.doesNotMatch(prompt,/private|原始码|pobKey|fingerprint/);
 return JSON.parse(prompt.slice(prompt.indexOf('{"灵体升级参考"')))
}
async function start(card,extra={},inspect=()=>{}){
 return live(card,{...input,...extra},prompt=>{inspect(read(prompt));return plan})
}
function quotes(state,ring=0,belt=0,prefix='fresh'){
 return state.queries.map(({slot,currency},i)=>({queryId:'privateSearch'+i,total:1,
  items:[{id:prefix+'Listing'+i,currency,price:1,mods:['+40 生命上限','+'+(slot==='Belt'?belt:ring)+' 智慧'],fingerprint:'a'.repeat(64)}]}))
}
function choose(card,state,batches,fn=noAI){
 // The saved server plan must win over subsequent browser edits.
 return live(card,{phase:'choose',settingsRevision,hash,id:state.id,batches,pobKey:'other',evidence:false,supports:{Int:0}},fn)
}
function first(prompt){
 const f=read(prompt);
 return {decision:'试穿',choices:f.整套试算.samples[0].ids.map(id=>({id}))}
}
test('旧版同组辅助总需求逐项取最大并保护中间步骤，旧装备本体总需求只展示',async()=>{
 const {card,profile}=sample();
 profile.skills[0].req='智慧 70，敏捷 30';
 const inspect=f=>{
  assert.deepEqual(f.PoB2改前.辅助宝石总需求,{str:0,dex:20,int:100});
  assert.deepEqual(f.PoB2改前.本体总需求仅参考,{str:99,dex:99,int:999});
  assert.deepEqual(f.已识别需求,{str:0,dex:30,int:100});
  assert.equal(f.目标.int,100);
  assert.equal(f.天赋试算.int.低于当前装备技能要求,2);
  assert.equal(f.天赋试算.int.目标差额,2);
  assert.match(f.PoB2改前.说明,/仅核对第 1 武器组/)
 };
 const state=await start(card,{strategy:{weaponSet:'1'},points:{int:-1},supports:{Int:999}},inspect);
 assert.doesNotMatch(JSON.stringify(state),/private/);
 assert.match(state.pobNote,/智慧 100/);
 const result=await choose(card,state,quotes(state,0,28),prompt=>{inspect(read(prompt));return first(prompt)});
 assert.equal(result.after.int,100);
 assert.deepEqual(result.sequence.map(i=>i.slot),['Belt','Ring2'])
});
test('暴击时施放内的彗星需要 90 智慧，换戒剩 77 时须拦截，先换腰带补足 13 后通过',async()=>{
 const {card,profile,before,env}=sample();
 // Simulate a missing requirement line in the share. The retained trigger
 // skill's 90 Int must still come through the engine audit.
 profile.skills=[{name:'暴击时施放',req:'智慧 60',level:14,supports:['彗星'],
  linked:[{name:'彗星',level:14,support:false,req:''}]}];
 before.supports={Str:0,Dex:10,Int:50};
 before.gems={Str:0,Dex:10,Int:90,code:'privateCode'};
 env.本体属性.after.gems={Str:999,Dex:999,Int:999};
 const fail=await start(card,{gems:{Str:0,Dex:0,Int:0}});
 await assert.rejects(choose(card,fail,quotes(fail)),/PoB2 第 1 组本体宝石最高需求.*需要 90 智慧.*可用 77.*还缺 13 智慧/);
 const inspect=f=>{
  assert.deepEqual(f.PoB2改前.本体宝石最高需求,{str:0,dex:10,int:90});
  assert.deepEqual(f.PoB2改前.辅助宝石总需求,{str:0,dex:10,int:50});
  assert.equal(f.已识别需求.int,90);
  assert.equal(f.目标.int,90)
 };
 const state=await start(card,{},inspect);
 assert.match(state.pobNote,/主动.*辅助.*智慧 90/);
 const result=await choose(card,state,quotes(state,0,13),prompt=>{inspect(read(prompt));return first(prompt)});
 assert.equal(result.after.int,90);
 assert.deepEqual(result.sequence.map(i=>i.slot),['Belt','Ring2'])
});
test('改前宝石需求与辅助总需求分别校验，缺一项时保留另一项，逐属性取最大',async()=>{
 for(const [gems,supports,minimum] of [
  [{Str:10,Dex:20,Int:90},undefined,{str:10,dex:20,int:90}],
  [{Str:10,Dex:20,Int:90},{Str:20,Dex:10,Int:100},{str:20,dex:20,int:100}],
  [{Str:-1,Dex:20,Int:90},{Str:0,Dex:10,Int:85},{str:0,dex:10,int:85}]
 ]){
  const {card,before}=sample();
  Object.assign(before,{gems,supports});
  const state=await start(card,{},f=>assert.deepEqual(f.已识别需求,minimum));
  if(gems.Str<0)assert.match(state.pobNote,/主动宝石需求未由此次试算核实/);
  const result=await choose(card,state,quotes(state,minimum.int-77),first);
  assert.equal(result.after.int,minimum.int)
 }
});
test('保留辅助需求不足时拦截，拒绝浏览器改写，补查按剩余缺口分摊并复验',async()=>{
 const {card}=sample();
 const state=await start(card,{relax:true,模拟环境:{本体属性:{before:{supports:{Int:0}}}}});
 const {retry}=await choose(card,state,quotes(state));
 assert.deepEqual(retry.queries.map(q=>[q.key,q.min]),[['int',12],['int',12]]);
 const res=await choose(card,retry,quotes(retry,12,11,'retry'),first);
 assert.equal(res.after.int,100);
 assert.equal(res.lab.passed,1);
 const fail=await start(card);
 await assert.rejects(choose(card,fail,quotes(fail,12,10)),/PoB2 第 1 组辅助宝石总需求.*还缺 1 智慧/)
});
test('复核失效后的库存补查仍保留辅助需求，不允许低于原门槛的替代品',async()=>{
 const {card}=sample(),state=await start(card);
 const res=await choose(card,state,quotes(state,23),first);
 const checks=res.items.map(({listing,queryId,slot})=>({queryId,listing,checked:true,available:slot==='Belt',reason:slot==='Belt'?null:'gone'}));
 const recovery=await live(card,{phase:'recover',id:res.recovery,batches:[checks],settingsRevision,hash},noAI);
 assert.deepEqual(recovery.queries.map(q=>q.slot),['Ring2']);
 await assert.rejects(choose(card,recovery,quotes(recovery,22,0,'new')),/还缺 1 智慧/)
});
test('武器组自动只采纳已验证组，显式切组、关闭模拟、缺失或畸形证据不给出硬门槛',async()=>{
 const x=sample();
 x.profile.gear.push({...x.profile.gear.find(g=>g.slot==='Weapon'),slot:'Weapon2'});
 x.data.武器组=2;
 const auto=await start(x.card,{},f=>assert.equal(f.PoB2改前.武器组,2));
 assert.match(auto.pobNote,/自动选组.*仅核对第 2 武器组/);
 await assert.rejects(choose(x.card,auto,quotes(auto)),/还缺 23 智慧/);
 for(const alter of [
  x=>{x.data.武器组=2},x=>{x.data.武器组='1'},x=>{x.env.模拟关闭=['privateOff']},
  x=>{delete x.data.模拟环境},x=>{delete x.before.supports.Dex},
  x=>{x.before.supports.Int='100'},x=>{x.before.supports.Str=-1},x=>{x.before.supports.Dex=0.1}
 ]){
  const x=sample();alter(x);
  const state=await start(x.card,{strategy:{weaponSet:'1'}},f=>{
   assert.deepEqual(Object.keys(f.PoB2改前),['说明']);assert.equal(f.已识别需求.int,0)
  });
  assert.match(state.pobNote,/未采用/);
  assert.equal((await choose(x.card,state,quotes(state),first)).after.int,77)
 }
});
test('未附加或取消勾选不采纳任何辅助需求，浏览器提供的数值和伪造码不生效',async()=>{
 const {card,data}=sample();
 for(const extra of [{pobKey:undefined},{evidence:false,pobKey:key}]){
  const state=await start(card,{...extra,proof:data,supports:{Str:900,Dex:900,Int:900}},f=>assert.equal(f.PoB2改前,undefined));
  assert.equal(state.pobNote,undefined);
  assert.equal((await choose(card,state,quotes(state),first)).after.int,77)
 }
 await assert.rejects(live(card,{...input,pobKey:'wrong'},noAI),/PoB2 试算已失效/)
});
test('失效的引用、换档案、联查中的重算或报价凭据失效都必须中止',async()=>{
 const {card}=sample(),original=card.lastPob;
 await assert.rejects(live(card,input,()=>{card.lastPob=null;return plan}),/试算已失效/);
 card.lastPob={...original,hash:'changed'};
 await assert.rejects(live(card,input,noAI),/试算已失效/);
 card.lastPob={...original,tickets:['privateTicket']};
 await assert.rejects(live(card,input,noAI),/市集方案已过期/);
 card.lastPob=original;
 const begin=await start(card);
 card.lastPob={...original,key:'replaced'};
 await assert.rejects(choose(card,begin,quotes(begin,23)),/试算已失效/);
 card.lastPob=original;
 const next=await start(card);
 await assert.rejects(choose(card,next,quotes(next,23),prompt=>{card.lastPob=null;return first(prompt)}),/试算已失效/)
});
test('骑士侍从只保护本体的辅助需求，异界抗性及其他换装检查仍有效',async()=>{
 const {card,profile}=sample();
 profile.role='Knight';profile.talents={allocated:[]};
 profile.skills=[{name:'召唤侍从',level:'18',req:'',supports:['旋风击','风雷钟'],
  linked:['旋风击','风雷钟'].map(name=>({name,req:'',level:17,support:false}))}];
 for(const g of profile.gear)if(['Ring2','Belt'].includes(g.slot))g.mods=g.slot==='Ring2'?['+26 智慧']:[];
 const good=await start(card,{squire:{map:[80,80,80]}});
 const result=await choose(card,good,quotes(good,0,23),first);
 assert.deepEqual(result.sequence.map(i=>i.slot),['Belt','Ring2']);
 assert.equal(result.after.ice,80);
 const cold=await start(card,{squire:{map:[80,70,80]}});
 await assert.rejects(choose(card,cold,quotes(cold,0,23)),/元素抗性/);
 const int=await start(card,{squire:{map:[80,80,80]}});
 await assert.rejects(choose(card,int,quotes(int,0,22)),/还缺 1 智慧/)
});
test('网页勾选后只传本档案的试算键，旧报价类试算在新联查完成后清除',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 for(const [checked,quoted,same] of [[true,false,true],[true,true,true],[false,false,true],[true,false,false]]){
  const form={querySelector:()=>({})},status={},output={},requests=[];
  const sandbox=vm.createContext({
   $:id=>({'#liveForm':form,'#liveForm .gold':{},'#liveStatus':status,'#liveOutput':output})[id],
   document:{documentElement:{dataset:{atlasCn:'1',atlasQuote:'2'}}},
   FormData:class{constructor(){return Object.entries({quantity:'2',chaos:'3',...(checked?{evidence:'on'}:{})})}},
   identity:'demo',hash,saved:{},aiSettingsRevision:()=>settingsRevision,hasSync:true,aiSettingsUI:{mode:()=>'chat'},
   league:()=>input.league,guideInput:()=>null,dpsAdvice:()=>null,pointCounts:()=>null,
   crypto:require('node:crypto'),cleanText:String,stamp:()=>'',coachInput:()=>({pobKey:'untrusted',dialog:[]}),
   proof:{id:'demo',hash:same?hash:'old',key,quoted},post:async q=>{
    requests.push(q);
    return q.phase==='plan'?{id:'plan',queries:[],pobNote:q.pobKey?'已核对改前需求':''}:{items:[]}
   }
  });
  for(const file of ['../pob-ui.js','../trade-live.js'])vm.runInContext(fs.readFileSync(require.resolve(file),'utf8'),sandbox);
  vm.runInContext('linkedPob=proof;livePost=post;officialQuery=async()=>[];initLivePanel()',sandbox);
  form.oninput();
  await form.onsubmit({preventDefault(){}});
  assert.equal(requests.length,2,status.textContent);
  assert.equal(requests[0].pobKey,checked&&same?key:undefined);
  assert.ok(!('pobKey' in requests[1]));
  assert.equal(output.innerHTML.includes('已核对改前需求'),checked&&same);
  assert.equal(vm.runInContext('currentPobKey()',sandbox),same&&!quoted?key:undefined);
  assert.equal(vm.runInContext('liveState.key===liveKey()',sandbox),true)
 }
});

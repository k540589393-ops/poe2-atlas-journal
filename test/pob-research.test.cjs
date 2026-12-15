'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {research}=require('../pob-research.cjs'),pob=require('../pob.cjs');
const code=pob.example.replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><ItemSet id="1" weaponSet="1"></ItemSet></Items></PathOfBuilding2>');
const digest=([c,h])=>c===code&&h==='h'?'private-digest':'bad';
function fixture(){
 const profile=require('../demo.js')();
 const card={archive:{profile,hash:'h'},importedCode:'private-digest',pobGroups:[{name:'电火花',enabled:true,index:1}]};
 const input={group:1,weaponSet:1,available:0,hash:'h',settingsRevision:'r',experiment:{code,fire:12}};
 return {card,input}
}
const proposal=i=>({upgrade:i===1,attributes:[],target:0,runes:[],lookup:['穿透 III','穿透 III','未知技能'],reason:'方案 '+i,tradeoff:'手感待测'});
const final=pick=>({pick,reason:'按模拟收益选择',tradeoff:'留意资源'});
function fakeRun(card,keys,data){
 assert.equal(data.fire,12);
 const row={sheet:{Int:90},requirements:{Int:80},pools:{Life:1000,TotalEHP:2100},dps:1000,freeSpirit:5};
 const next={...row,freeSpirit:data.upgrade?-11:5,dps:data.upgrade?1400:1100};
 return {before:{map:row,boss:row},after:{map:next,boss:next},delta:{boss:{dpsPct:10},map:{dpsPct:10}},steps:[]}
}
test('要求模型读到 MCP 和 PoB2 证据再修订，禁止选择精魂不足的提案，最多三次调用',async()=>{
 const {card,input}=fixture();let turn=0;
 const result=await research(card,input,digest,{run:fakeRun,call:async(prompt,schema,r)=>{
  assert.doesNotMatch(prompt,/PathOfBuilding2|private-digest|SkillGemSpark/);
  assert.equal(r,'r');turn++;
  if(turn===1)return proposal(turn);
  assert.match(prompt,/Pierce_III/);assert.match(prompt,/精魂还缺 11/);
  if(turn===2)return proposal(turn);
  assert.deepEqual(schema.properties.pick.enum,[0,2]);
  return final(2)
 }});
 assert.equal(turn,3);assert.equal(result.pick,2);assert.equal(result.upgrade,false);
 assert.equal(result.attempts[0].freeSpirit,-11);assert.deepEqual(result.attempts[0].checks,['穿透 III'])
});
test('未获授权的输入、过期及修改后的构筑不能继续调用模型',async()=>{
 const {card,input}=fixture();
 const never=()=>assert.fail();
 for(const experiment of [{code:'wrong'},{code,arbitrary:23},{code,rewards:{unknown:1}}]){
  await assert.rejects(research(card,{...input,experiment},digest,{call:never,run:never}),/共同|构筑|奖励/)
 }
 let calls=0;
 await assert.rejects(research(card,input,digest,{call:async()=>{calls++;card.archive.hash='changed';return proposal(1)},run:never}),/变化/);
 assert.equal(calls,1)
});
test('保留现状与重复提案不会重复试算，无法通过核验时不调用决策模型',async()=>{
 const {card,input}=fixture();let runs=0,calls=0;
 const run=(...args)=>{runs++;return fakeRun(...args)};
 const kept=await research(card,input,digest,{run,call:async()=>++calls===3?final(0):proposal(2)});
 assert.equal(kept.keep,true);assert.equal(runs,1);assert.equal(calls,3);
 const no=await research(card,input,digest,{run,call:async()=>proposal(1)});
 assert.match(no.error,/未通过/);assert.equal(no.calls,2);
 let n=0;
 await assert.rejects(research(card,input,digest,{run,call:async()=>++n===3?final(1):proposal(n)}),/不合格/)
});
test('改动越界后只将本机验证提示交给第二次提案，服务故障不重试',async()=>{
 const {card,input}=fixture();let i=0;
 const result=await research(card,input,digest,{run:fakeRun,call:async prompt=>{
  if(++i===1)return {...proposal(i),target:9999999};
  if(i===2){assert.match(prompt,/超出可用路线/);return proposal(2)}
  return final(2)
 }});
 assert.equal(result.pick,2);let calls=0;
 await assert.rejects(research(card,input,digest,{call:async()=>{calls++;throw Object.assign(Error('service'),{publicMessage:'service'})}}),/service/);
 assert.equal(calls,1)
});

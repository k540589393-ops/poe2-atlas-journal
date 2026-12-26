'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const pob=require('../pob.cjs'),wegame=require('../wegame-pob.cjs');
const ui=require('node:fs').readFileSync(require.resolve('../pob-ui.js'),'utf8');
const pair=require('node:vm').runInNewContext(ui+'\npobDamagePair',{});
const render=r=>pair(r.before.map,r.after.map,r.delta.map,String,n=>Number.isFinite(n)?' '+n+'%':'');
const whirl='WhirlingAssaultPlayer',bell='TempestBellPlayer';
function sample({skillId=whirl,modern=true,group='',extra={},after={}}={}){
 const {request,changes}=pob.prepare({code:pob.example,upgrade:true,life:1});
 if(group)request.xml=request.xml.replace('<Gem ','<Gem '+group+'/><Gem ');
 const row=(enemy,n,add)=>({enemy,skillId,skill:skillId,tree:'1_0',group:1,weaponSet:1,pools:{Life:500,Mana:300,EnergyShield:0},
  unsupported:false,showAverage:true,averageDamage:n,dps:n,...extra,...add});
 const scene=(kind,n,add)=>({kind,map:row('None',n,add),boss:row('Boss',n,add)});
 const data={level:81,before:scene(null,80),checkpoints:[scene('upgrade',100)],after:scene('mods',120,after),upgrade:{from:17,to:18}};
 return pob.report({id:1,ok:true,result:data},request,changes,null,null,modern?{inputGroup:1}:null)
}
const proof=r=>wegame.evidence(r,{life:500,mana:300,es:0});
test('单次均伤与每秒伤害即使恰好相等也由回读口径决定，普通怪和首领分步独立',()=>{
 const r=sample();
 for(const k of ['map','boss']){
  assert.equal(r.before[k].dps,null);assert.equal(r.after[k].dps,null);
  assert.equal(r.delta[k].dpsPct,null);assert.equal(r.delta[k].averageDamagePct,50);
  assert.equal(r.steps[0][k].averageDamage,100);assert.equal(r.steps[0][k].averageDamagePct,25);
  assert.equal(r.steps[1][k].dpsPct,null);assert.equal(r.steps[1][k].showAverage,true);
 }
 assert.match(render(r),/单次平均伤害.*80.*120.*50%/);assert.doesNotMatch(render(r),/DPS/);
 assert.equal(proof(r).标准首领.改后.主技能理论DPS,null);
 assert.equal(proof(r).标准首领.改后.单次平均伤害,120);
 const dps=sample({skillId:'SparkPlayer',extra:{showAverage:false}});
 assert.equal(dps.after.map.averageDamage,undefined);assert.equal(dps.delta.boss.dpsPct,50);
 assert.match(render(dps),/主技能 DPS.*50%/);
 const mixed=sample({skillId:'TestPlayer',after:{showAverage:false}});
 assert.equal(mixed.delta.map.averageDamagePct,null);assert.equal(mixed.delta.map.dpsPct,null);
 assert.doesNotMatch(render(mixed),/%/)
});
test('风雷钟按落钟与震波区分，屏蔽使用放置冷却的 DPS 和跨段增幅',()=>{
 for(const [statSet,name] of [[2,'落钟冲击'],[3,'震波']]){
  const r=sample({skillId:bell,extra:{showAverage:false,statSet}});
  assert.equal(r.after.map.dps,null);assert.equal(r.before.boss.dps,null);
  assert.equal(r.steps[0].boss.statSet,statSet);assert.equal(r.delta.map.averageDamagePct,50);
  assert.ok(render(r).includes(name));assert.doesNotMatch(render(r),/DPS/);
  assert.equal(proof(r).普通怪.改前.风雷钟部位,name);assert.match(r.limits,/有效敲钟/)
 }
 const mixed=sample({skillId:bell,extra:{statSet:2},after:{statSet:3}});
 assert.equal(mixed.delta.boss.averageDamagePct,null);assert.equal(mixed.steps[1].map.averageDamagePct,null);
 assert.doesNotMatch(render(mixed),/%/)
});
test('旧版两项攻击、未核实口径、侍从与触发均不会进入画面、AI 和增幅',()=>{
 for(const options of [
  {modern:false},{modern:false,skillId:bell},{skillId:bell,extra:{statSet:1,showAverage:false}},
  {extra:{unsupported:true}},{extra:{squireGroup:true}},{extra:{triggered:true}},
  {group:'variantId="SquireCompanion"'},{group:'variantId="CastOnCriticalStrike"'},{group:'nameSpec="Cast on Freeze"'},
  {skillId:'SummonSpectrePlayer'},{extra:{showAverage:undefined}},{extra:{showAverage:'true'}},
  {extra:{unsupported:undefined}},{extra:{averageDamage:Infinity}},{extra:{averageDamage:'120'}},{extra:{averageDamage:0}}
 ]){
  const r=sample(options);
  for(const stage of [r.before,...r.steps,r.after])for(const row of [stage.boss,stage.map]){
   assert.equal(row.dps,null);assert.equal(row.averageDamage,undefined)
  }
  assert.equal(r.delta.map.dpsPct,null);assert.ok(r.delta.boss.averageDamagePct==null);
  assert.equal(render(r),'伤害未覆盖');assert.equal(proof(r).伤害已覆盖,false);
  assert.equal(proof(r).普通怪.改后.单次平均伤害,undefined)
 }
 const legacy=sample({skillId:'SparkPlayer',modern:false,extra:{showAverage:undefined}});
 assert.equal(legacy.after.map.dps,120);assert.equal(legacy.after.map.averageDamage,undefined)
});

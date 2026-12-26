'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const exp=require('../squire-expectation.cjs');
const targets=require('../squire-targets.cjs');
const {bellData}=require('../bell-data.cjs');
const {replay}=require('../bell-replay.cjs');

// Synthetic attack windows, never a saved combat log. A ready-only bell
// has 19 contacts here, so its capped and uncapped plans really differ.
function fixture(){
 const bell=bellData(18,20);
 const log=['0 击','100 击','200 击','300 击','500 钟 1 中',
  ...Array.from({length:19},(_,i)=>(650+150*i)+' 敲 1 中 '+['无','火','冰电','火电'][i%4])].join('\n');
 const combat={supports:{feeding:true,vorana:true,elemental:true},holyflame:{added:[58,109]},bell,
  wave:{elements:'火电',stacks:2,convert:{fire:17,cold:4}},replay:replay(bell,{log,durationMs:5000})};
 const enemies=exp.enemies({targetLevel:80,enemy:{armour:10000,fire:23,cold:21,lightning:38,chaos:13},enemyEvasion:173},80);
 const comparison={rows:['fixed','extra','observed'].map((mode,i)=>({mode,whirling:[18+i,18+2*i],bell:[18+i,18+2*i],index:{low:-1,high:2}}))};
 const estimate={ok:true,cases:[{scenes:['inside','outside','presenceOnly','bannerOnly'].map((key,i)=>({
  key,crit:[23+i,25+i],uses:[.4,.55]}))}]};
 const before={actor:{tree:{extraCold:12,extraChaos:8},combat,parameters:{recentSkills:2},
  staff:{targets:enemies},environment:{weights:[30,50,5,15]}},
  common:{mods:{minionDamage:101,allyDamage:28},banner:{attackDamageMore:11},allyRanges:{fire:[15,30]}},
  item:{precision:{accuracy:150,bannerAccuracy:235},basis:{ranges:{physical:[230,421],fire:[0,0],cold:[0,0],
   lightning:[10,240],chaos:[0,0],untyped:[]}}}};
 const after=structuredClone(before);
 after.item.precision={accuracy:201,bannerAccuracy:304};
 after.item.basis.ranges.physical=[299,532];
 after.common.mods.allyDamage=32;
 return {before,after,estimate,comparison}
}
function score({before,after,estimate,comparison},cache){
 const model=exp.compare(before,after,estimate,comparison,false,cache);
 const trial=exp.compareWindow(before,after,estimate,comparison,model,cache);
 return {model,trial}
}
test('批量计算保留原实现的命中门槛、三档技能等级、三种敌人和品质假设',()=>{
 const x=fixture(),copy=structuredClone(x),cache=exp.createCache();
 const {model,trial}=score(x,cache);
 // Snapshots captured from the original unbatched algorithm.
 assert.deepEqual(model.rows[0].targets[0].pace,[99.89853,106.35878]);
 assert.deepEqual(model.rows[0].targets[0].required,[34,35]);
 assert.deepEqual(model.rows[0].targets[0].attempts.wave,[45.17411,59.9719]);
 assert.deepEqual(trial.cases.map(c=>[c.variants,c.maxContacts]),[[2,9],[12,19]]);
 assert.deepEqual(trial.cases.map(c=>c.rows.map(r=>r.targets.map(t=>t.pct))),[
  [[[25.3845,29.25039],[27.1838,30.95203],[25.40525,29.63879]],
   [[32.68763,36.85775],[34.65692,38.75034],[32.92093,37.55148]],
   [[41.12312,45.63789],[43.30119,47.7594],[41.60893,46.69169]]],
  [[[25.77271,29.74035],[27.48127,31.32687],[25.70138,29.96741]],
   [[32.21593,36.42194],[34.04413,38.23385],[32.28635,36.98902]],
   [[39.14322,44.06824],[41.11328,46.09122],[39.38445,44.95991]]]
 ]);
 const n=cache.hits;
 assert.ok(n>0);
 assert.deepEqual(score(x,cache),{model,trial});
 assert.equal(cache.hits,n);
 assert.deepEqual(x,copy);
 assert.equal(exp.createCache().hits,0);
 assert.doesNotMatch(JSON.stringify({model,trial}),/packets|timeline|windows|memo/);
});
test('同一回放切换技能等级、天赋、目标、状态与站位后不复用过期结果',()=>{
 const seed=fixture(),cache=exp.createCache(),baseline=score(seed,cache);
 for(const change of [
  x=>{x.comparison.rows[0].bell[1]=23},x=>{x.comparison.rows[1].whirling[0]=25},
  x=>{x.after.actor.tree.extraCold=34},x=>{x.before.actor.tree.extraChaos=21},
  x=>{x.after.common.mods.minionDamage=157},x=>{x.before.common.allyRanges.fire=[27,82]},
  x=>{x.after.common.banner.attackDamageMore=17},x=>{x.after.actor.combat.holyflame.linkPct=37},
  x=>{x.before.actor.combat.wave.convert={chaos:97}},x=>{x.after.actor.combat.supports.elemental=false},
  x=>{x.before.actor.staff.targets[2].armour=0},x=>{x.before.actor.staff.targets[1].fire=-22},
  x=>{x.after.item.precision.bannerAccuracy=4},x=>{x.estimate.cases[0].scenes[2].crit[0]=88},
  x=>{x.before.actor.environment.weights=null},x=>{x.before.actor.environment.weights=[0,100,0,0]},
  x=>{x.before.actor.combat.bell.morePerHitPct=null;x.before.actor.combat.wave.stacks=0},
  x=>{x.after.item.precision={chance:0}},x=>{x.before.item.precision=null}
 ]){
  const x=structuredClone(seed);
  x.before.actor.combat.replay=seed.before.actor.combat.replay;
  change(x);
  const expected=score(x);
  assert.notDeepEqual(expected,baseline,String(change));
  assert.deepEqual(score(x,cache),expected,String(change))
 }
 assert.deepEqual(score(seed,cache),baseline)
});
test('新轨迹不会沿用旧品质计划，零命中、换组和未确认出手仍停算',()=>{
 const x=fixture(),cache=exp.createCache(),base=score(x,cache);
 const combat=x.before.actor.combat;
 for(const tail of ['换组','挥 #1']){
  combat.replay=replay(combat.bell,{log:'0 击\n100 '+tail,durationMs:2000});
  const result=score(x,cache);
  assert.ok(result.trial.unavailable);assert.deepEqual(result,score(x))
 }
 combat.replay=replay(combat.bell,{log:'0 击\n100 击',durationMs:2000});
 assert.notDeepEqual(score(x,cache).trial,base.trial);
 assert.deepEqual(score(x,cache),score(x))
});
test('绑定防御后按相同顺序分别取整，包括半点、暴击、未知元素和负抗',()=>{
 const enemy={armour:10000,fire:-50,cold:-50,lightning:-50,chaos:17};
 const ranges={physical:[144,191],fire:[1,1],cold:[0,0],lightning:[5,8],chaos:[13,27],untyped:[[1,3],[7,9]]};
 const options={chance:83,crit:13.5,multiplier:3.5};
 const bound=targets.bindExpected(ranges,enemy,options);
 for(const factor of [50,100,111,112.5,167.7,350,0,-1,NaN]){
  assert.deepEqual(bound(factor),targets.expected(ranges,factor,enemy,options));
  if(factor>0){
   assert.equal(bound(factor).normal,targets.hit(ranges,factor,enemy));
   assert.equal(bound(factor).critical,targets.hit(ranges,factor,enemy,3.5))
  }
 }
 assert.equal(targets.bindExpected(ranges,{...enemy,cold:0},options),null);
 assert.equal(targets.bindExpected(ranges,enemy,{...options,chance:140}),null)
});

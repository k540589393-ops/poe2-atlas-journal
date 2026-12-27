'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const graph=require('../passive-core.js');
const {passiveFacts}=require('../squire-passives.cjs');
const {config,review}=require('../squire-growth.cjs');

const route=id=>graph.route([],id,'Knight').path.map(x=>x.id);
const profile=id=>({role:'Knight',talents:{allocated:route(id)},gear:[],jewels:[]});
function examine(p,settings={},weights=null,set='1'){
 const tree=passiveFacts(p,set);
 const actor={set,tree,combat:{},growth:config(settings),environment:{weights}};
 return review(p,actor,{mods:tree.mods})
}
const list=x=>[...x.routes,...x.alternatives];
const ids=r=>r.nodes.map(n=>n.id);
const points=[4140,40783,44733,61490,27705,51048,50104,18923,30910];
const notable=[4725,49593,34493,65328,48565];

test('每条路线实际连通且费用逐点累计，禁止通过属性选择、特殊节点和回退重连',()=>{
 for(const id of points){
  const p=profile(id),old=structuredClone(p),x=examine(p,{available:6});
  assert.ok(x.selectedPath&&x.routes.length<=6&&x.alternatives.length<=6);
  for(const r of list(x)){
   const paid=p.talents.allocated.slice();
   assert.equal(r.points,r.nodes.length);
   assert.ok(r.points<=6);
   for(const step of r.nodes){
    const path=graph.route(paid,step.id,p.role),n=graph.lookup(step.id,p.role);
    assert.equal(path.points,1);assert.equal(path.reason,'');
    assert.ok(paid.includes(step.from));
    assert.ok(graph.neighbors(step.from,p.role).some(k=>k.id===step.id));
    assert.ok(['normal','notable'].includes(n.kind)&&!n.ascendancy&&!n.attribute&&!n.locked);
    paid.push(step.id)
   }
   const pre=passiveFacts(p,'1'),post=passiveFacts({...p,talents:{allocated:paid}},'1');
   assert.deepEqual(r.delta,{minionDamage:post.mods.minionDamage-pre.mods.minionDamage,allyDamage:post.mods.allyDamage-pre.mods.allyDamage});
   for(const key of ['allAttributes','presence','extraCold','extraChaos','reducedRequirements','banner'])
    assert.deepEqual(pre[key],post[key])
  }
  assert.deepEqual(p,old)
 }
});
test('秩序使者计入五点，替代路线会交换主备并只应用实际所选增伤',()=>{
 const p=profile(4140),auto=examine(p,{available:5});
 assert.deepEqual(auto.selectedPath,notable);
 assert.deepEqual(auto.delta,{minionDamage:60,allyDamage:0});
 assert.deepEqual(auto.routes.find(r=>r.points===5).notables,[48565]);
 const other=auto.alternatives.find(r=>r.points===5);
 const path=ids(other),chosen=examine(p,{available:5,path});
 assert.equal(chosen.selected,5);
 assert.deepEqual(chosen.selectedPath,path);
 assert.deepEqual(ids(chosen.routes.find(r=>r.points===5)),path);
 assert.deepEqual(chosen.delta,other.delta);
 assert.notDeepEqual(chosen.delta,auto.delta);
 assert.ok(chosen.alternatives.some(r=>ids(r).join()===notable.join()));
 assert.deepEqual(examine(p,{available:6,path:notable}).selectedPath,notable);
 assert.equal(examine(p).selectedPath,null);
 assert.equal(examine(p,{available:0}).selected,null)
});
test('召唤生命和复活速度只作付费过路，伤害在第四点生效，保留与范围大点不入选',()=>{
 const p=profile(40783);
 assert.equal(examine(p,{available:3}).selected,null);
 const x=examine(p,{available:6});
 assert.deepEqual(x.selectedPath,[15358,10320,14548,3443,63545,47155]);
 assert.deepEqual(x.routes[0].travel,[15358,10320,14548]);
 assert.equal(x.routes[0].delta.minionDamage,10);
 assert.equal(x.delta.minionDamage,30);
 const ally=examine(profile(61490),{available:6});
 assert.deepEqual(ally.selectedPath,[10305,45586]);
 assert.equal(ally.delta.allyDamage,24);
 assert.equal(ally.routes[1].outside,0);
 assert.equal(examine(profile(61490),{available:6},[0,0,50,50]).selected,null);
 for(const id of [61490,50104])for(const r of list(examine(profile(id))))
  assert.ok(!ids(r).some(k=>[14761,33240].includes(k)))
});
test('手选必须来自当前路线，拒绝点数不足、顺序错误、冲突、涂油与武器专精',()=>{
 const p=profile(4140),selection={available:6,path:notable};
 for(const path of [[],['4725'],[1,1],[0],[65536],[1,2,3,4,5,6,7]])
  assert.throws(()=>examine(p,{path,available:6}),e=>!!e.publicMessage);
 for(const available of [null,0,4])assert.throws(()=>examine(p,{available,path:notable}),/至少 5/);
 for(const path of [notable.slice().reverse(),[48565],[4140],[14761]])assert.throws(()=>examine(p,{available:6,path}),/路线/);
 for(const edit of [
  p=>p.gear.push({slot:'Amulet',mods:['配置 秩序使者']}),
  p=>p.gear.push({slot:'Amulet',mods:['Allocates Bringer of Order']}),
  p=>p.gear.push({slot:'Amulet',mods:['{enchant}Allocates Bringer of Order']}),
  p=>p.gear.push({slot:'Amulet',mods:['+10 力量\r\n配置 秩序使者 (enchant)']}),
  p=>p.jewels.push({radius:840,mods:['范围内的核心天赋同时提供力量提高 2%']}),
  p=>p.jewels.push({radius:500,mods:['范围内的天赋被替换']}),
  p=>{p.talents.set1=[4725]},p=>{p.talents.set2=['4725']},
  p=>{p.talents.set2=[4140]},p=>{p.talents.set1=p.talents.set2=[4140]},
  p=>{p.talents.names={48565:'其他天赋'}},p=>{p.talents.overrides={4725:{str:5}}},
  p=>{p.talents.allocated=[4140]},p=>{p.talents.stale=true},
  p=>{p.talents.version='0.5'},p=>{p.role='Witch'}
 ]){
  const next=structuredClone(p);edit(next);
  for(const set of ['1','2','auto'])assert.throws(()=>examine(next,selection,null,set),e=>!!e.publicMessage,String(edit));
  assert.ok(list(examine(next)).every(r=>!ids(r).includes(48565)),String(edit))
 }
});
test('已核对的英文涂油排除该节点，其他无关大点仍能选择',()=>{
 const p=profile(4140);
 p.gear.push({slot:'Amulet',mods:['Allocates '+graph.lookup(38972,'Knight').en]});
 assert.equal(passiveFacts(p,'1').anoints.length,1);
 assert.deepEqual(examine(p,{available:5}).selectedPath,notable)
});
test('未确认启用侍从时不自动套用或接受历史加点',()=>{
 const p=profile(4140),tree=passiveFacts(p,'1');
 const actor={set:'1',tree,combat:{active:false},growth:config({available:5}),environment:{weights:null}};
 const result=review(p,actor,{mods:tree.mods});
 assert.equal(result.delta,null);
 assert.equal(result.selectedPath,null);
 assert.match(result.reason,/召唤侍从/);
 actor.growth=config({available:5,path:notable});
 assert.throws(()=>review(p,actor,{mods:tree.mods}),/召唤侍从/)
});
test('同一位置的已知属性选择保留，冲突属性不能充当起点，剧情奖励不产生通路',()=>{
 const p=profile(30910);
 p.talents.overrides={51048:{dex:5}};
 p.talents.allocated.push(14354);
 assert.deepEqual(examine(p,{available:1}).selectedPath,[18519]);
 p.talents.overrides[51048].str=5;
 assert.equal(examine(p,{available:1}).selectedPath,null);
 for(const value of [{other:5},{dex:55},null]){
  p.talents.overrides[51048]=value;
  assert.match(examine(p,{available:1}).reason,/属性选择/)
 }
 p.talents={allocated:[14354,30910]};
 assert.equal(examine(p,{available:1}).selectedPath,null)
});

// Optional independent upstream check. Only a pinned disposable stage and
// synthetic XML are used. No saved characters, public APIs or live clients.
if(process.env.ATLAS_TEST_POB28)test('固定 PoB2 的骑士从九种起点逐点复核全部主备路线',{timeout:120000},()=>{
 const snapshot=require('../tools/pob28-snapshot.cjs');
 const {driver28}=require('../pob28-driver.cjs');
 const fs=require('node:fs'),path=require('node:path');
 snapshot.stage(process.env.ATLAS_TEST_POB28,dir=>{
  fs.writeFileSync(path.join(dir,'src/mcp_entry.lua'),driver28(snapshot.ready(),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua'))));
  const cases=[];
  for(const id of points){
   const p=profile(id);
   const xml='<PathOfBuilding2><Build level="80" targetVersion="0_1" mainSocketGroup="1"/>'+
    '<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="'+p.talents.allocated.join(',')+'"><Overrides></Overrides></Spec></Tree>'+
    '<Items activeItemSet="1" weaponSet="1"><Item id="1">Rarity: RARE\nSynthetic\nLunar Quarterstaff\nQuality: +0%\nItem Level: 82\nImplicits: 0\n+145 to Dexterity\n+150 to Intelligence\nAdds 100 to 100 Physical Damage</Item>'+
    '<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items><Skills><Skill enabled="true" mainActiveSkill="1">'+
    '<Gem nameSpec="Whirling Assault" gemId="Metadata/Items/Gems/SkillGemWhirlingAssault" variantId="WhirlingAssault" level="18" quality="0" enabled="true"/>'+
    '</Skill></Skills><Config activeConfigSet="1"><ConfigSet id="1"></ConfigSet></Config></PathOfBuilding2>';
   for(const r of list(examine(p,{available:6})))cases.push({id:cases.length+1,cmd:'atlas_compare',xml,level:80,
    baseline:[],probe:[],group:1,upgrade:false,mods:'',passives:{available:6,nodes:r.nodes.map(n=>({id:n.id}))}})
  }
  const child=require('node:child_process').spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{
   cwd:dir,input:cases.map(r=>JSON.stringify(r)).join('\n')+'\n',windowsHide:true,timeout:95000,encoding:'utf8',
   env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:16*1024*1024});
  assert.equal(child.error,undefined);assert.equal(child.status,0);
  const output=child.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.equal(output.length,cases.length);assert.ok(cases.length>=40);
  for(const [i,request] of cases.entries()){
   const result=output[i],used=result.result?.passives;
   assert.ok(result.ok&&result.id===request.id,'上游拒绝路线 '+request.id);
   assert.equal(used.usedAfter-used.usedBefore,request.passives.nodes.length);
   assert.deepEqual(used.nodes.map(n=>n.id),request.passives.nodes.map(n=>n.id))
  }
 })
});

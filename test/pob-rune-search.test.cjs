'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const runes=require('../pob-runes.cjs'),pob=require('../pob.cjs');
const {search,verify}=require('../pob-rune-search.cjs');
// Fixtures exercise the pure search without requiring installed game data.
const types=['Desert','Glacial','Storm'];
const option=(id,effect,req)=>({id,name:runes.names.get(id),effect,req});
const options=types.flatMap((name,i)=>['Lesser ','','Greater ','Perfect '].map((prefix,n)=>
 option(prefix+name+' Rune','+'+[10,14,18,22][n]+'% '+'火冰电'[i]+'抗',[0,15,30,50][n])));
const build=(...items)=>({options,sockets:items.flatMap(([slot,...orig])=>orig.map((from,i)=>({slot,index:i+1,from})))});
const base={level:81,weaponSet:1,caps:[75,75,75],total:[69,75,75]};
const run=(menu,x={})=>search(menu,{...base,...x});
test('用实际最大抗性配平。每档必须进一步减少总缺口，达到目标后不再多改孔',()=>{
 const menu=build(['BodyArmour','None','None','None'],['Gloves','None'],['Boots','None']);
 const r=run(menu,{total:[60,56,75],caps:[78,81,76]});
 assert.deepEqual(r.before.gaps,[18,25,1]);assert.equal(r.before.missing,44);
 assert.deepEqual(r.plans.map(x=>[x.changes,x.gain,x.complete]),[[1,22,false],[2,40,false],[3,43,false],[4,44,true]]);
 assert.deepEqual(r.plans.at(-1).after.effective,[78,81,76]);
 assert.deepEqual(r.plans.at(-1).runes.map(x=>x.to),['Greater Desert Rune','Glacial Rune','Glacial Rune','Lesser Storm Rune']);
 assert.equal(run(menu,{total:[75,76,99]}).plans.length,0);
 assert.equal(run(menu,{total:[0,0,0],maxChanges:2}).plans.length,2);
 const worst=build(...Object.keys(runes.slots).map(slot=>[slot,'None','None','None']));
 assert.equal(run(worst,{total:[-50,-50,-50]}).plans.at(-1).changes,6)
});
test('不读取用户传入的假孔、替换件、保护槽、第二武器组副手或未核实的同件孔位',()=>{
 const menu=build(['Helm','None'],['BodyArmour','None','None'],['Offhand','None'],['Gloves','None'],['Boots','None']);
 const x={locked:['Helm'],replacing:['Gloves'],blocked:[{slot:'BodyArmour',index:2},'Boots'],weaponSet:2,
  sockets:[{slot:'Boots',index:2,from:'None'}]};
 const result=run(menu,x);
 assert.equal(result.blocked.length,5);
 assert.deepEqual(result.plans[0].runes,[{slot:'BodyArmour',index:1,from:'None',to:'Lesser Desert Rune'}]);
 assert.equal(run({...menu,sockets:[]},x).plans.length,0);
 assert.equal(run(menu,{locked:'Helm'}).plans.length,0);
 const invalid=build(['BodyArmour','None','None']);
 invalid.sockets[1].index=1;
 assert.equal(run(invalid).plans.length,0);
 const unknown=build(['BodyArmour','None','Unknown Rune'],['Helm','None']);
 const safe=run(unknown);
 assert.equal(safe.blocked.length,2);assert.equal(safe.plans[0].runes[0].slot,'Helm');
 assert.equal(run(build(['BodyArmour','None','Greater Desert Rune']),{level:29}).plans.length,0)
});
test('拒绝未知词缀与不一致的读数，不拆属性、生命、魔力与防御符文',()=>{
 const special=[option('Iron Rune','16% 本件护甲、闪避和能量护盾提高',15),option('Mind Rune','+25 魔力上限',15),
  option('Body Rune','+45 生命上限',15),option('Robust Rune','+9 力量',15)];
 const menu=build(['BodyArmour','Iron Rune','Mind Rune'],['Helm','Body Rune'],['Boots','Robust Rune']);
 menu.options=[...options,...special];
 assert.equal(run(menu).plans.length,0);assert.equal(run(menu).blocked.length,4);
 const corrupt=build(['Boots','None','Desert Rune']);
 corrupt.options=options.map(o=>o.id==='Desert Rune'?{...o,effect:'+14% 火抗（条件）'}:o);
 assert.equal(run(corrupt).plans.length,0);
 const hole=build(['Boots','None']);
 for(const change of [{caps:undefined},{caps:[75,75,91]},{level:0},{maxChanges:7},{total:[70,75,null]},
  {total:[73,77,99],effective:[75,75,75]},{effective:null}]){
  assert.equal(run(hole,change).plans.length,0)
 }
});
test('同色用等级允许且足够的最低档，先用空孔，不把已镶嵌符文按全额净增',()=>{
 const menu=build(['Helm','None'],['BodyArmour','Glacial Rune']);
 for(const [level,gap,name,gain] of [[14,13,'Lesser Desert Rune',10],[15,14,'Desert Rune',14],
   [29,17,'Desert Rune',14],[30,17,'Greater Desert Rune',17],[50,20,'Perfect Desert Rune',20],[85,10,'Lesser Desert Rune',10]]){
  const r=run(menu,{level,total:[75-gap,94,75]});
  assert.equal(r.plans[0].runes[0].to,name);assert.equal(r.plans[0].gain,gain);assert.equal(r.plans[0].replaced,0)
 }
 const upgrade=run(build(['Helm','Desert Rune']),{total:[71,75,75]});
 assert.equal(upgrade.plans[0].gain,4);assert.equal(upgrade.plans[0].runes[0].to,'Greater Desert Rune');
 assert.match(upgrade.plans[0].warning,/暂时/);
 assert.deepEqual(upgrade.plans[0].labels[0],{slot:'Helm',index:1,from:'沙漠符文',to:'高级沙漠符文',fromEffect:'+14% 火抗',toEffect:'+18% 火抗',req:30});
 assert.equal(run(build(['Helm','Glacial Rune']),{total:[49,88,75]}).plans.length,0);
 assert.deepEqual(run(build(['Helm','Glacial Rune']),{total:[69,89,75]}).plans[0].after.total,[79,75,75])
});
test('有旗过量不能用于拆掉无旗抗性，开关两侧都需核实，已满和未满都不能倒退',()=>{
 const banner={total:[62,105,89],caps:[78,78,78],effective:[62,78,78],banner:true};
 const off={total:[42,85,69],caps:[75,75,75],effective:[42,75,69]};
 const single=build(['Helm','Glacial Rune']);
 assert.match(run(single,banner).reason,/战旗/);
 assert.equal(run(single,{...banner,off}).plans.length,0);
 assert.equal(run(single,{...banner,off:{...off,total:[42,70,69],effective:[42,70,69]}}).plans.length,0);
 const menu=build(['BodyArmour','Glacial Rune','Glacial Rune']);
 const plan=run(menu,{...banner,off}).plans.at(-1);
 assert.deepEqual(plan.runes.map(x=>x.to),['Greater Glacial Rune','Greater Desert Rune']);
 assert.deepEqual(plan.off.total,[60,75,69]);assert.deepEqual(plan.after.total,[80,95,89]);
 assert.equal(verify(plan,{...plan.after,banner:true,off:plan.off}).ok,true);
 for(const altered of [null,{...plan.off,total:[60,80,69]},{...plan.off,caps:[77,75,75]}]){
  assert.equal(verify(plan,{...plan.after,banner:true,off:altered}).ok,false)
 }
});
test('用同级两颗优先于同收益的完美加普通，允许先强化旧孔再挪出过量抗性',()=>{
 const two=run(build(['BodyArmour','None','None']),{total:[39,75,75]});
 assert.deepEqual(two.plans[1].runes.map(x=>x.to),['Greater Desert Rune','Greater Desert Rune']);
 const moved=run(build(['Helm','Lesser Glacial Rune'],['Gloves','Lesser Glacial Rune']),{total:[64,75,75]});
 const best=moved.plans.at(-1);
 assert.equal(best.changes,2);assert.equal(best.complete,true);
 assert.deepEqual(best.runes.map(x=>x.to),['Perfect Glacial Rune','Desert Rune']);
 assert.deepEqual(best.after.total,[78,77,75])
});
test('总抗、生效值、上限逐项核对，缺失、封顶掩盖的差异或变动上限都不能通过',()=>{
 const plan=run(build(['Boots','None'])).plans[0];
 const seen={caps:[75,75,75],total:[79,75,75],effective:[75,75,75]};
 assert.equal(verify(plan,seen).ok,true);
 for(const bad of [null,{}, {...seen,total:[78,75,75]}, {...seen,caps:[76,75,75],effective:[76,75,75]},
  {...seen,effective:undefined},{...seen,effective:[74,75,75]}])assert.equal(verify(plan,bad).ok,false)
});
test('按孔逐项穷举，独立核对排序压缩后的每档最大补抗收益',()=>{
 // A small, deterministic oracle has no knowledge of the search shortcuts.
 const stats=options.map(o=>({...o,color:'火冰电'.indexOf(o.effect.at(-2)),amount:parseInt(o.effect)}));
 let seed=934;
 const random=n=>(seed=seed*16807%2147483647)%n;
 for(let round=0;round<60;round++){
  const caps=[75,80,75],total=caps.map(c=>c+random(75)-45);
  const items=Array.from({length:3},()=>stats[random(16)]);
  const net=t=>t.map((n,i)=>Math.min(n,caps[i])),orig=net(total),best=[0,0,0,0];
  function visit(i,t,changes){
   if(i===items.length){
    const values=net(t);
    if(values.every((v,i)=>v>=orig[i]))best[changes]=Math.max(best[changes],values.reduce((n,v,i)=>n+v-orig[i],0));
    return
   }
   visit(i+1,t,changes);
   for(const o of stats){
    const old=items[i],next=t.slice();
    if(old===o)continue;
    if(old)next[old.color]-=old.amount;
    next[o.color]+=o.amount;
    visit(i+1,next,changes+1)
   }
  }
  visit(0,total,0);
  const expected=best.flatMap((n,i)=>i&&n>Math.max(...best.slice(0,i))?[[i,n]]:[]);
  const menu=build(['BodyArmour',...items.map(o=>o?.id||'None')]);
  assert.deepEqual(run(menu,{total,caps}).plans.map(p=>[p.changes,p.gain]),expected)
 }
});
const installed=process.platform==='win32'&&runes.catalogue(81).length===36&&require('../pob28.cjs').available().versions.some(x=>x.installed&&x.version==='0.28.0');
test('真实 PoB 0.28 在合成双孔胸甲上补火电，扣掉旧冰抗后仍达上限。孔位仅来自 inspect',{skip:!installed,timeout:90000},async()=>{
 // Synthetic stress modifiers isolate the overcap. They are not a market item.
 const code=pob.example.replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><Item id="1">\nRarity: RARE\nTest\nSilk Robe\nItem Level: 81\nSockets: S S\nRune: Glacial Rune\nRune: None\nImplicits: 1\n{enchant}{rune}+14% to Cold Resistance\n+128% to all Elemental Resistances\n+7% to Cold Resistance\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Body Armour" itemId="1"/></ItemSet></Items></PathOfBuilding2>');
 const source={role:{level:81},equipments:[{inventoryId:'BodyArmour',frameType:2,sockets:[{type:'rune'},{type:'rune'}],socketedItems:[{socket:0,typeLine:'冰川符文'}]}]};
 const actual=row=>({total:['Fire','Cold','Lightning'].map(k=>row.pools[k+'Resist']),effective:['Fire','Cold','Lightning'].map(k=>row.sheet[k+'Resist']),caps:[75,75,75]});
 const menu=runes.inspect(source,code);
 const first=await pob.compare28({code,life:1});
 const result=search(menu,{level:81,...actual(first.before.map)});
 const plan=result.plans.at(-1);
 const trial=await pob.compare28({code,runes:plan.runes});
 assert.deepEqual(result.before.total,[68,89,68]);assert.deepEqual(plan.after.total,[78,75,78]);
 assert.equal(plan.replaced,1);assert.equal(plan.complete,true);
 assert.deepEqual(trial.runes,runes.plan(plan.runes,menu));
 for(const row of [trial.after.map,trial.after.boss])assert.equal(verify(plan,actual(row)).ok,true)
});

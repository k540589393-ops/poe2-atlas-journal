'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const {report,has}=require('../squire.cjs');
const {attach,foundation}=require('../loadout.cjs');

// Invented equipment and panel for one knight. No stored character or market data.
const item=(slot,name,mods=[],extra={})=>({slot,name,base:name,kind:'',req:'',props:'',mods,runes:[],...extra});
const gem=(name,extra={})=>({name,level:17,quality:20,support:false,req:'',...extra});
const group=(name,linked,extra={})=>({name,level:'18',req:'',supports:linked.map(x=>x.name),linked,...extra});
function knight(){
 return {role:'骑士',league:'瓦尔克拉斯征服者',level:87,life:2100,es:100,mana:600,spirit:280,
  str:160,dex:120,int:120,res:[45,64,52,11],talents:{allocated:[4661,9863,15395,52006]},jewels:[],
  gear:[
   item('Weapon','测试权杖',['在场的友军造成的伤害提高 80%','在场的友军的攻击速度提高 13%',
    '在场的友军的所有元素抗性 +14%'],{kind:'权杖',props:'精魂 120',grants:['冰霜净化']}),
   item('Offhand','斯瓦林'),
   item('BodyArmour','溃灭之阵',['+60 精魂'],{grants:['不灭传承']}),
   item('Amulet','测试项链',['配置 庞大侍从']),
   item('Ring','测试原戒',['所有元素抗性 +12%','冰霜抗性上限 +1%','混沌抗性 +5%','+10 敏捷','+30 生命上限',
    '召唤生物的暴击率提高 20%','召唤生物的攻击和施法速度提高 9%']),
   item('Ring2','卡兰德之触',['映射另一枚戒指']),
   item('Belt','测试腰带',['冰霜抗性 +18%'])
  ],
  skills:[
   group('召唤侍从',[gem('旋风击',{req:'敏捷 220'}),gem('风雷钟'),
    ...['沃拉娜的围城','元素军械 II','狂噬 II'].map(name=>gem(name,{support:true}))]),
   group('不灭传承',[gem('战旗'),gem('抗争战旗'),gem('恐怖战旗',{req:'等级 72 · 敏捷 110'}),
    gem('强控',{support:true})],{req:'力量 230',grantedBy:'BodyArmour'}),
   group('冰霜净化',[],{grantedBy:'Weapon',req:'智慧 220'})
  ]}
}
const staff={weapon:{dps:800,aps:2,crit:10},maligaro:true,gloveCrit:25};
const ring={slot:'Ring',mods:['所有元素抗性 +18%','召唤生物的暴击率提高 32%','召唤生物的攻击和施法速度提高 10%']};
const belt={slot:'Belt',mods:['冰霜抗性 +18%','+10 敏捷']};
const neutral=[21,33,40],map=[77,79,90],caps=[77,79,77];
test('三旗两辅助对照只覆盖经过引擎验证的配置，不挪用到实测、精魂预算或其他品质',()=>{
 const p=knight(),g=p.skills[1];
 g.linked.forEach((x,i)=>Object.assign(x,{level:[6,12,17,1][i],quality:[20,20,null,null][i]}));
 g.linked.push(gem('开疆',{support:true,level:null,quality:null}));g.supports.push('开疆');
 const a=report(p).basis.spirit;
 assert.equal(a.reference.reserved,208);assert.deepEqual(a.reference.extra,[9,9,10]);
 assert.deepEqual(a.reference.unknownQuality,['不灭传承','恐怖战旗']);
 assert.equal(a.measured.on,null);assert.equal(a.sceptre.minimum,null);assert.equal(a.reference.delta,null);
 assert.equal(report(p,{squire:{freeSpirit:0,freeWithoutFlags:201}}).basis.spirit.reference.delta,-7);
 assert.equal(report(p,{squire:{disableFlags:true}}).basis.spirit.reference,null);
 for(const [q,n] of [[[0,0,0],210],[[20,20,20],207],[[5,15,5],209]]){
  q.forEach((v,i)=>g.linked[i].quality=v);
  assert.equal(report(p).basis.spirit.reference.reserved,n)
 }
 g.quality=20;assert.equal(report(p).basis.spirit.reference,null)
});

test('侍从整套 · 未校准分享值不重复扣剧情或加旗，区分本体上限和侍从抗性',()=>{
 const p=knight(),snapshot=structuredClone(p),r=report(p);
 assert.equal(has(p),true);
 assert.equal(r.set,'1');assert.equal(r.leader,true);
 assert.equal(r.resistance.confirmed,false);assert.equal(r.resistance.projected,null);
 assert.deepEqual(r.resistance.total,[45,64,52]);
 assert.deepEqual(r.resistance.caps,caps);
 assert.deepEqual(r.resistance.gap,[32,15,25]);
 assert.equal(r.chaosAfter,11);
 assert.equal(r.basis.spirit.formed,true);
 assert.equal(r.basis.spirit.flagBase,180);
 assert.equal(r.tree.giganticFollowing,true);
 assert.ok(r.skills.every(g=>g.seen));
 assert.ok(r.flags.every(g=>g.seen));
 assert.equal(r.output.estimate.ok,false);assert.equal(r.output.estimate.dps,null);
 assert.deepEqual(r.queries,[]);
 assert.deepEqual(p,snapshot)
});
test('侍从整套 · 三旗分别取整仅用于无旗估算，进图读数和实测上限优先',()=>{
 const p=knight();
 const e=report(p,{squire:{neutral}}).resistance;
 assert.equal(e.confirmed,false);
 assert.deepEqual(e.projected,[60,72,79]);
 assert.deepEqual(e.total,[60,72,79]);
 assert.deepEqual(e.neutralAfter,neutral);assert.equal(e.mapAfter,null);
 for(const squire of [{map},{neutral,map},{map,neutral,caps:[81,82,83]}]){
  const a=report(p,{squire}).resistance;
  assert.equal(a.confirmed,true);assert.equal(a.projected,null);
  assert.deepEqual(a.total,map);assert.deepEqual(a.mapAfter,map);
  assert.deepEqual(a.caps,squire.caps||caps);
  if(squire.caps)assert.equal(a.capConfirmed,true)
 }
 for(const squire of [{neutral:[10,20]},{map:[10,null,40]},{caps:[75,91,80]}])assert.throws(()=>report(p,{squire}))
});
test('侍从整套 · 关闭旗帜、过期天赋、缺胸甲或无权杖时停止对应的假设',()=>{
 const p=knight();
 const noFlags=report(p,{squire:{neutral,map,disableFlags:true,...staff}});
 assert.equal(noFlags.resistance.permanent,false);
 assert.deepEqual(noFlags.resistance.total,neutral);
 assert.equal(noFlags.resistance.projected,null);assert.equal(noFlags.resistance.extraMax,0);
 assert.deepEqual(noFlags.resistance.caps,[75,77,75]);
 assert.equal(noFlags.output.estimate.inside.before.speedInc,5+18+13);
 p.talents.stale=true;
 const stale=report(p,{squire:{neutral}});
 assert.equal(stale.leader,null);assert.equal(stale.resistance.projected,null);
 assert.deepEqual(stale.resistance.total,neutral);
 p.talents.stale=false;
 p.gear=p.gear.filter(x=>!['BodyArmour','Weapon','Offhand'].includes(x.slot));
 const missing=report(p,{squire:{neutral},wallet:{chaos:1}});
 assert.equal(missing.resistance.permanent,false);
 assert.equal(missing.basis.spirit.flagBase,0);
 assert.deepEqual(missing.resistance.total,neutral);
 assert.equal(missing.output.before.allyDamage,0);
 assert.ok(missing.queries.every(q=>!/^Weapon/.test(q.slot)));
 assert.ok(missing.notes.some(s=>s.includes('权杖')));
 p.skills[0].supports=['风雷钟'];
 assert.equal(has(p),false);assert.throws(()=>report(p))
});
test('侍从整套 · 复制原戒差额计两次，联换腰带补回旗帜敏捷，装备赋予和侍从内嵌不抬高本体门槛',()=>{
 const p=knight(),squire={map,neutral,caps,...staff};
 const single=report(p,{squire,trial:[ring]});
 assert.deepEqual(single.net,{fire:12,ice:12,light:12,chaos:-10,str:0,dex:-20,int:0,life:-60});
 assert.equal(single.attrs.dex,100);assert.equal(single.chaosAfter,1);
 assert.deepEqual(single.unmet,[{item:'恐怖战旗',key:'dex',missing:10}]);
 assert.deepEqual(single.resistance.caps,[77,77,77]);
 assert.deepEqual(single.resistance.neutralAfter,[33,45,52]);
 assert.deepEqual(single.resistance.mapAfter,[89,91,102]);
 const full=report(p,{squire,trial:[ring,belt]});
 assert.deepEqual(full.unmet,[]);assert.equal(full.attrs.dex,110);
 assert.equal(full.output.before.minionCrit,40);assert.equal(full.output.after.minionCrit,64);
 assert.equal(full.output.delta.minionSpeed,2);
 const out=full.output.estimate;
 assert.equal(out.ok,true);assert.equal(out.dps,null);
 assert.equal(out.inside.after.critChance,18.9);
 assert.equal(out.inside.after.damageInc,95);
 assert.equal(out.outside.after.damageInc,15);
 assert.ok(out.inside.gainPct>0&&out.outside.gainPct>0);
 p.skills.push(group('冰霜净化',[],{req:'智慧 130'}));
 assert.deepEqual(report(p,{squire,trial:[ring,belt]}).unmet,[{item:'冰霜净化',key:'int',missing:10}])
});
test('侍从整套 · 换权杖会重算旗帜，旧进图读数失效，不重复计友军抗性',()=>{
 const p=knight();
 const trial=[{slot:'Weapon',mods:['光环技能的强度提高 25%','在场的友军的所有元素抗性 +25%',
  '在场的友军造成的伤害提高 80%','在场的友军的攻击速度提高 13%']}];
 const r=report(p,{squire:{map,neutral,...staff},trial});
 assert.equal(r.resistance.confirmed,false);
 assert.equal(r.resistance.mapAfter,null);
 assert.deepEqual(r.resistance.projectionAfter,[69,81,88]);
 assert.deepEqual(r.resistance.total,[69,81,88]);
 assert.equal(r.output.estimate.outside.gainPct,0);
 assert.ok(r.output.estimate.inside.gainPct>0);
 const unknown=report(p,{squire:{map},trial});
 assert.equal(unknown.resistance.confirmed,false);
 assert.equal(unknown.resistance.mapAfter,null);assert.equal(unknown.resistance.projectionAfter,null)
});
test('侍从整套 · 只搜选定武器组和解锁部位，分币种传递预算，禁止试穿复制戒或重复部位',()=>{
 const p=knight();
 p.gear.push(item('Weapon2','换组权杖',['在场的友军造成的伤害提高 123%'],{kind:'权杖',req:'智慧 210'}));
 const strategy={weaponSet:'1',locked:['Belt'],budget:8},wallet={exalted:30,chaos:2,divine:3};
 const r=report(p,{strategy,wallet,squire:{map}});
 assert.equal(r.output.before.allyDamage,80);
 assert.deepEqual(r.unmet,[]);
 assert.deepEqual(new Set(r.queries.map(q=>q.slot)),new Set(['Ring','Weapon']));
 assert.deepEqual(new Set(r.queries.map(q=>q.currency)),new Set(Object.keys(wallet)));
 for(const q of r.queries){
  const data=JSON.parse(gunzipSync(Buffer.from(q.url.split('/').at(-1),'base64url')));
  assert.equal(q.price,q.currency==='exalted'?8:wallet[q.currency]);
  if(q.slot==='Weapon')assert.equal(data.filters.equipment_filters.filters.spirit.min,120)
 }
 for(const trial of [[belt],[ring,ring],[{...ring,slot:'Ring2'}],[{...ring,slot:'Weapon2'}],[{...ring,mods:['映射另一枚戒指']}]]){
  assert.throws(()=>report(p,{strategy,wallet,trial}))
 }
 const other=report(p,{strategy:{weaponSet:'2'},squire:{map}});
 assert.equal(other.output.before.allyDamage,123);
 assert.ok(other.unmet.some(x=>x.item==='换组权杖'))
});
test('WeGame 游戏字段 · 授予者仅认唯一来源，辅助与主动分开，重复旗帜不重复保留',()=>{
 const p=knight();
 const attrs=(label,value)=>({name:label,values:[[String(value)]]});
 const rawGear=p.gear.map(g=>({inventoryId:g.slot,name:g.name,grantedSkills:g.grants?.map(name=>attrs('技能','等级 18 '+name)),
  socketedItems:g.slot==='Weapon'?[{frameType:4,typeLine:'冰霜净化'},{frameType:5,typeLine:'雕像'}]:[]}));
 const rawSkills=p.skills.map(s=>({baseType:s.name,requirements:s.req,properties:[attrs('等级',18)],socketedItems:s.linked.map(x=>({
  baseType:x.name,support:x.support,requirements:x.req,properties:[attrs('等级',x.level),attrs('品质','+20%')]
 }))}));
 rawSkills[1].socketedItems.push(rawSkills[1].socketedItems[0]);
 p.skills.push(group('冰霜净化',[],{req:'智慧 130'}));
 rawSkills.push({baseType:'冰霜净化',inventoryId:'Skill',requirements:'智慧 130'});
 for(const g of p.skills)delete g.grantedBy;
 attach(p,rawGear,rawSkills,'[]',String,x=>x||'');
 const b=foundation(p,'1');
 assert.deepEqual(b.spirit.flags,['战旗','抗争战旗','恐怖战旗']);
 assert.equal(b.spirit.flagBase,180);
 assert.deepEqual(b.sources.find(g=>g.slot==='Weapon').runes,['雕像']);
 assert.equal(b.groups[1].linked[2].req,'等级 72 · 敏捷 110');
 assert.equal(b.groups[1].linked[2].quality,20);
 assert.equal(b.groups[1].linked[2].support,false);
 assert.equal(b.groups[2].source,'Weapon');assert.equal(b.groups[3].source,null);
 assert.equal(Object.values(b.counts).reduce((a,n)=>a+n,0),4)
});

test('国服环境 · 分支白名单、剧情不占天赋点、任务与权杖可还原精魂，基础不二次叠加',async()=>{
 const {readTalents}=require('../wegame-talents.cjs');
 const p=knight();
 const skills={30762:{name:'塔赫亚的敏捷文身',grantedDexterity:5},64768:{name:'正义女神',stats:['[Flask|药剂]的魔力回复提高 30%']},
  52660:{name:'篡改',stats:['+99 精魂']}};
 p.talents=await readTalents(async()=>({talent_tree:{hashes:[...p.talents.allocated,30762,64768,52660,46213,14354,55625,34570],skill_overrides:skills}}),{role_id:'mock'},'id');
 const a=report(p);
 assert.deepEqual(a.tree.campaign.sum,{dex:5,flaskMana:30,spirit:100,ice:10});
 assert.equal(a.tree.campaign.unresolved,1);
 assert.equal(a.tree.nodeCount,4);assert.deepEqual(a.tree.unknown,[]);
 assert.equal(a.basis.ledger.spiritKnown,p.spirit);
 assert.deepEqual(a.resistance.total,p.res.slice(0,3));
 assert.equal(a.attrs.dex,p.dex);
 const camp=require('../campaign.js');
 assert.equal(camp.facts([30762,27836],{30762:27836}).sum.dex,5);
 assert.deepEqual(camp.facts([30762,27836],{30762:24890}).sum,{});
 assert.equal(camp.match(64768,{name:'正义女神',stats:['无效']}),undefined)
});
test('国服环境 · 同快照独立试算，各面旗帜、穿戴门槛和四种覆盖场景',()=>{
 const p=knight();p.skills[0].linked[0].level=20;
 const input={squire:{...staff,neutral,environment:{penalty:5,maxPenalty:1,hit:1000,whirling:21,recent:2}}};
 const before=structuredClone(p),d=report(p,input),s=d.simulation;
 assert.deepEqual(s.stages[0].effective,[55,67,74]);
 assert.deepEqual(s.stages[0].taken,[450,330,260]);
 assert.equal(s.stages.length,5);assert.equal(s.attack.length,4);
 assert.deepEqual(s.stages.find(v=>v.id==='without:恐怖战旗').max,[74,76,74]);
 assert.deepEqual(s.stages.find(v=>v.id==='off').uncapped,[16,28,35]);
 assert.equal(s.skill.base,163);assert.equal(s.skill.projected,176);assert.equal(s.skill.morePct,40);
 assert.equal(s.attack[0].withLevelPct,7.98);
 assert.deepEqual(before,p);assert.deepEqual(report(p,input),d);
 const m=report(p,{squire:{map}});
 assert.equal(m.simulation.stages.length,1);assert.deepEqual(m.simulation.attack,[]);
 assert.throws(()=>report(p,{squire:{environment:{recent:3}}}));
 const swapped=report(p,{...input,trial:[{slot:'Weapon',mods:['光环强度提高 25%']}]});
 assert.equal(swapped.tree.banner.floorPerBannerTotal,48);
 assert.equal(swapped.resistance.purityAtRisk[0].base,39);
 assert.ok(swapped.simulation.stages.some(v=>v.id==='withoutPurity'))
});
test('国服环境 · 前置抗性上限、原戒映射与全属性增幅，只对固定变化取整一次',()=>{
 const p=knight();p.gear.push(item('Gloves','样品',['+1% 冰霜抗性上限 (rune)','+1% 元素抗性上限','在场的友军的闪电抗性上限 +5%']));
 p.gear.push(item('Weapon2','备用剑',[],{kind:'剑',req:'敏捷 600'}));
 p.talents.allocated.push(57047,8791,45278);
 const a=report(p,{trial:[{...ring,mods:[...ring.mods,'+10 力量'],req:'等级 90 · 力量 166'}]});
 assert.deepEqual(a.resistance.caps,[78,79,78]);
 assert.deepEqual(a.attrs,{str:181,dex:98,int:120});
 assert.equal(a.tree.companionStrength,181);
 assert.equal(a.tree.reducedRequirements,4);
 assert.deepEqual(a.unmet.map(x=>x.missing),[12,6,3]);
 assert.deepEqual(require('../squire.cjs').attributes(p,{str:-60},{rates:{str:19}}).str,p.str-72);
 assert.equal(report(p,{squire:{map,mapFromShare:true}}).resistance.confirmed,false);
 for(const [lv,more] of [[31,-39],[32,-28],[40,-20]]){
  p.skills[1].level=lv;assert.equal(report(p).tree.banner.more,more)
 }
});
test('AI 和多件联查共享骑士环境、门槛及属性取整，无旧单件补抗提示',()=>{
 const p={...require('../demo.js')(),...knight(),role:'Knight'};
 p.talents.allocated.push(57047);
 const t=require('../trade-live.cjs'),input={count:2,squire:{neutral:[51,51,51]},wallet:{divine:5},points:{str:1}};
 const d=require('../ai.cjs').payload(p,input);
 assert.deepEqual(d.装备试算.floor,d.已识别最低属性);
 assert.equal(d.已识别最低属性.dex,110);assert.equal(d.缺口.ice,undefined);assert.equal(d.备选.length,0);
 assert.equal(d.旋风击侍从.环境试算.stages[0].effective[1],79);
 const ctx=t.context(p,input);
 const qs=t.buildQueries(ctx,{searches:[{slot:'Ring',key:'life',min:20},{slot:'Belt',key:'life',min:20}]});
 const pool=t.candidates(ctx,qs,qs.map((q,i)=>({queryId:'mock',items:[{id:'synthetic_'+i,currency:'divine',price:1,mods:i?[...belt.mods,'+4 力量','+2 敏捷']:[...ring.mods,'+5 力量','混沌抗性 +5%','冰霜抗性上限 +1%']}]})));
 const result=t.verify(ctx,qs,pool,{decision:'合成测试',choices:[{id:0},{id:1}]});
 assert.equal(result.after.str,p.str+Math.floor(19*1.07));assert.deepEqual(result.sequence.at(-1).str,result.after.str);
 assert.equal(result.squire.simulation.stages[0].id,'current');assert.equal(result.sequence[0].slot,'Belt');
});

test('骑士 MCP 与网页同快照重放，任务分支按编号校验，隐藏分享与个人字段',()=>{
 const p={...require('../demo.js')(),...knight(),role:'Knight',hero:'private-knight',share:'private-link'};
 p.talents.allocated.push(64768);p.talents.rewards={64768:57480};
 p.skills.forEach(g=>g.count=g.linked.length);
 const squire={neutral,environment:{hit:900,penalty:11,whirling:19,recent:1},...staff};
 const {callTool}=require('../mcp.cjs');
 const data=callTool('squire_review',{profile:p,squire});
 assert.equal(data.error,undefined);
 assert.deepEqual(data.simulation,report(p,{squire}).simulation);
 assert.equal(data.tree.campaign.sum.flaskMana,30);
 assert.doesNotMatch(JSON.stringify(data),/private-knight|private-link/);
 assert.ok(callTool('squire_review',{profile:p,squire:{environment:{recent:3}}}).error)
});

test('实测抗性保护旧上限，未实测时不把旗帜估算当作可卸下的溢出，MCP 与网页复用同一口径',async()=>{
 const p={...require('../demo.js')(),...knight(),role:'Knight'};
 p.skills.forEach(g=>g.count=g.linked.length);
 const price={price:1,currency:'chaos'};
 const from=slot=>({...price,slot,mods:p.gear.find(g=>g.slot===slot).mods});
 const keep=from('Ring'),b=from('Belt'),without=re=>({...keep,mods:keep.mods.filter(m=>!re.test(m))});
 const second={...b,mods:[...b.mods,'+20 生命上限']};
 const a={profile:p,wallet:{chaos:2},items:[keep,without(/上限 \+1%/),without(/所有元素/),second]};
 const {callTool}=require('../mcp.cjs');
 const check=squire=>callTool('compare_kits',{...a,squire});
 const base={neutral:caps,environment:{penalty:60,weights:[50,30,15,5]}};
 const d=await check(base);
 assert.equal(d.summary.total,3);assert.equal(d.summary.passed,1);
 assert.deepEqual(d.summary.rejected,{'抗性上限':1,'战旗余量待实测':1});
 assert.equal(d.samples[0].confirmed,false);assert.equal(d.samples[0].coverage,null);
 assert.ok(d.samples[0].stress.every(v=>v>0));
 const measured={...base,...staff,map:[120,120,120]};
 const e=await check(measured);
 assert.equal(e.summary.passed,2);assert.deepEqual(e.summary.rejected,{'抗性上限':1});
 assert.equal(e.samples[1].coverage.weightedPct,0);
 assert.equal(e.samples[1].confirmed,true);
 assert.deepEqual(e.samples[1].after.fire,96);
 const manual=report(p,{squire:measured,trial:[a.items[1],second]});
 assert.deepEqual(manual.risk.capLoss,[0,2,0]);assert.ok(manual.simulation.cautions.some(x=>x.includes('抗性上限分别损失')));
 assert.throws(()=>report(p,{squire:{map,disableFlags:true}}),/未计旗帜/);
 assert.match((await check({environment:{weights:[40,20,10,10]}})).error,/100%/)
});

test('按实际站位比例过滤指数降低的方案，换回原环境可以独立重跑',async()=>{
 const p={...require('../demo.js')(),...knight(),role:'Knight'};
 p.skills.forEach(g=>g.count=g.linked.length);
 const items=['Belt','Ring'].map(slot=>({slot,mods:p.gear.find(g=>g.slot===slot).mods.slice(),currency:'chaos',price:1}));
 items[0].mods.push('召唤生物的伤害降低 10%','在场的友军造成的伤害提高 50%');
 const {callTool}=require('../mcp.cjs');
 const check=weights=>callTool('compare_kits',{profile:p,wallet:{chaos:2},items,squire:{...staff,map,environment:weights?{weights}:{}}});
 const all=await check();
 assert.equal(all.samples[0].coverage.weightedPct,null);
 assert.ok(all.samples[0].coverage.minPct<0&&all.samples[0].coverage.maxPct>0);
 const loss=await check([0,0,0,100]);assert.deepEqual(loss.summary.rejected,{'加权输出':1});
 const gain=await check([90,10,0,0]);assert.ok(gain.samples[0].coverage.weightedPct>0);
 assert.deepEqual(await check(),all)
});

test('按无旗预测对照有旗实测，偏差只对现装记录，手填品质不更改原快照',()=>{
 const p=knight(),baseline=report(p,{squire:{neutral}});
 const predicted=baseline.resistance.total;
 const actual=predicted.map((n,i)=>n+[1,-2,0][i]);
 const d=report(p,{squire:{neutral,map:actual,quality:12}});
 assert.deepEqual(d.calibration,{prediction:predicted,observed:actual,delta:[1,-2,0]});
 assert.deepEqual(d.resistance.total,actual);
 assert.equal(d.companion.qualitySource,'手动填写');
 assert.equal(d.companion.known.dex,baseline.companion.known.dex+12);
 assert.equal(report(p).companion.quality,null);
 assert.equal(report(p,{squire:{neutral,map:actual,mapFromShare:true}}).calibration.delta,null);
 assert.throws(()=>report(p,{squire:{quality:-1}}),/普通品质/);
 assert.deepEqual(require('../ai.cjs').payload({...require('../demo.js')(),...p},{squire:{neutral,map:actual}}).旋风击侍从.现装战旗校准,d.calibration)
});

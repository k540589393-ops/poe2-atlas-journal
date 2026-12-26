'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {passiveFacts}=require('../squire-passives.cjs');
const {compareSquireOutput}=require('../squire-output.cjs');
const sample=allocated=>({
 role:'Knight',str:310,talents:{allocated},gear:[{slot:'BodyArmour',name:'溃灭之阵',mods:[]}],
 skills:[{name:'不灭传承',level:'18',grantedBy:'BodyArmour',supports:['战旗','抗争战旗','恐怖战旗','强控']}]
});
test('只读国服预览天赋，普通召唤、伙伴与在场友军分开，条件或额外伤害不混算',()=>{
 const p=sample([95,1928,15395,28142,44684,10305,14761,27108,47088,52568,47853,31175,8791,32976,52006]);
 const r=passiveFacts(p,'1');
 assert.equal(r.version,'1.0.0 preview');
 assert.deepEqual(r.unknown,[]);
 assert.deepEqual([r.mentor,r.sturdyAlly,r.gemEnthusiast,r.companionStrength],[true,true,true,310]);
 assert.equal(r.presence,40);
 assert.equal(r.mods.minionDamage,25);
 assert.equal(r.mods.minionSpeed,13);
 assert.equal(r.mods.minionCritDamage,40);
 assert.equal(r.mods.minionCrit,0);
 assert.equal(r.mods.allyDamage,48);
 assert.equal(r.mods.allySpeed,6);
 assert.equal(r.extraCold,12);
 assert.equal(r.extraChaos,12);
 assert.match(r.mods.ignored.join(' '),/不可移动/);
 const out=compareSquireOutput({weapon:{dps:600,aps:1.5,crit:10},maligaro:true,before:{},after:r.mods});
 assert.equal(out.outside.after.damageInc,25);
 assert.equal(out.inside.after.damageInc,73);
 assert.equal(out.inside.after.critChance,12)
});
test('天赋重合只算一次，分武器组、涂油和本体装备，装备增伤交给换装计算',()=>{
 const p=sample([95,95,4661,9863,8791,14761]);
 p.talents.set1=[95,4661,9863,'8791'];
 p.talents.set2=[95,6623];
 p.gear.push({slot:'Amulet',mods:['配置 督军领袖']},
  {slot:'Weapon',mods:['光环技能的强度提高 25%','在场范围降低 40%','在场的友军造成的伤害提高 85%'],runes:['殉道者之雕像']},
  {slot:'Weapon2',mods:['在场范围提高 76%','光环技能的强度提高 11%']});
 const a=passiveFacts(p,1),b=passiveFacts(p,'2'),both=passiveFacts(p);
 assert.equal(a.set,'1');
 assert.equal(a.inspiringLeader,true);assert.equal(b.inspiringLeader,false);
 assert.equal(a.sturdyAlly,true);assert.equal(b.companionStrength,null);
 assert.equal(a.banner.increased,40);assert.equal(b.banner.increased,23);
 assert.equal(a.gearPresence,-40);assert.equal(b.gearPresence,76);
 assert.equal(both.gearPresence,0);assert.equal(both.banner.increased,0);
 assert.equal(both.inspiringLeader,false);
 for(const k of [a,b,both]){
  assert.equal(k.mods.minionDamage,10);assert.equal(k.mods.allyDamage,40);
  assert.deepEqual(k.anoints,['督军领袖']);
  assert.equal(k.contributions.filter(e=>e.id===14761&&e.key==='allyDamage').length,1)
 }
});
test('不灭传承按独立连接分别估算，领袖英姿全抗和恐怖战旗上限分开',()=>{
 const p=sample([4661,9863]);p.res=[10,15,20,0];
 p.skills[0].linked=[{name:'恐怖战旗',level:17},{name:'战旗',level:6}];
 p.skills.push({name:'马拉克斯战旗',level:20});
 const b=passiveFacts(p,'1').banner;
 assert.deepEqual(p.res,[10,15,20,0]);
 assert.deepEqual(b.linked,['战旗','抗争战旗','恐怖战旗']);
 assert.equal(b.treeIncreased,15);
 assert.equal(b.more,-52);
 assert.equal(b.areaMore,-43);
 assert.equal(b.multiplier,0.552);
 assert.equal(b.perBanner,13.8);
 assert.equal(b.conditionalResist,41.4);
 assert.equal(b.floorPerBannerTotal,39);
 assert.deepEqual(b.effects,{attackDamageMore:13.8,attackSpeed:13.8,accuracy:27.6,armourEvasionMore:16.56,movementSpeed:16.56,
  ailmentThresholdMore:33.12,maxEleRes:2.208,flaskChargesPerMinute:16.56});
 const one=sample([4661,6623,65439]);
 one.skills=[{name:'Enduring Legacy',level:'20(最高等级)',supports:['War Banner','战旗','马拉克斯战旗']}];
 const w=passiveFacts(one,1).banner;
 assert.equal(w.multiplier,0.62);assert.equal(w.conditionalResist,15.5);
 assert.equal(w.effects.maxEleRes,undefined);
 const noLeader=passiveFacts(sample([9863]),1);
 assert.equal(noLeader.banner.conditionalResist,0);
 assert.equal(noLeader.banner.effects.maxEleRes,2.208)
});
test('升华名称覆盖区分中英文选项，不重复施加默认效果，也不借别的节点套取领袖英姿',()=>{
 const p=sample([36189,52121,15395,9863]);
 p.talents.names={36189:'马拉克斯战旗领主',52121:'信仰圣战',15395:'领袖英姿',9863:'伊泽洛骑士'};
 const a=passiveFacts(p,1);
 assert.deepEqual(a.overrides.map(x=>[x.id,x.verified]),[[36189,true],[52121,true],[15395,false]]);
 assert.deepEqual(a.unknown,[15395]);
 assert.equal(a.mods.minionDamage,0);assert.equal(a.inspiringLeader,false);
 assert.equal(a.banner.increased,15);
 p.talents.names={36189:'Bannerlord of the Karui',52121:'Crusade of Justice'};
 const b=passiveFacts(p,'1');
 assert.deepEqual(b.overrides.map(x=>x.name),['卡鲁战旗领主','正义圣战']);
 assert.equal(b.mods.minionDamage,15);
 p.role='女巫';
 assert.deepEqual(passiveFacts(p,'1').unknown,[36189,52121,15395])
});
test('项链涂油可识别中文及英文，重复涂油不计两次，危及友军的光环选项显式标记',()=>{
 const p=sample([12964,4661]);
 p.gear.push({slot:'Amulet',mods:['配置 庞大侍从','Allocates Gigantic Following','配置 不存在的天赋']});
 const f=passiveFacts(p,1);
 assert.deepEqual(f.anoints,['庞大侍从']);
 assert.equal(f.giganticFollowing,true);
 assert.equal(f.banner.allies,false);
 assert.match(f.limits.join(' '),/仅供本体/);
 assert.match(f.limits.join(' '),/涂油未能/);
 const en=sample([]);
 en.gear.push({slot:'Amulet',mods:['Allocates Inspiring Leader']});
 assert.equal(passiveFacts(en,1).inspiringLeader,true)
});
test('天赋过期、版本不符和旗帜来源不明时不产生满抗承诺',()=>{
 for(const t of [null,{allocated:[4661,15395],stale:true},{allocated:[4661,15395],version:'0.5'}]){
  const r=passiveFacts({...sample([]),talents:t},1);
  assert.equal(r.stale,true);assert.equal(r.mods.minionDamage,0);assert.equal(r.inspiringLeader,null);
  assert.equal(r.banner.conditionalResist,null)
 }
 for(const change of [p=>p.gear=[],p=>p.skills.push(p.skills[0]),p=>p.skills[0].enabled=false,
  p=>p.skills[0].level='?',p=>p.skills[0].level=41,p=>p.skills[0].supports=['强控']]){
  const p=sample([4661]);change(p);
  const b=passiveFacts(p,1).banner;
  assert.equal(b.multiplier,null);assert.equal(b.conditionalResist,null);assert.deepEqual(b.effects,{})
 }
});

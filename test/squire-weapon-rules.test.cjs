'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {weaponRules}=require('../squire-weapon-rules.cjs');
const {squireAttributes}=require('../squire-attributes.cjs');
const skills=[{name:'旋风击',seen:true,level:18,quality:20},{name:'风雷钟',seen:true,level:18,quality:20}];
const companion=squireAttributes({level:73,str:800,skills:[{name:'召唤侍从',level:18,quality:20}]},{sturdyAlly:false});
const req={level:72,str:0,dex:115,int:46};
const panel={str:30,dex:115,int:46};
const run=options=>weaponRules({companion,req,skills,mods:['所有攻击技能等级 +3'],...options});

test('侍从低一级，角色等级恰好够用也不能代替侍从穿戴',()=>{
 const p={level:72,str:400,dex:250,int:240,skills:[]};
 const r=run({companion:squireAttributes(p,null),panel:{...panel,level:100}});
 assert.equal(r.level,71);assert.equal(r.wearable,false);
 assert.equal(r.short.level,1);
 assert.equal(run({companion:{level:71}}).wearable,false);
 assert.equal(run({panel}).wearable,true)
});
test('缺独立面板只列小计和差额，不能用武器自带属性或本体面板补缺',()=>{
 const enough=run(),low=run({req:{...req,dex:180}});
 assert.equal(enough.source,'subtotal');assert.equal(enough.wearable,null);
 assert.equal(low.short.dex,52);assert.equal(low.wearable,null);
 const lacking=run({panel:{...panel,dex:114},mods:['+100 敏捷']});
 assert.equal(lacking.source,'panel');assert.equal(lacking.wearable,false);
 assert.deepEqual(lacking.short,{level:0,str:0,dex:1,int:0});
 const partial=run({panel:{dex:115}});
 assert.equal(partial.available.int,null);assert.equal(partial.short.int,null);
 assert.equal(partial.wearable,null);assert.equal(run({panel,req:null}).wearable,null);
 assert.equal(run({panel,req:{...req,int:null}}).wearable,null)
});
test('兼容国服需求文本及节杖导入返回值，不以物品等级代替需求等级',()=>{
 const staff={levelReq:72,strReq:0,dexReq:115,intReq:46,mods:['所有近战技能等级 +5']};
 const original=structuredClone(staff);
 for(const r of [staff,'需求： 等级 72, 115 敏捷, 46 智慧','等级 72 · 敏捷 115 · 智慧 46']){
  assert.deepEqual(run({req:r}).needs,req)
 }
 assert.equal(run({req:'物品等级：82',panel}).wearable,null);
 assert.deepEqual(staff,original)
});
test('全攻击和全近战等级只推演两颗技能，不改变召唤技能或标记为已验证',()=>{
 const out=run({panel});
 assert.equal(out.verified,false);assert.equal(out.attackLevel,3);assert.equal(out.meleeLevel,0);
 const [w,b]=out.skills;
 assert.equal(w.level,18);assert.equal(w.projected,21);
 assert.deepEqual([w.base.attackPct,w.assumed.attackPct],[141,176]);
 assert.deepEqual([b.base.impactPct,b.assumed.impactPct],[352,440]);
 assert.deepEqual([b.base.shockwavePct,b.assumed.shockwavePct],[111,123]);
 assert.equal(w.assumed.stunMorePct,30);assert.equal(b.assumed.morePerHitPct,3);
 const melee=run({mods:['＋５ 所有近战技能等级 (fractured)','所有法术技能等级 +3']});
 assert.equal(melee.bonus,5);assert.equal(melee.attackLevel,0);
 assert.equal(melee.skills[1].projected,23);
 assert.equal(run({mods:['所有召唤生物技能等级 +3']}).bonus,0)
});
test('同组或条件词缀、未见有效技能时不叠加，不将越界等级截为 40',()=>{
 for(const mods of [['所有攻击技能等级 +3','所有近战技能等级 +4'],
  ['所有攻击技能等级 +3','所有攻击技能等级 +3'],['若你近期暴击，所有攻击技能等级 +3'],null]){
  const r=run({mods});
  assert.equal(r.bonus,null);assert.equal(r.skills[0].assumed,null);
  assert.equal(r.skills[1].projected,null)
 }
 const [w,b]=run({skills:[{name:'旋风击',seen:false,level:18},{name:'风雷钟',level:39}]}).skills;
 assert.equal(w.base,null);assert.equal(w.assumed,null);
 assert.equal(b.base.quality,null);assert.equal(b.base.morePerHitPct,null);
 assert.equal(b.projected,42);assert.equal(b.assumed,null);
 assert.equal(run({skills:[...skills,skills[1]]}).skills[1].base,null)
});
test('数值越界与无效结构用固定的公开错误，不回显导入内容',()=>{
 for(const input of [{req:{level:101}},{req:{str:-1}},{req:{int:1.1}},{panel:{dex:'示例'}},
  {panel:[]},{mods:'示例'},{mods:[1]},{skills:{}},{req:'示例'.repeat(151)}]){
  assert.throws(()=>run(input),e=>!!e.publicMessage&&!e.publicMessage.includes('示例'))
 }
});

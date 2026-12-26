'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto').webcrypto;
const {squireMarket}=require('../squire-market.cjs');
const {staffOffers}=require('../staff-offers.cjs');
const {parseStaff}=require('../staff-import.cjs');
const league='瓦尔克拉斯征服者';
function spec(currency='divine',variant='primary',squire){
 return squireMarket({league,level:82,weaponSet:'1',limits:{[currency]:10},squire})
  .find(s=>s.slot==='SquireWeapon'&&s.variant===variant)
}
const prior=()=>({id:'listed01',fingerprint:'a'.repeat(64),currency:'divine',price:4.5,
 name:'样例 织术者',base:'月光节杖',req:'等级 72 · 敏捷 115 · 智慧 46',
 props:'节杖 · 品质 +20% · 物理伤害 297-506 · 闪电伤害 10-262 · 暴击率 10.00% · 每秒攻击次数 1.75',
 mods:['物理伤害提高 18%','物理伤害提高 177%','攻击速度提高 25%','所有攻击技能等级 +3'],
 material:{counts:[0,1,0,0,2,1,0,0],quality:20,ilvl:82,rarity:2,corrupted:false},
 weapon:{lines:{physical:['297-506'],elemental:['10-262'],speed:['1.75']},listed:{dps:940.63,pdps:702.63,edps:238}}});
const batch=(...items)=>({queryId:'Q_001',total:items.length,inspected:items.length,items});
function rejected(item,query=spec()){
 const result=staffOffers(batch(item),query);
 assert.deepEqual(result.offers,[]);assert.equal(result.rejected.length,1);
 return result.rejected[0]
}

test('原国服扩展属性文本兼容三币种，面板已含品质与符文，Ctrl+C 可回读',()=>{
 for(const currency of ['divine','exalted','chaos']){
  const it={...prior(),currency},b=batch(it),before=structuredClone(b);
  const a=staffOffers(b,spec(currency));
  assert.deepEqual(b,before);assert.equal(a.total,1);assert.equal(a.inspected,1);
  assert.deepEqual(a.rejected,[]);
  const {text,...details}=a.offers[0];
  assert.deepEqual(details,{price:4.5,currency,listing:it.id,queryId:b.queryId,fingerprint:it.fingerprint});
  const p=parseStaff(text);
  assert.equal(p.dps,940.625);assert.equal(p.aps,1.75);assert.equal(p.crit,10);
  assert.deepEqual(p.lightning,[10,262]);assert.equal(p.sockets,null);
  assert.deepEqual(p.mods,['物理伤害提高 18% (rune)','物理伤害提高 177%','攻击速度提高 25%','所有攻击技能等级 +3 (crafted)']);
  assert.equal(p.levelReq,72);assert.equal(p.dexReq,115);assert.equal(p.intReq,46);
  assert.match(text,/品质: \+20%/);assert.match(text,/物品等级: 82/)
 }
});
test('新扩展按类型 12 和元素颜色取值，复用同一市场响应并原价复核，丢弃卖家信息',async()=>{
 const stat=(name,type,...values)=>({name,type,values});
 const item={name:'样例 织术者',baseType:'月光节杖',frameType:2,ilvl:82,
  properties:[stat('品质',6,['+20%',1]),stat('物理伤害',9,['297-506',1]),stat('元素伤害',10,['1-6',4],['2-5',5],['10-262',6]),
   stat('混沌伤害',11,['5-15',1]),stat('暴击几率',12,['10.00%',1]),stat('每秒攻击次数',13,['1.75',0])],
  extended:{pdps:702.63,edps:250.25,hashes:'hidden_raw'},sockets:[{},{}],
  requirements:[stat('等级',32,['72',0]),stat('敏捷',33,['115',0]),stat('智慧',34,['46',0])],
  runeMods:['物理伤害提高 18%','羁绊：护甲完全破坏效果提高 20%'],grantedSkills:[{name:'装备技能'}],
  explicitMods:[{description:'所有[Attack|攻击]技能等级 +3',hash:'hidden_mod'}]};
 const listing={price:{amount:4,currency:'divine'},account:{name:'hidden_seller'}};
 let handler;
 const sandbox={chrome:{runtime:{id:'journal',onMessage:{addListener:fn=>{handler=fn}}}},crypto,TextEncoder,AbortSignal,setTimeout:fn=>fn(),
  fetch:async(url,opts)=>({ok:true,status:200,json:async()=>opts.method?{id:'query_1',result:['listing001'],total:1}:
   {result:[{id:'listing001',item,listing}]}})};
 for(const script of ['weapon-panel','official'])vm.runInNewContext(fs.readFileSync(require.resolve('../trade-export/'+script+'.js'),'utf8'),sandbox);
 async function read(q){
  const r=await new Promise(resolve=>handler({type:'atlas-search-only',league,queries:[q]},{id:'journal'},resolve));
  await new Promise(resolve=>setImmediate(resolve));
  assert.doesNotMatch(JSON.stringify(r),/hidden_/);
  return JSON.parse(JSON.stringify(r.batches[0]))
 }
 const q=spec(),b=await read(q);
 assert.equal(b.items[0].material,undefined);
 assert.deepEqual(b.items[0].weapon.lines.crit,['10.00%']);
 const a=staffOffers(b,q);assert.deepEqual(a.rejected,[]);
 const o=a.offers[0],p=parseStaff(o.text);
 assert.deepEqual(p.fire,[1,6]);assert.deepEqual(p.cold,[2,5]);assert.deepEqual(p.lightning,[10,262]);
 assert.deepEqual(p.chaos,[5,15]);assert.equal(p.dps,970.375);
 assert.equal(p.sockets,2);assert.match(p.mods[0],/\(rune\)/);assert.equal(p.mods[2],'所有攻击技能等级 +3');
 assert.equal((await read({...o,recheck:true})).available,true);
 item.properties[4].values[0][0]='9.00%';
 assert.equal((await read({...o,recheck:true})).reason,'item')
});
test('逐项按当前值核验，拒绝不完整面板、低速、低暴击、少孔、等级不足及价格异常',()=>{
 for(const edit of [
  x=>x.weapon.lines.crit=['9.5%'],x=>x.props+=' · 暴击率 10%',
  x=>x.props=x.props.replace('10.00%','1 0.00%'),x=>x.weapon.listed.pdps='690',
  x=>x.props=x.props.replace('10.00%','8.99%'),x=>x.props='节杖',
  x=>{x.props='暴击率 10%';x.weapon.lines.speed=['1.59']},
  x=>{x.props='暴击率 10%';x.weapon.lines.physical=['200-400']},
  x=>{x.props='暴击率 10%';x.weapon.lines.elemental=['10-25']},
  x=>x.weapon.listed.edps=108,x=>x.weapon.listed.pdps=650,x=>x.weapon.sockets=1,
  x=>x.req='等级 82',x=>x.req='敏捷 115',x=>x.req='等级 72 · 智慧 ?',
  x=>x.req+=' · 力量 100 · 其他 ?',
  x=>x.base='月光权杖',x=>x.currency='chaos',x=>x.price=11,x=>x.price=0,x=>x.price=1.0001,
  x=>x.fingerprint='',x=>x.name='测试\n--------',x=>x.mods.push('秘密'),
  x=>x.mods[0]='物理伤害提高 18%\n所有攻击技能等级 +3',x=>x.weapon.unidentified=true
 ]){
  const i=prior();edit(i);rejected(i)
 }
 rejected(prior(),spec('divine','primary',{dex:114}));
 assert.equal(staffOffers(batch(prior()),spec('divine','primary',{dex:115})).offers.length,1)
});
test('攻击或近战等级按词缀来源单独校验，羁绊和部分词缀不拼接成 +3',()=>{
 const row=mods=>({...prior(),material:undefined,mods});
 for(const mods of [['所有攻击技能等级 +2','所有攻击技能等级 +1'],['羁绊：所有攻击技能等级 +3'],
  ['所有攻击技能等级 +3 (rune)'],['所有攻击技能等级 +3 (desecrated)'],['低血时所有攻击技能等级 +3'],
  ['所有攻击技能等级 +3，攻击速度降低 10%'],['所有法术技能等级 +3'],['所有近战技能等级 +3 (crafted)']]){
  rejected(row(mods));rejected(row(mods),spec('divine','fallback'))
 }
 const melee=row(['所有近战技能等级 +3 (desecrated)']);
 rejected(melee);
 const a=staffOffers(batch(melee),spec('divine','fallback'));
 assert.deepEqual(a.rejected,[]);assert.equal(parseStaff(a.offers[0].text).sockets,null);
 const weak=row(['所有攻击技能等级 +3 (fractured)']);
 weak.weapon.lines.elemental=undefined;weak.props='节杖 · 暴击率 9.0%';
 rejected(weak);assert.equal(staffOffers(batch(weak),spec('divine','fallback')).offers.length,1)
});
test('挂单转节杖原文保留特殊状态，旧扩展缺失的稀有度和孔数不推断为正常',()=>{
 for(const [key,value] of [['corrupted','corrupted'],['doubleCorrupted','corrupted'],['sanctified','sanctified'],['mirrored','mirrored']]){
  const i=prior();
  i.weapon[key]=true;i.material=undefined;
  const {offers,rejected}=staffOffers(batch(i),spec());
  assert.deepEqual(rejected,[]);
  const s=parseStaff(offers[0].text);
  assert.deepEqual(s.states,[value]);assert.equal(s.rarity,null);assert.equal(s.sockets,null);assert.equal(s.dps,940.625)
 }
 const i=prior();i.material.corrupted=true;
 const legacy=parseStaff(staffOffers(batch(i),spec()).offers[0].text);
 assert.deepEqual(legacy.states,['corrupted']);assert.equal(legacy.rarity,'稀有')
});
test('无效批次公开报错，单条不合格时仍保留其他挂单，不输出原始资料',()=>{
 const q=spec(),i=prior();
 for(const b of [undefined,[],{...batch(i),queryId:'../x'},batch(i,i),{...batch(i),inspected:17},{...batch(i),total:0},batch(null)]){
  assert.throws(()=>staffOffers(b,q),e=>!!e.publicMessage)
 }
 assert.throws(()=>staffOffers(batch(i),{...q,price:50}),e=>!!e.publicMessage);
 assert.deepEqual(staffOffers(batch(),q),{offers:[],rejected:[],total:0,inspected:0});
 const r=staffOffers(batch({...i,id:'bad0001',mods:['隐藏信息: secret']},i),q);
 assert.equal(r.offers.length,1);assert.equal(r.rejected.length,1);
 assert.doesNotMatch(JSON.stringify(r),/secret|bad0001/)
});

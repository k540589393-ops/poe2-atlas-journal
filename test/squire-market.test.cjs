'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const {squireMarket}=require('../squire-market.cjs');
const base={league:'瓦尔克拉斯征服者',level:82,weaponSet:'2',copySlot:'Ring2',gaps:[63,35,67],limits:{divine:50}};
const rows=(slot,override={})=>squireMarket({...base,...override}).filter(x=>x.slot===slot);
const stats=q=>Object.fromEntries(q.stats.flatMap(g=>g.filters.map(f=>[f.id,f.value.min])));
const category=q=>q.filters.type_filters.filters.category.option;

test('官方查询可逐条提交给扩展，链接解码与查询相同，三种通货独立限价，不带个人档案',()=>{
 const limits={exalted:30,chaos:2,divine:3};
 const result=squireMarket({...base,limits,locked:['SquireWeapon'],secret:'不得发布'});
 assert.equal(result.filter(r=>r.variant==='primary').length,9);
 assert.equal(result.filter(r=>r.variant==='fallback').length,9);
 for(const {query,url,price,currency} of result){
  assert.ok(url.startsWith('https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(base.league)+'/'));
  const actual=JSON.parse(gunzipSync(Buffer.from(url.split('/').at(-1),'base64url')));
  assert.deepEqual(actual,query);
  assert.equal(query.status.option,'securable');
  assert.ok(JSON.stringify(query).length<2500);
  assert.ok(!JSON.stringify(query).includes('不得发布'));
  assert.equal(price,limits[currency]);
  assert.deepEqual(query.filters.trade_filters.filters.price,{option:currency,max:price});
  assert.deepEqual(query.filters.req_filters.filters,{lvl:{max:82}})
 }
});
test('裂隙主搜与普通底材备选均要求召唤攻速、暴击率和任一短板抗性，支持破裂及亵渎',()=>{
 const [first,second]=rows('Ring');
 assert.equal(first.query.type,'裂隙戒指');
 assert.equal(second.query.type,undefined);
 for(const [row,crit,speed,res] of [[first,30,9,12],[second,25,8,8]]){
  const q=row.query;
  assert.equal(category(q),'accessory.ring');
  assert.equal(q.stats.length,3);
  for(const group of q.stats){
   assert.equal(group.type,'count');
   assert.equal(group.value.min,1)
  }
  for(const type of ['explicit','desecrated','fractured']){
   assert.equal(stats(q)[type+'.stat_491450213'],crit);
   assert.equal(stats(q)[type+'.stat_3091578504'],speed)
  }
  assert.deepEqual(q.stats[2].filters,['fire','cold','lightning'].map(k=>({id:'pseudo.pseudo_total_'+k+'_resistance',value:{min:res}})))
 }
 assert.equal(rows('Ring2').length,0);
 assert.equal(rows('Ring',{copySlot:'Ring'}).length,0);
 assert.equal(rows('Ring2',{copySlot:'Ring'}).length,2);
 assert.equal(rows('Ring2',{copySlot:''}).length,2);
});
test('已确认常驻三抗无缺口时主搜额外召唤伤害或力量，备选只保留召唤暴击攻速。未知抗性不按满抗处理',()=>{
 const [first,second]=rows('Ring',{gaps:[0,0,0]});
 const optional=first.query.stats.at(-1);
 assert.equal(optional.type,'count');
 assert.equal(optional.value.min,1);
 assert.equal(stats(first.query)['explicit.stat_1589917703'],20);
 assert.equal(stats(first.query)['pseudo.pseudo_total_strength'],20);
 assert.equal(second.query.stats.length,2);
 assert.equal(stats(second.query)['explicit.stat_491450213'],25);
 assert.equal(stats(second.query)['explicit.stat_3091578504'],8);
 const [missing]=rows('Ring',{gaps:[0,null,0]});
 assert.equal(missing.query.stats.length,2);
 assert.match(missing.detail,/抗性未完整确认/)
});
test('腰带只承担分摊后剩余的常驻抗性，缺货后保留生命和部分抗性，不搜索锁定槽',()=>{
 const [first,second]=rows('Belt');
 assert.equal(category(first.query),'accessory.belt');
 assert.deepEqual(stats(first.query),{'explicit.stat_3299347043':90,'pseudo.pseudo_total_fire_resistance':39,
  'pseudo.pseudo_total_cold_resistance':11,'pseudo.pseudo_total_lightning_resistance':43});
 assert.equal(stats(second.query)['explicit.stat_3299347043'],65);
 assert.equal(second.query.stats[1].value.min,2);
 assert.equal(stats(rows('Belt',{locked:['Ring']})[0].query)['pseudo.pseudo_total_cold_resistance'],35);
 assert.equal(stats(rows('Belt',{copySlot:'',locked:['Ring']})[0].query)['pseudo.pseudo_total_cold_resistance'],23);
 assert.deepEqual(stats(rows('Belt',{gaps:[0,0,0]})[1].query),{'explicit.stat_3299347043':65});
 assert.deepEqual(squireMarket({...base,locked:['Ring','Belt','Weapon2','SquireWeapon']}),[])
});
test('本体权杖要求在场范围、暴击和物理或电点伤，攻速备选不放弃硬性精魂和友军伤害',()=>{
 const [{query:a},{query:b}]=rows('Weapon2',{spiritMin:115});
 for(const q of [a,b]){
  assert.equal(category(q),'weapon.sceptre');
  assert.equal(q.filters.equipment_filters.filters.spirit.min,115);
  assert.equal(stats(q)['explicit.stat_1798257884'],85);
  assert.ok(!Object.keys(stats(q)).some(k=>k.startsWith('augment.')))
 }
 assert.equal(stats(a)['explicit.stat_101878827'],55);
 assert.equal(stats(a)['explicit.stat_1250712710'],15);
 const hit=a.stats.at(-1);
 assert.equal(hit.value.min,1);
 assert.ok([1574590649,2854751904].every(id=>hit.filters.some(f=>f.id==='explicit.stat_'+id)));
 assert.equal(stats(b)['desecrated.stat_1998951374'],14);
 assert.equal(rows('Weapon').length,0);
 assert.equal(rows('Weapon',{weaponSet:'1'}).length,2);
 assert.equal(rows('Weapon',{weaponSet:'auto'}).length,0)
});
test('侍从节杖要求非绑定双孔与 +3，两档用侍从自身属性，缺属性不捏造',()=>{
 for(const {query:q} of rows('SquireWeapon',{squire:{level:90,int:0,dex:131}})){
  assert.equal(category(q),'weapon.warstaff');
  assert.deepEqual(q.filters.req_filters.filters,{lvl:{max:81},int:{max:0},dex:{max:131}});
  const eq=q.filters.equipment_filters.filters;
  assert.equal(eq.rune_sockets.min,2);
  assert.equal(eq.total_augment_sockets,undefined);
  assert.ok(eq.pdps.min>=600&&eq.crit.min>=8&&eq.aps.min>=1.5);
  assert.equal(stats(q)['explicit.stat_3035140377'],3)
 }
 assert.deepEqual(rows('SquireWeapon')[0].query.filters.req_filters.filters,{lvl:{max:81}});
 assert.equal(rows('SquireWeapon',{squire:{level:70}})[0].query.filters.req_filters.filters.lvl.max,70);
 assert.equal(rows('SquireWeapon',{level:1}).length,0)
});
test('零预算停查，禁止异区服拼接和不合法预算，实际提交上限与扩展相同',()=>{
 assert.deepEqual(squireMarket({...base,limits:{divine:0,chaos:0,exalted:0}}),[]);
 assert.throws(()=>squireMarket({...base,league:'永久/abc'}),/区服/);
 assert.throws(()=>squireMarket({...base,copySlot:'Belt'}),/位置/);
 assert.throws(()=>squireMarket({...base,limits:{divine:-1}}),/上限/);
 const row=rows('Ring',{limits:{exalted:5000}})[0];
 assert.equal(row.price,999);
 assert.equal(row.query.filters.trade_filters.filters.price.max,999)
});

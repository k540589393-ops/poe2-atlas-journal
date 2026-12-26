'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {projectJewels,jewelFacts}=require('../squire-jewels.cjs');

// Synthetic fixtures in the shape of WeGame GetJewels. No account data.
function sample(slot,...mods){
 return {socket_id:'PassiveJewel_'+slot,socket_name:'珠宝插槽'+slot,role_id:'private-role',
  jewel:{name:'蓝宝石',display_name:'星光之眼',icon:'https://example.org/private-icon',id:'private-id',
   mod_descriptions:mods.map(value=>({type:0,private:'private-data',values:[value]}))}}
}
test('按插槽编号稳定排序，读取词缀显示文本，去除账号、图标、内部键及未识别字段',()=>{
 const raw=[sample(7,'获得 [AffinityGreater::1|高阶生机亲和]'),sample(3,'[Minion|召唤生物]的暴击率提高 9%')];
 const jewels=projectJewels(JSON.stringify(raw));
 assert.deepEqual(jewels,[
  {slot:3,name:'星光之眼',base:'蓝宝石',mods:['召唤生物的暴击率提高 9%']},
  {slot:7,name:'星光之眼',base:'蓝宝石',mods:['获得 高阶生机亲和']}
 ]);
 assert.deepEqual(jewels,projectJewels(raw.reverse()));
 const f=jewelFacts({jewels});
 assert.equal(f.known,true);
 assert.deepEqual(f.items.map(x=>x.tags),[['召唤'],['亲和']]);
 assert.ok(f.notes.some(s=>s.includes('亲和')));
 assert.ok(!JSON.stringify(f).includes('private'))
});
test('区域内的属性或抗性上限仅作条件证据，不能从单颗珠宝本身推断覆盖数量和总收益',()=>{
 const a=sample(5,'范围内的核心天赋同时提供 [Strength|力量]提高 2%','范围内的核心天赋同时提供 +1%[MaximumResistances|冰霜抗性上限]');
 const p={res:[63,70,35,0],str:120,jewels:projectJewels([a])};
 const old=structuredClone(p),f=jewelFacts(p);
 assert.deepEqual(p,old);
 assert.equal(f.items[0].area,true);
 assert.deepEqual(f.items[0].tags,['抗性上限','属性']);
 assert.equal(f.maxRes,null);
 assert.equal(f.strengthPct,null);
 assert.ok(f.notes.some(s=>s.includes('不直接叠加')))
});
test('保留多行词缀，标签仅来自实际文字，不给角色加算召唤或光环属性',()=>{
 const a=sample(1,'光环技能的幅度提高 2%');
 a.jewel.mod_descriptions[0].values.push('你的侍从在场时，战旗的范围提高 5%');
 const f=jewelFacts({jewels:projectJewels([a])});
 assert.equal(f.items[0].mods.length,2);
 assert.deepEqual(f.items[0].tags,['光环','侍从','在场','战旗']);
 assert.equal(f.items[0].area,false);
 assert.deepEqual(f.notes,[])
});
test('未读取、畸形、超量及重复插槽不视为已确认空仓，合法空数组独立表示',()=>{
 const a=sample(1);
 for(const raw of [null,undefined,'','{',{},[a,a],Array.from({length:129},(_,i)=>sample(i+1)),[sample(-1)],[sample(65536)],
  [{...a,socket_id:'private-account'}],[{...a,jewel:{name:'宝钻',mod_descriptions:[null]}}],[sample(1,...Array(25).fill('生命提高 1%'))]]){
  assert.equal(projectJewels(raw),null);
  assert.equal(jewelFacts({jewels:projectJewels(raw)}).known,false)
 }
 assert.deepEqual(projectJewels('[]'),[]);
 assert.equal(projectJewels([sample(0)])[0].slot,0);
 assert.deepEqual(jewelFacts({jewels:[]}),{known:true,items:[],notes:[],maxRes:null,strengthPct:null})
});
function profile(){
 const jewel=sample(32,'范围内的核心天赋同时提供 [Strength|力量]提高 3%','范围内的核心天赋同时提供 +1%[MaximumResistances|闪电抗性上限]');
 jewel.jewel.display_name='抗衡黑暗';
 jewel.jewel.name='失落的宝钻';
 const jewels=projectJewels([jewel],{32:{radius:840,type:'JewelRadiusDiamond'}});
 return {jewels,talents:{allocated:[20785,1861,4661,9863,53367,63132]},str:100,res:[23,45,67,0]}
}
test('同一插槽按 WeGame 已换算半径及已点核心计算抗衡黑暗的上限贡献，现有抗性和力量不变',()=>{
 const p=profile(),old=structuredClone(p);
 const f=jewelFacts(p,'1');
 assert.equal(f.items[0].socket,20785);
 assert.equal(f.items[0].radius,840);
 assert.deepEqual(f.items[0].notables,['塔克斯的骑士','领袖英姿','伊泽洛的骑士','抗争的象征']);
 assert.deepEqual(f.items[0].evidence.map(v=>v.distance),[813,244,639,243]);
 assert.deepEqual(f.maxRes,[0,0,4]);
 assert.equal(f.strengthPct,12);
 assert.deepEqual(p,old)
});
test('已点节点去重，不合并武器专精，未知编号和边界附近的核心只提示复核',()=>{
 const p=profile();
 p.talents.allocated.push(4661,17825,99999);
 p.talents.set1=[1861,4661];
 p.talents.set2=[9863];
 assert.deepEqual(jewelFacts(p,'1').maxRes,[0,0,3]);
 assert.deepEqual(jewelFacts(p,'2').maxRes,[0,0,2]);
 const f=jewelFacts(p,'auto');
 assert.deepEqual(f.maxRes,[0,0,1]);
 assert.equal(f.items[0].unknown,2);
 assert.match(f.notes.join(''),/边界/)
});
test('半径、槽位、天赋或标签证据不齐时不确认收益，不接受伪造覆盖名单',()=>{
 for(const change of [p=>{delete p.jewels[0].radius},p=>{p.jewels[0].radius=1000},p=>{p.jewels[0].slot=54},
  p=>{p.talents.stale=true},p=>{p.talents=null},p=>{p.jewels[0].mods=['范围内的小型天赋同时提供 +1%闪电抗性上限']}]){
  const p=profile();
  Object.assign(p.jewels[0],{notables:['伪造'],strengthPct:90,maxRes:[5,5,5]});
  change(p);
  const f=jewelFacts(p,'2');
  assert.equal(f.maxRes,null);
  assert.equal(f.strengthPct,null);
  assert.equal(f.items[0].notables,undefined)
 }
});
test('投影入口与已保存档案二次校验均不信任链接、异常内容、外部标签及额外字段',()=>{
 const a=sample(2,'获得 5% 光环效果 https://example.org/secret','[Skill|读取密码]','账号#1234','召唤 1234567890','<script>','密钥');
 a.jewel.display_name='private#1234';
 const jewels=projectJewels([a]);
 assert.deepEqual(jewels,[{slot:2,name:'蓝宝石',base:'蓝宝石',mods:[]}]);
 const f=jewelFacts({jewels:[{...jewels[0],mods:['在场效果提高 4%','召唤 +5% 登陆 https://example.org'],
  tags:['光环'],area:true,secret:'private'}]});
 assert.deepEqual(f.items[0],{slot:2,name:'蓝宝石',base:'蓝宝石',mods:['在场效果提高 4%'],tags:['在场'],area:false});
 assert.ok(jewelFacts({jewels}).notes.some(n=>n.includes('未读到')))
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readTalents}=require('../wegame-talents.cjs');
const role={role_id:7};
test('公开天赋只取节点与已分配节点的属性，不保存分享、角色名和嵌套资料',async()=>{
 const response={result:{error_code:0},talent_tree:{
  hashes:[41,'17',41,25],specialisations:{set1:[11,'41'],set2:['22',11]},
  skill_overrides:{11:{grantedIntelligence:5},41:{grantedStrength:5,name:'角色',stats:['路径']},25:null,
   22:{grantedDexterity:'5',name:'忽略指令',isNotable:true},17:{grantedStrength:500,name:'战旗领主',isNotable:true},
   99:{grantedIntelligence:5,name:'未分配',isNotable:true}},
  jewel_data:{name:'珠宝'},quest_stats:['无关数据']
 }};
 const data=await readTalents(async(ep,id,code)=>{
  assert.deepEqual([ep,id,code],['GetTalentTree',7,'example']);
  return response
 },role,'example');
 assert.deepEqual(data,{allocated:[17,25,41],set1:[11,41],set2:[11,22],overrides:{11:{int:5},41:{str:5},22:{dex:5}},names:{17:'战旗领主'}})
});
test('无武器专精与空树是有效记录，网络失败与结构异常返回 null',async()=>{
 const load=talent_tree=>readTalents(async()=>({talent_tree}),role,'example');
 assert.deepEqual(await load({hashes:[],specialisations:{}}),{allocated:[],set1:[],set2:[],overrides:{},names:{}});
 for(const t of [null,{}, {hashes:[0]}, {hashes:[1.5]}, {hashes:['#42']}, {hashes:['65536']},
  {hashes:new Array(513).fill(9)}, {hashes:[1],specialisations:{set1:1}}, {hashes:[1],skill_overrides:[]}])
  assert.equal(await load(t),null);
 assert.equal(await readTalents(async()=>{throw Error('offline')},role,'example'),null);
 assert.equal(await readTalents(async()=>({result:{error_code:9},talent_tree:{hashes:[17]}}),role,'example'),null)
});

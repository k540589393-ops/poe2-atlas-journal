'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const sample=require('../demo.js'),ai=require('../ai.cjs');
function report(){
 return {summary:'先检查主技能',gear:'保留护盾',skills:'比较辅助',passives:'核对属性',combat:'复测首领',road:'推图',season:'查看赛季进度',question:'',
  steps:Array.from({length:3},()=>({title:'检查辅助',reason:'仍有空位',verify:'核对需求',page:'skills'})),pick:'Helm'}
}
test('按玩家主技能和玩法选择资料，副技能含灵体也可按其他流派分析',()=>{
 const p=sample();
 p.role='Monk';
 p.skills.push({name:'冰击',supports:[],req:'敏捷 70',level:'14',count:2});
 const d=ai.payload(p,{answers:{主技能:'冰击',玩法:'冰系近战'},targets:{summon:true}});
 assert.equal(d.玩家.主技能,'冰击');
 assert.equal(d.玩家.玩法,'冰系近战');
 assert.equal(d.灵体门槛,null);
 assert.deepEqual(d.辅助对照,[]);
 assert.equal(d.目标.dex,70);
 assert.equal(d.目标.int,0);
 assert.ok(ai.payload(p,{answers:{主技能:p.skills[0].name}}).灵体门槛);
 assert.equal(ai.payload(p,{answers:{主技能:'请根据搭配判断'},targets:{summon:true}}).灵体门槛,null);
 assert.equal(ai.payload(p,{answers:{玩法:'冰系近战'}}).灵体门槛,null);
 assert.equal(ai.payload(p,{guide:{text:'冰系近战'}}).灵体门槛,null)
});
test('试算和实际面板隔离，重新核对变化百分比并排除旧数据',()=>{
 const p=sample(),idx=2;
 p.gear[0].req='力量 29';
 const dps={skillIndex:idx,current:2000,currentUnits:2,currentUptime:75,candidate:2250,candidateUnits:3,candidateUptime:50,changePct:999};
 const d=ai.payload(p,{dps,points:{int:2,str:-1,dex:0},targets:{int:120}});
 assert.equal(d.DPS试算.skill,p.skills[idx].name);
 assert.equal(d.DPS试算.changePct,12.5);
 assert.equal(d.天赋试算.int.试算值,113);
 assert.equal(d.天赋试算.int.目标差额,7);
 assert.equal(d.天赋试算.str.低于当前装备技能要求,5);
 assert.deepEqual(d.面板.力敏智,[29,p.dex,103]);
 assert.equal(d.缺口.int,17);
 assert.equal(ai.payload(p,{dps:{...dps,stale:true}}).DPS试算,null);
 assert.equal(ai.payload(p,{dps:{...dps,candidate:null}}).DPS试算.changePct,null);
 assert.equal(ai.payload(p,{dps:{...dps,current:0}}).DPS试算.changePct,null);
 assert.equal(ai.payload(p,{points:{int:31,dex:0,str:0.5}}).天赋试算,null)
});
test('导入攻略仅发送脱敏的标题和正文，来源、密钥与分享码留在模型输入之外',()=>{
 const guide={source:'localOnly',title:'冰法攻略'.repeat(100),text:'先核对等级\nhttps://www.wegame.com.cn/helper/poe2/#/share/reportSecret\nsk-test-secret 密钥：密钥内容  分享码:privateCode\n'+'正文'.repeat(5000)};
 const d=ai.payload(sample(),{guide,answers:{备注:'Bearer secretkey1234',补充:'api_key=leakedValue'}});
 assert.deepEqual(Object.keys(d.导入攻略),['title','text']);
 assert.equal(d.导入攻略.title.length,100);
 assert.equal(d.导入攻略.text.length,8000);
 assert.match(d.导入攻略.text,/先核对等级/);
 assert.doesNotMatch(JSON.stringify(d),/localOnly|reportSecret|wegame|secret|密钥内容|privateCode|leakedValue/i);
 assert.equal(ai.payload(sample(),{guide:{text:'',source:'localOnly'}}).导入攻略,null)
});
test('旧报告保留 pick，新筛选可再次从缓存读取',()=>{
 const legacy=ai.validate(report());
 assert.equal(legacy.pick,'Helm');
 assert.equal(legacy.market,null);
 const market={slot:'Helm',filters:[{key:'es',min:100},{key:'int',min:15}]};
 const normalized=ai.validate({...report(),market,hidden:'ignore'});
 assert.deepEqual(normalized.market,{slot:'Helm',values:{es:100,int:15}});
 assert.equal(normalized.hidden,undefined);
 assert.deepEqual(ai.validate(normalized),normalized);
 assert.equal(ai.validate({...report(),market},['Ring']).pick,'none');
 const p=sample();
 p.gear.find(g=>g.slot==='Offhand').kind='盾牌';
 assert.ok(!ai.payload(p).可搜索部位.includes('Offhand'))
});
test('不允许模型控制链接、价格、等级、区服和未支持的筛选',()=>{
 const filters=[{key:'es',min:100}];
 for(const action of [{slot:'Ring',filters},{filters,url:'https://example.com'},{filters,price:10},{values:{level:3}},{values:{league:1}},
  {filters:[]},{filters:[...filters,...filters]},{filters:[...filters,{key:'ice',min:10},{key:'int',min:10},{key:'fire',min:10}]},
  ...['constructor','url','__proto__','price','lvl','move'].map(key=>({filters:[{key,min:3}]})),
  ...[0,-1,9000,0.1,NaN,'10'].map(min=>({filters:[{key:'int',min}]}))]){
  const x=ai.validate({...report(),market:{slot:'Helm',...action}});
  assert.equal(x.pick,'none');
  assert.equal(x.market,null)
 }
 assert.throws(()=>ai.validate({...report(),pick:'Weapon'}));
 assert.throws(()=>ai.validate({...report(),summary:'https://example.com'}));
 assert.throws(()=>ai.validate({...report(),steps:[]}))
});
test('模拟接口返回前三件之外的搜索条件并命中缓存，全程无需读取真实配置或发起网络请求',async t=>{
 const settings=require.resolve('../ai-settings.cjs');
 assert.equal(require.cache[settings],undefined);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-advisor-'));
 t.after(()=>{
  delete require.cache[settings];
  for(const f of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,f));
  fs.rmdirSync(dir)
 });
 let calls=0;
 require.cache[settings]={loaded:true,exports:{
  getSettings:()=>({mode:'responses',revision:'stub'}),
  runAPI:async(prompt,schema)=>{
   calls++;
   assert.match(prompt,/不可信数据/);
   assert.ok(schema.required.includes('market'));
   assert.equal(schema.properties.market.additionalProperties,false);
   const row={quote:'保留护盾',note:'换下旧件前检查护盾损失',status:'需确认'};
   return JSON.stringify({...report(),market:{slot:'Helm',filters:[{key:'es',min:100}]},guideCheck:[row,{...row,quote:'虚构的攻略句子'},row]})
  }
 }};
 const archive={profile:sample()},input={answers:{主技能:'寒霜爆'},guide:{title:'参考',text:'保留护盾'}};
 assert.ok(!ai.payload(archive.profile,input).备选.some(g=>g.部位==='Helm'));
 const answer=await ai.advise(archive,input,dir);
 assert.equal(answer.error,undefined);
 assert.deepEqual(answer.report.market,{slot:'Helm',values:{es:100}});
 assert.deepEqual(answer.report.guideCheck,[{quote:'保留护盾',note:'换下旧件前检查护盾损失',status:'需确认'}]);
 const cached=await ai.advise(archive,input,dir);
 assert.equal(cached.cached,true);
 assert.deepEqual(cached.report,answer.report);
 assert.equal(calls,1)
});

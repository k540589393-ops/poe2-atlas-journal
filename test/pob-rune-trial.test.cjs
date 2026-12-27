'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {deflateSync}=require('node:zlib');
const {callTool}=require('../mcp.cjs');
const api=require('../pob-rune-trial.cjs'),pob=require('../pob.cjs'),modern=require('../pob28.cjs');
const opts={locked:[]},args={engineVersion:'0.28.0'};
const sample={role:'Knight',gear:[],level:81,skills:[],res:[70,75,77,0]};
const fill=(fire,cold,elec)=>({FireResist:fire,ColdResist:cold,LightningResist:elec});
const menu={sockets:[{slot:'Helm',from:'None',index:1}],options:[{id:'Desert Rune',req:15,effect:'+14% 火抗'}]};
function entry(after){
 const row={weaponSet:1,skillId:'Spark',resistCaps:fill(77,77,79),pools:fill(after?83:69,78,81),sheet:fill(after?77:69,77,79),
  requirements:{},armourSockets:{Helmet:[after?'Desert Rune':'None']},dps:150};
 return {map:row,boss:structuredClone(row)}
}
const run=async a=>({engine:'mock',changes:{},level:81,before:entry(false),after:entry(!!a.runes),steps:[]});
test('只采信绑定孔位、两场景同源和同角色，锁定、机制装备和其余档位不会被动用',async()=>{
 const trial=(card=sample,extra={},options=opts)=>api.create(options,{menu,...extra},run)(args,null,card);
 const one=await trial();
 assert.deepEqual(one.runeTrial.proof.actual.total,[83,78,81]);
 assert.match(one.runeTrial.warning,/不同/);
 assert.equal(one.after.map.sheet.FireResist,69);
 assert.equal(api.brief(one.runeTrial).edits[0].to,'沙漠符文');
 for(const r of [await trial({...sample,skills:[{grantedBy:'Helm'}],gear:[{slot:'Helm',mods:[]}]}),
  await trial(sample,{menu:{...menu,sockets:[{slot:'Helm',from:'Glacial Rune',index:1}]}}),
  await trial(sample,{replacing:['Helm']}),await trial(sample,{},{locked:['Helm']})]){
  assert.equal(r.runeTrial.plans.length,0);
  assert.ok(r.runeTrial.reason)
 }
 let polls=0;
 await assert.rejects(trial(sample,{current:()=>++polls<4}),/已更新/);
 for(const patch of [{life:10},{fire:1},{runes:[]},{engineVersion:'0.26.0'}])
  await assert.rejects(api.create(opts,{menu},run)({...args,...patch}));
 for(const option of [{locked:['Fake']},{locked:[],sockets:[]},{locked:[],maxChanges:7}])
  await assert.rejects(api.create(option,{menu},run)(args))
});
test('复验拒绝变更上限、初始技能、保留、孔位和与普通怪不同的首领抗性',async()=>{
 for(const change of [r=>r.before.map.skillId='Other',r=>r.after.map.resistCaps.FireResist=80,
  r=>r.after.map.freeSpirit=1,r=>r.after.map.armourSockets={},r=>r.after.boss.sheet.ColdResist=76]){
  const r=await api.create(opts,{menu},async a=>{
   const z=await run(a);
   if(a.runes)change(z);
   return z
  })(args,null,sample);
  assert.equal(r.runeTrial.proof.ok,false);
  assert.equal(api.brief(r.runeTrial).edits,undefined)
 }
});
test('未核实授予不能推断开旗缺口，开旗时独立读取上限和总抗',async()=>{
 const x=await run({});
 x.audit28={verifiedGrants:false};
 assert.match(api.basis(x).reason,/战旗/);
 const off=api.panel(x.after.map),on={total:[90,99,102],effective:[79,79,81],caps:[79,79,81]};
 x.audit28={verifiedGrants:true,banner:{after:{off,on}}};
 assert.deepEqual(api.basis(x),{...on,banner:true,off})
});
const installed=process.platform==='win32'&&modern.available().versions.some(x=>x.installed&&x.version===args.engineVersion);
test('MCP 0.28 真实复验空孔补火抗，保留未修改的基线和提高后的上限',{skip:!installed,timeout:90000},async()=>{
 const xml=pob.example.replace('</PathOfBuilding2>','<Items activeItemSet="1" weaponSet="1"><Item id="1">\nRarity: RARE\nTest\nKamasan Tiara\nItem Level: 81\nSockets: S\nRune: None\nImplicits: 1\n+200 to Intelligence\n+123% to Fire Resistance\n+150% to Cold Resistance\n+150% to Lightning Resistance\n+2% to maximum Fire Resistance\n</Item><ItemSet id="1" weaponSet="1"><Slot name="Helmet" itemId="1"/></ItemSet></Items></PathOfBuilding2>');
 const code=deflateSync(xml).toString('base64url');
 const result=await callTool('pob_compare',{...args,code,autoRunes:opts});
 assert.equal(result.error,undefined);
 assert.equal(result.after.map.sheet.FireResist,63);
 assert.equal(result.after.map.resistCaps.FireResist,77);
 assert.equal(result.runeTrial.proof.ok,true);
 assert.deepEqual(result.runeTrial.proof.actual.effective,[77,75,75]);
 assert.equal(result.runeTrial.plans[0].labels[0].to,'沙漠符文');
 assert.equal(result.runeTrial.proof.boss.dps,result.after.boss.dps);
 assert.ok(result.runeTrial.proof.boss.maximumHit.Fire>result.after.boss.maximumHit.Fire);
 const wrong=await callTool('pob_compare',{...args,code,autoRunes:{locked:[],sockets:[]}});
 assert.ok(wrong.error)
});

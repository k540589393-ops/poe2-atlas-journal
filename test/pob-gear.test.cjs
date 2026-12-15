'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),p=require('../pob.cjs'),w=require('../wegame-pob.cjs');
const g=require('../pob-gear.cjs'),{callTool}=require('../mcp.cjs');
const code=require('node:zlib').deflateSync(p.example).toString('base64url');
const belt={slot:'Belt',base:'生皮腰带',name:'试验 样例',ilvl:75,implicitMods:['具有 1 个咒符栏','药剂的生命回复提高 40%'],explicitMods:['+45 力量','火焰抗性 +36%','+85 生命上限']};
const ring={slot:'Ring',base:'珠玉戒指',name:'样例 样例',ilvl:75,implicitMods:['施法速度提高 8%'],explicitMods:['+31 智慧','闪电抗性 +35%','法术伤害提高 20%','+90 生命上限']};
const gloves={slot:'Gloves',base:'刺绣手套',name:'试验 样例',ilvl:75,quality:20,runeMods:['火焰抗性 +18%'],explicitMods:['+30 魔力上限','物品稀有度提高 9%','火焰抗性 +28%','冰霜抗性 +6%','+52 能量护盾上限']};
function offer(slot){
 return {slot,fingerprint:'a'.repeat(64),base:'珠玉戒指',name:'样例',mods:['火焰抗性 +18%','施法速度提高 8%','+20 智慧'],material:{counts:[0,1,1,0,1,0,0,0],ilvl:70,rarity:2,quality:0,corrupted:false}}
}
test('试穿按当前角色、整套、报价时限与本轮联查绑定，不将报价键授权给其他角色',t=>{
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const card={archive:{hash:'A'}},result={items:[offer('Ring'),offer('Ring2')],paid:{chaos:2},alternatives:[{items:[offer('Ring'),offer('Belt')],paid:{divine:1}}]};
 g.remember(card,result,'A');
 assert.ok(!result.items[0].material);
 const key=result.gearKey;
 const data=g.recall(card,key);
 assert.deepEqual(data.paid,{chaos:2});assert.equal(data.items.length,2);
 assert.deepEqual(data.items[0].runeMods,['火焰抗性 +18%']);
 assert.deepEqual(g.recall(card,result.alternatives[0].gearKey).paid,{divine:1});
 assert.throws(()=>g.recall({...card},key));
 card.archive.hash='B';assert.throws(()=>g.recall(card,key));card.archive.hash='A';
 now+=900001;assert.throws(()=>g.recall(card,key));now-=900001;
 g.remember(card,{items:[]},'A');assert.throws(()=>g.recall(card,key))
});
test('市集缺少词缀分组时保留查价但停用试穿，拒绝伪造的换装正文与非法参数',()=>{
 const item=offer('Ring');item.mods.pop();
 const bad={items:[item]};
 g.remember({archive:{hash:'a'}},bad,'a');assert.ok(!bad.gearKey);assert.match(bad.gearError,/完整/);
 assert.throws(()=>p.prepare({code,equipment:[ring]}));
 for(const v of [[],[ring,ring],[ring,gloves,belt,ring],...[{slot:'Jewel'},{base:'x\nItem Level: 90'},{quality:101},{rarity:10},{explicitMods:['x\nhello']},{id:'inject'},{raw:'text'}].map(x=>[{...ring,...x}])])assert.throws(()=>g.validate(v));
 assert.match(callTool('pob_compare',{code,equipment:[{...belt,raw:'<Item>'}]}).error,/字段/);
 assert.match(callTool('pob_compare',{code,equipment:[{...belt,name:'https://example.com/'}]}).error,/移除/)
});
test('缺少槽位、词缀遗漏、残留中文或品质不一致时不把转换当成功',()=>{
 const planned=g.validate([{...ring,implicitMods:[],explicitMods:['+10 智慧']}]);
 const xml='<Item id="1">\nRarity: RARE\nTrial\nPearl Ring\nImplicits: 0\n+10 to Intelligence\n</Item><Slot name="Ring 1" itemId="1"/>';
 assert.equal(g.extract(xml,planned)[0].count,1);
 for(const x of [xml.replace('Ring 1','Ring 2'),xml.replace('+10 to Intelligence',''),xml.replace('Intelligence','智慧'),xml.replace('Implicits','Quality: 20\nImplicits')])assert.throws(()=>g.extract(x,planned),/珠玉戒指/)
});
const installed=process.platform==='win32'&&w.ready()&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 CLI 和 PoB2 通过 MCP 同时试穿三件，核对符文、属性缺口、技能伤害和生命变化',{skip:!installed,timeout:90000},async()=>{
 const r=await callTool('pob_compare',{code,equipment:[belt,ring,gloves]});
 assert.ok(!r.error,r.error);assert.equal(r.equipped,3);assert.equal(r.changes.equipment[2].count,6);
 assert.equal(r.before.map.pools.Life,1073);assert.equal(r.after.map.pools.Life,1351);
 assert.equal(r.after.map.sheet.FireResist,32);assert.equal(r.after.map.sheet.LightningResist,-15);
 assert.equal(r.after.map.pools.EnergyShield,109);assert.equal(r.after.map.requirements.Int,126);
 assert.ok(Math.abs(r.delta.boss.dpsPct-30.1366)<0.001);assert.deepEqual(r.gaps,['智慧还缺 88']);
 assert.ok(!JSON.stringify(r).includes('Rarity: RARE'));assert.ok(!JSON.stringify(r).includes(code));
 const unknown=await callTool('pob_compare',{code,equipment:[{...belt,explicitMods:['未知特殊效果 +85%']}]});
 assert.match(unknown.error,/无法完整转换/);
 const wrong=await callTool('pob_compare',{code,equipment:[{...ring,slot:'Belt'}]});
 assert.match(wrong.error,/槽位|转换/);
 await assert.rejects(p.compare({code},undefined,null,null,{items:[belt],paid:{chaos:1}}),/槽位/)
});

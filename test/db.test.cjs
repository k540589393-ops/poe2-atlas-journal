'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const db=require('../poe2db.js'),rules=require('../rules.js'),sample=require('../demo.js');
const ai=require('../ai.cjs'),{parseLevels,parseIndex,attach}=require('../update-poe2db.cjs');
test('灵体门槛、市场与模型选取同一版基础资料',()=>{
 const p=sample(),r=rules(p,()=>({})),d=ai.payload(p,{});
 assert.equal(r.gemGoal().int,db.skills['束缚灵体'].rows[16].int);
 assert.equal(r.upgradePlan().picks[0].gains.int,13);
 assert.equal(d.PoE2DB.revision,db.revision);
 assert.equal(d.PoE2DB.skillLevels.find(x=>x.name==='束缚灵体').next.int,113);
 assert.equal(d.PoE2DB.skillLevels.length,p.skills.filter(x=>r.gemFacts(x)).length);
 assert.equal(r.lookupGem('焚躯烈焰 III',true).slug,'Searing_Flame_III');
 assert.equal(r.lookupGem('炎军 III',true).slug,'Infernal_Legion_III');
 assert.equal(r.lookupGem('未收录'),null);
 assert.equal(r.lookupGem('__proto__'),null);
 assert.equal(r.gemFacts({name:'恶魔术士',level:16}).next,null)
});
test('当前辅助按编年史颜色计数，无法归类的插槽保持未知',()=>{
 const p=sample();
 p.skills=[{name:'测试',supports:['肉盾 II','穿透 III','强效诅咒','未知']},{name:'测试二',supports:['肉盾 II']}];
 assert.deepEqual(rules(p,()=>({})).supportStats(),{counts:{str:2,dex:1,int:1},other:1})
});
test('仅接受完整等级表，页结构改变或索引过短时拒绝刷新',async t=>{
 const rows=Object.entries(db.skills['束缚灵体'].rows).map(([i,r])=>'<tr>'+[i,r.lv,r.int,r.mana,r.minion].map(n=>'<td>'+n+'</td>').join('')+'</tr>');
 const html='<title>束缚灵体 - 资料</title><h5>Level Effect /34</h5><table><tr><th>等级</th><th>Requires 等级</th><th>智慧</th><th>魔力</th><th>Minion Level</th></tr>'+rows.join('')+'</table>';
 assert.deepEqual(parseLevels('Bind_Spectre',html).rows,db.skills['束缚灵体'].rows);
 assert.throws(()=>parseLevels('Bind_Spectre',html.replace(rows[4],'')));
 assert.throws(()=>parseLevels('Bind_Spectre',html.replace('智慧','属性')));
 assert.throws(()=>parseIndex('Skill_Gems','<title>技能宝石 - 资料</title>'));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-db-'));
 t.after(()=>fs.rmdirSync(dir));
 const previous=structuredClone(db);
 const job=attach(dir,previous,async()=>'<html/>');
 await assert.rejects(job.update());
 assert.deepEqual(previous,db);
 assert.deepEqual(fs.readdirSync(dir),[])
});

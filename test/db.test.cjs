'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const db=require('../poe2db.js'),rules=require('../rules.js'),sample=require('../demo.js');
const ai=require('../ai.cjs'),{parseLevels,parseIndex,attach,tables,snapshot,readPage,readSkillPage}=require('../update-poe2db.cjs');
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

const levelTable=(headers,rows)=>'<h5>Level Effect /40</h5><table><tr><th>'+headers.join('</th><th>')+
 '</th></tr>'+rows.map(r=>'<tr><td>'+r.join('</td><td>')+'</td></tr>').join('')+'</table>';
function chargedTable(){
 const rows=Array.from({length:20},(_,i)=>[i+1,i*4,i+4,i+5,i+6,'60%',(65+i)+'%',(70+i)+'%',(60+i)+'%']);
 rows[19]=[20,90,86,86,33,'203%','203%','203%','187%'];
 return levelTable(['等级','Requires 等级','力量','敏捷','魔力','Base Damage','基本','就绪回旋','投射物'],rows)
}
function tooltip(name,id,parts){
 return '<title>'+name+' - 资料</title><a class="dropdown-item" href="/cn/'+id+'">CN</a>'+
  '<div class="newItemPopup GemPopup"><div class="itemHeader"><div class="itemName">'+name+
  '</div><div class="itemName typeLine">攻击</div></div><div class="content"><div class="Stats"></div>'+
  parts.map(p=>'<div class="hybridHeader">'+p+'</div><div class="Stats"><div class="explicitMod">造成闪电伤害</div></div>').join('')+'</div></div>'
}
function completePages(){
 function index(title,entries){
  return '<title>'+title+' - 资料</title>'+Object.entries(entries).map(([name,v])=>
   '<a class="'+(v.attr==='str'?'gem_red':'gemitem')+'" href="/cn/'+v.slug+'">'+name+'</a>').join('')
 }
 const pages={Skill_Gems:index('技能宝石',db.active),Support_Gems:index('辅助宝石',db.supports)};
 const headers={lv:'Requires 等级',str:'力量',dex:'敏捷',int:'智慧',mana:'魔力',minion:'Minion Level'};
 for(const [id,[name]] of Object.entries(tables)){
  if(id==='Charged_Slash'){
   pages[id]=tooltip(name,id,['基本','就绪回旋','投射物'])+chargedTable();
   continue
  }
  const rows=db.skills[name].rows,keys=Object.keys(headers).filter(k=>Object.hasOwn(rows[20],k));
  pages[id]=(id==='Discipline'?tooltip(name,id,['基本']):'<title>'+name+' - 资料</title>')+
   levelTable(['等级',...keys.map(k=>headers[k])],Object.entries(rows).map(([n,v])=>[n,...keys.map(k=>v[k])]))
 }
 return pages
}
test('充能挥砍逐列读取三段独立倍率和属性，拒绝缺列、缺级、非百分比和倒退数据',()=>{
 const html='<title>充能挥砍 - 资料</title>'+chargedTable();
 const read=s=>parseLevels('Charged_Slash',s).rows,rows=read(html);
 assert.equal(Object.keys(rows).length,20);
 assert.deepEqual(rows[1],{lv:0,str:4,dex:5,mana:6,damagePct:{基本:65,就绪回旋:70,投射物:60}});
 assert.deepEqual(rows[20],{lv:90,str:86,dex:86,mana:33,damagePct:{基本:203,就绪回旋:203,投射物:187}});
 for(const header of ['力量','敏捷','魔力','基本','就绪回旋','投射物'])assert.throws(()=>read(html.replace(header,'其他')));
 for(const [from,to] of [['>20</td><td>90','>21</td><td>90'],['>33<','>2<'],['187%','187'],['187%','1%'],['65%','0%'],['70%','-3%']]){
  assert.throws(()=>read(html.replace(from,to)))
 }
});
test('快照允许其他技能只保留等级表，充能挥砍必须有三段机制，旧缓存不得覆盖新数据',t=>{
 const pages=completePages(),next=snapshot(pages);
 assert.equal(next.skills['纪律'].facts.slug,'Discipline');
 assert.equal(next.skills['束缚灵体'].facts,null);
 assert.deepEqual(next.skills['束缚灵体'].rows,db.skills['束缚灵体'].rows);
 assert.deepEqual(next.skills['充能挥砍'].facts.parts.map(p=>p.name),['基本','就绪回旋','投射物']);
 for(const bad of ['<title>充能挥砍 - 资料</title>'+chargedTable(),pages.Charged_Slash.replace('就绪回旋','基本')]){
  assert.throws(()=>snapshot({...pages,Charged_Slash:bad}))
 }
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-db-cache-')),file=path.join(dir,'poe2db-cache.json');
 t.after(()=>{fs.unlinkSync(file);fs.rmdirSync(dir)});
 function load(modify){
  const {active,supports,skills}=structuredClone(next);
  modify(skills);
  const revision=require('node:crypto').createHash('sha256').update(JSON.stringify({active,supports,skills})).digest('hex').slice(0,16);
  fs.writeFileSync(file,JSON.stringify({active,supports,skills,revision,checked:next.checked+1}));
  const store=structuredClone(next);
  attach(dir,store);
  return store
 }
 assert.deepEqual(load(skills=>delete skills['充能挥砍']),next);
 assert.deepEqual(load(skills=>delete skills['充能挥砍'].rows[10]),next);
 assert.deepEqual(load(skills=>skills['充能挥砍'].facts.parts.pop()),next);
 assert.equal(load(()=>{}).checked,next.checked+1)
});
test('技能读取只接受当前主动索引的完整标识，刷新入口仍限固定页面',async t=>{
 const requests=[];
 t.mock.method(require('node:child_process'),'execFile',(cmd,args,opts,done)=>{
  requests.push(args.at(-1).match(/-Uri '([^']+)'/)[1]);done(null,'test')
 });
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.redirect,'error');requests.push(url);return new Response('test')
 });
 const index={active:{新增技能:{slug:'Valid_New-Skill'}},supports:{辅助:{slug:'Support_Test'}}};
 assert.equal(await readSkillPage('Charged_Slash'),'test');
 assert.equal(await readSkillPage('Valid_New-Skill',index),'test');
 await assert.rejects(readPage('Valid_New-Skill'));
 await assert.rejects(readPage('https://poe2db.tw/cn/Charged_Slash'));
 for(const slug of ['Valid_New','valid_new-skill','Support_Test','Unknown','Charged_Slash'])await assert.rejects(readSkillPage(slug,index));
 for(const slug of ['../Other','%2fOther','a/b','a?b','a#b','a\'b','https://example.org','a'.repeat(141),null]){
  await assert.rejects(readSkillPage(slug,{active:{坏数据:{slug}}}))
 }
 assert.deepEqual(requests,['https://poe2db.tw/cn/Charged_Slash','https://poe2db.tw/cn/Valid_New-Skill'])
});

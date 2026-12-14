'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {parseSkillFacts}=require('../skill-facts.cjs');
const line=s=>'<div class="explicitMod">'+s+'</div>';
const header=s=>'<div class="hybridHeader gemTabs"><span class="ItemType">'+s+'</span></div>';
const stats=s=>'<div class="Stats">'+s+'</div>';
const section=(name,n,extra)=>header(name)+stats(
 line('将<span class="KeywordPopups">物理</span>伤害的 <span class="mod-value">'+n+'</span>\n% 转化为闪电伤害')+
 line('<span class="secondary collapse">隐藏词条 999%</span>')+line(extra)+
 '<div class="qualityMod">品质追加连锁 2 次</div>');
function fixture(name,slug,type,content){
 return '<title>'+name+' - 流亡2编年史</title><a href="/cn/'+slug+'" class="dropdown-item">简体中文</a>'+
  '<script>const html = "<div class=\'newItemPopup GemPopup\'>伪造词条</div>";</script>'+
  '<div class="GemPopup newItemPopup"><div class="itemHeader"><div class="itemName">'+name+'</div>'+
  '<div class="itemName typeLine">'+type+'</div></div><div class="content">'+content+'</div></div>'+
  line('错误的其它技能词条')
}
const charged=fixture('充能挥砍','Charged_Slash','攻击',stats(
 '<div class="property">剑类, 近战, 投射物, 闪电</div><div class="property">等阶: 1</div>'+
 '<div class="requirements"><span><a class="ItemClasses">单手剑</a>, <a class="ItemClasses">双手剑</a></span></div>'+
 '<div class="secDescrText">这里是完整的正文，不应输出。</div>')+
 section('基本',75,'攻击速度总增 15%')+section('就绪回旋',75,'攻击速度总降 40%<br>无法感电')+
 section('投射物',100,'发射 5 个投射物<br/>无法感电'));
function verifyCharged(html){
 const f=parseSkillFacts(html,'充能挥砍','Charged_Slash');
 assert.equal(f.name,'充能挥砍');
 assert.equal(f.slug,'Charged_Slash');
 assert.deepEqual(f.weapons,['单手剑','双手剑']);
 assert.ok(f.tags.includes('攻击')&&f.tags.includes('近战')&&f.tags.includes('闪电'));
 assert.deepEqual(f.parts.map(p=>p.name),['基本','就绪回旋','投射物']);
 assert.deepEqual(f.parts.map(p=>p.stats.find(s=>s.includes('转化'))),[75,75,100].map(n=>'将物理伤害的 '+n+'% 转化为闪电伤害'));
 assert.ok(f.parts[0].stats.includes('攻击速度总增 15%'));
 assert.ok(f.parts[1].stats.includes('攻击速度总降 40%'));
 assert.deepEqual(f.parts.map(p=>p.stats.includes('无法感电')),[false,true,true]);
 assert.doesNotMatch(JSON.stringify(f),/[<>]|隐藏词条|其它技能|品质|正文|等阶|secondary|collapse/)
}
test('多段技能分别保留转化比例、攻速和感电限制',()=>verifyCharged(charged));
// When available, run the same assertions against the local page without distributing it.
const file=path.resolve(__dirname,'../../work/db-Charged_Slash.html');
if(fs.existsSync(file))test('本地 PoE2DB 充能挥砍样本',()=>verifyCharged(fs.readFileSync(file,'utf8')));
test('普通法术不要求武器或分段标题，仅取可见词条',()=>{
 const html=fixture('寒霜爆','Frost_Bomb','法术',stats(
  '<div class="property">冰霜, 效果区域</div>'+
  line('施加&nbsp;<span>30</span>&#37; 元素曝露<script>恶意代码</script><span style="display: none">隐藏</span>')+
  line('<span aria-hidden="true">隐藏机制</span>')+line('纯文本'.repeat(50))+
  '<div class="ad-banner">'+line('购买道具')+'</div><div class="explicitMod" hidden>隐藏结果</div>'+
  '<div class="secondaryQualityMod">额外品质</div>'));
 assert.deepEqual(parseSkillFacts(html,'寒霜爆','Frost_Bomb'),{
  name:'寒霜爆',slug:'Frost_Bomb',tags:['法术','冰霜','效果区域'],weapons:[],
  parts:[{name:'基本',stats:['施加 30% 元素曝露']}]
 })
});
test('名称、页面地址、技能框身份或分段结构异常时拒绝结果',()=>{
 const parse=s=>parseSkillFacts(s,'充能挥砍','Charged_Slash');
 for(const s of [charged.replace('<title>充能挥砍','<title>错误标题'),charged.replace('/cn/Charged_Slash','/cn/Other'),
  charged.replace('itemName">充能挥砍','itemName">错误技能'),charged.replace('GemPopup newItemPopup','other'),
  charged.slice(0,charged.lastIndexOf('</div></div>')),charged.replace(header('基本'),''),charged.replaceAll('explicitMod','qualityMod')])
  assert.throws(()=>parse(s),/PoE2DB/);
 assert.throws(()=>parseSkillFacts(charged,'充能挥砍','../private'),/PoE2DB/)
});
test('输出条数有上限',()=>{
 const body=Array.from({length:100},(_,i)=>line('伤害提高 '+i+'%')).join('');
 const f=parseSkillFacts(fixture('技能','Skill','攻击',stats(body)),'技能','Skill');
 assert.equal(f.parts[0].stats.length,16)
});

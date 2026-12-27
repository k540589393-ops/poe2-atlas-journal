'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../app.js'),'utf8');
const code=src.slice(src.indexOf('function skillDraft('),src.indexOf('async function sync('));
test('自动刷新仅延续点数、技能等级与引擎选择，清除原路线和角色导入',()=>{
 const elements={'#growthPanel':{open:true},'#pobTrial':{open:true},'#growthView':{verifiedRoute:[4]}};
 const $=k=>elements[k];
 const make=(a,b,c,v)=>{elements['#sqForm']={elements:{growthPoints:{value:a},growthStrike:{value:b},growthWave:{value:c}},
  resetGrowthDraft(){this.reset=true}};
  elements['#pobTrial form']={elements:{engineVersion:{value:v}},querySelector(){return this.out??={}}}};
 const location={hash:'#skills'};
 const {skillDraft,restoreSkillDraft}=vm.runInNewContext(code+';({skillDraft,restoreSkillDraft})',
  {$,location,notifySync(){},toggleRewards(f){f.refreshed=true}});
 make('3','2','0','0.28.0');
 $('#pobTrial form').snapshot={code:'old'};$('#sqForm').paid=1;
 const d=skillDraft();
 assert.doesNotMatch(JSON.stringify(d),/paid|old|snapshot/);
 make('','','','0.26.0');
 $('#growthPanel').open=$('#pobTrial').open=false;
 restoreSkillDraft(d,['抗性变化']);
 assert.ok($('#pobTrial').open&&$('#growthPanel').open);
 assert.equal($('#pobTrial form').elements.engineVersion.value,'0.28.0');
 assert.ok($('#pobTrial form').refreshed);
 assert.match($('#pobTrial form').out.textContent,/抗性变化.*失效/);
 assert.equal($('#growthView').verifiedRoute,null);
 assert.ok($('#sqForm').reset);
 assert.deepEqual(Object.values($('#sqForm').elements).map(x=>x.value),['3','2','0']);
 location.hash='#home';assert.equal(skillDraft(),null)
});

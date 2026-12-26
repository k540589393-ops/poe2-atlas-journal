'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {modsFromLines,compareSquireOutput}=require('../squire-output.cjs');

const simple={weapon:{dps:800,aps:2,crit:10},maligaro:true,before:{},after:{}};
const compare=options=>compareSquireOutput({...simple,...options});

test('同节杖 · 只使用召唤和在场友军的攻击词缀，跳过角色攻击、法术与条件增伤',()=>{
 const lines=['召唤生物的攻击和施法速度提高 9%','召唤生物的暴击率提高 30%',
  '召唤生物的伤害提高 26% (desecrated)','攻击附加 10 - 300 基础闪电伤害','火焰伤害提高 70%',
  '在场的友军附加 1 - 36 攻击闪电伤害','在场的友军附加 7 至 10 攻击物理伤害',
  '在场的友军造成的伤害提高 97%','在场的友军的暴击几率提高 18%',
  '在场的友军的攻击速度提高 14% (rune)','在场的友军的施法速度提高 30%',
  '若你近期内击中敌人，则召唤生物的伤害提高 16%','羁绊：变形时伤害提高 40%',
  '在场的友军附加 78 - 2 攻击冰霜伤害','所有召唤生物技能等级 +3'];
 const parsed=modsFromLines(lines);
 assert.deepEqual(parsed,{minionDamage:26,minionSpeed:9,minionCrit:30,minionCritDamage:0,
  allyDamage:97,allyFlat:27,allySpeed:14,allyCrit:18,allyCritDamage:0,ignored:[lines[10],lines[11],lines[13],lines[14]]});
 const r=compare({after:parsed});
 assert.equal(r.dps,null);
 assert.equal(r.inside.after.damageInc,123);
 assert.equal(r.inside.after.critChance,16.8);
 assert.equal(r.inside.after.aps,0.64);
 assert.equal(r.inside.after.flat,27);
 assert.equal(r.outside.after.flat,0);
 assert.equal(r.outside.after.damageInc,26);
 assert.equal(r.outside.after.critChance,15);
 assert.equal(r.outside.after.aps,0.57);
 assert.deepEqual(r.presenceOnly,r.inside);
 assert.deepEqual(r.bannerOnly,r.outside);
 assert.deepEqual(r.ignored.after,parsed.ignored)
});
test('侍从在场和战旗独立覆盖，四档各用对应的换装前后加成',()=>{
 const flags=[{attackSpeed:21,attackDamageMore:10},{attackSpeed:42,attackDamageMore:20}];
 const after={allyDamage:25,allySpeed:21,allyFlat:40};
 const r=compare({flags,after});
 assert.equal(r.dps,null);
 for(const [key,old,next,gain] of [
  ['inside',132,264,100],['outside',100,100,0],
  ['presenceOnly',100,165,65],['bannerOnly',132,168,27.2727]
 ]){
  assert.equal(r[key].before.index,old);
  assert.equal(r[key].after.index,next);
  assert.equal(r[key].gainPct,gain)
 }
 assert.equal(r.bannerOnly.after.speedInc,47);
 assert.equal(r.bannerOnly.after.flat,0);
 assert.equal(r.presenceOnly.after.speedInc,26);
 assert.equal(r.presenceOnly.after.flat,40);
 const recent=compare({flags,after,recentSkills:2});
 assert.equal(recent.presenceOnly.after.index,231);
 assert.equal(recent.bannerOnly.after.index,235.2)
});
test('仅在场时攻速不足则该档留空，不影响有战旗和完全离场的计算',()=>{
 const r=compare({flags:[{},{attackSpeed:20}],after:{allySpeed:-106}});
 assert.equal(r.ok,true);
 assert.equal(r.presenceOnly,null);
 assert.equal(r.inside.after.speedInc,-81);
 assert.equal(r.outside.after.speedInc,5);
 assert.equal(r.bannerOnly.after.speedInc,25)
});
test('马雷格罗锁定暴伤，只有暴击率提高能增加这里的暴击期望，且不越过 100%',()=>{
 const extra=modsFromLines(['在场的友军的暴击伤害加成提高 37%','召唤生物的暴击伤害加成提高 29%']);
 assert.equal(extra.allyCritDamage,37);
 assert.equal(extra.minionCritDamage,29);
 assert.equal(compare({after:extra}).inside.gainPct,0);
 const r=compare({gloveCrit:30,after:{...extra,minionCrit:900}});
 assert.equal(r.inside.before.critChance,13);
 assert.equal(r.inside.after.critChance,100);
 assert.ok(Math.abs(r.inside.gainPct-100*(3.5/1.325-1))<0.0001);
 assert.equal(r.inside.gainPct,r.outside.gainPct)
});
test('一条 20% 伤害提高在共用增伤池中稀释，8 秒技种只给一次总增',()=>{
 const r=compare({base:{damage:100,speed:40,crit:30,flat:20},after:{minionDamage:20},recentSkills:2});
 assert.equal(r.outside.gainPct,10);
 assert.equal(r.outside.before.index,140);
 assert.equal(r.outside.after.index,154);
 assert.equal(compare({recentSkills:1}).inside.before.index,120);
 assert.equal(compare({}).inside.before.index,100);
 assert.equal(compare({before:{allyFlat:40}}).inside.gainPct,-9.0909)
});
test('攻略第三部分 · 两条召唤暴击和攻速、权杖的两条点伤按各自覆盖场景比较',()=>{
 const out=compare({weapon:{dps:973.44,aps:1.69,crit:10},
  after:modsFromLines(['召唤生物的暴击率提高 36%','召唤生物的暴击率提高 44%',
   '召唤生物的攻击和施法速度提高 10%','召唤生物的攻击和施法速度提高 10%',
   '在场的友军附加 1 - 36 攻击闪电伤害','在场的友军附加 7 - 10 攻击物理伤害',
   '在场的友军造成的伤害提高 97%','在场的友军的暴击几率提高 18%'])});
 assert.equal(out.inside.after.critChance,21.8);
 assert.equal(out.outside.after.critChance,20);
 assert.equal(out.inside.after.speedInc,25);
 assert.equal(out.inside.after.flat,27);
 assert.ok(out.inside.gainPct>out.outside.gainPct);
 assert.match(out.limits.join(' '),/隔离/);
 assert.equal(out.dps,null)
});
test('不推测武器或手套，拒绝错误字段、非法数值、未核验技能条件',()=>{
 for(const bad of [{weapon:null},{weapon:{aps:2,crit:10}},{maligaro:false},{maligaro:1},
  {before:null},{after:{minionSpeed:'10'}},{gloveCrit:0},{base:{crit:NaN}},{recentSkills:3},{recentSkills:-1},{recentSkills:1.5},
  {after:{allyDamage:Infinity}},{after:{minionSpeed:-150}},{after:{critDamage:200}},
  {flags:[null,{}]},{flags:[{}]},{flags:[{attackSpeed:'20'},{}]},{flags:[{},{attackDamageMore:NaN}]}]){
  const r=compare(bad);
  assert.equal(r.ok,false);assert.equal(r.inside,null);assert.equal(r.outside,null);
  assert.equal(r.presenceOnly,null);assert.equal(r.bannerOnly,null);
  assert.ok(r.limits.length);assert.equal(r.dps,null)
 }
});
const installed=process.platform==='win32'&&fs.existsSync(path.resolve(__dirname,'../engines/pob26/runtime/AtlasEngine.exe'));
test('真实 PoB2 · 合成骑士三技能组属性足够，地图及首领仍未返回侍从总伤',
 {skip:!installed,timeout:45000},async()=>{
 const pob=require('../pob.cjs');
 const gem=(name,id)=>'<Gem nameSpec="'+name+'" gemId="Metadata/Items/Gems/SkillGem'+id+'" variantId="'+id+'" level="18" quality="0" enabled="true"/>';
 const group=[gem('Summon Squire','SquireCompanion'),gem('Whirling Assault','WhirlingAssault'),gem('Tempest Bell','TempestBell')].join('');
 const tree='<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="3" ascendancyInternalId="Duelist2" nodes="15395,52006"/></Tree>';
 // Synthetic +100 attributes to rule out an inactive group due to low Dex/Int.
 const ring='<Items activeItemSet="1"><Item id="1">Rarity: RARE\nTest\nGold Ring\nItem Level: 80\nImplicits: 0\n+100 to all Attributes</Item><ItemSet id="1"><Slot name="Ring 1" itemId="1"/></ItemSet></Items>';
 const code=pob.example.replace(/<Gem [^>]+\/>/,group).replace('level="81"','level="82"').replace('<Skills>',ring+tree+'<Skills>');
 const r=await pob.compare({code,life:100});
 for(const scene of ['map','boss']){
  const old=r.before[scene],next=r.after[scene];
  assert.equal(old.skillId,'SquireCompanionPlayer');
  assert.equal(old.tree,'1_0');
  assert.equal(old.sheet.Dex,111);
  assert.ok(old.sheet.Dex>=old.requirements.Dex&&old.sheet.Int>=old.requirements.Int);
  assert.ok(next.pools.Life>old.pools.Life);
  assert.equal(old.unsupported,true);assert.equal(old.dps,null);assert.equal(next.dps,null)
 }
});

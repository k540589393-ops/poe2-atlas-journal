'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const ui=require('node:vm').runInNewContext(readFileSync(require.resolve('../squire-joint-ui.js'),'utf8')+'\njointUI',{cleanText:String});
const {review,config}=require('../squire-growth.cjs');
const {whirlingData,bellData}=require('../bell-data.cjs');
const {tiers}=require('../squire-comparison.cjs');
test('不贴节杖时尊重玩家试算等级，输入实填等级后不重复加杖等级，超出表格须提示',()=>{
 const c={tree:{stale:true},combat:{whirling:whirlingData(18),bell:bellData(19)},growth:config({whirling:3,bell:2})};
 const report=()=>review({},c,{});
 const html=ui.growth(report());
 assert.match(html,/旋风击 18 → 21 级/);
 assert.match(html,/单次震波 19 → 21 级/);
 assert.doesNotMatch(html,/再升一级/);
 c.staff={current:{observed:{whirling:22,bell:39}}};
 const real=report(),show=ui.growth(real);
 assert.equal(real.skills.next[0].level,22);
 assert.match(show,/旋风击 22 → 25 级/);
 assert.match(show,/实填等级/);
 assert.match(show,/风雷钟试算等级超过 40/);
 c.growth=config({bell:1});c.combat.bell=null;
 assert.match(ui.growth(report()),/风雷钟尚未确认启用/);
 c.growth=config();
 assert.match(ui.growth(report()),/旋风击 22 → 23 级/);
});
test('回放缺品质、无回放而震波方向反转时不据此分档，确认为零品质仍可比较',()=>{
 const base={paid:{divine:3},evidence:{state:'higher',assumed:false,low:5},stress:[0,0,0],missing:{}};
 assert.equal(tiers([{...base,bellTrial:{quality:null}}]).length,0);
 assert.equal(tiers([{...base,expectation:{flip:true}}]).length,0);
 assert.equal(tiers([{...base,bellTrial:{quality:0}}]).length,1)
});

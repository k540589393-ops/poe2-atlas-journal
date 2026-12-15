'use strict';
const db=require('./poe2db.js');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
const token=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
const translations=new Map();
for(const [zh,x] of Object.entries(db.supports)){
 if(!x.slug)continue;
 const key=token(x.slug);
 translations.set(key,translations.has(key)?null:{zh,attr:x.attr,slug:x.slug})
}
const label=s=>translations.get(token(s))?.zh||s;
const name=s=>typeof s==='string'&&s.length<=95&&/^[A-Za-z0-9][A-Za-z0-9 ',.()&:+-]*$/.test(s);
function plan(arr,menu){
 check(Array.isArray(arr)&&arr.length>0&&arr.length<=5,'请选择 1 至 5 颗要替换的辅助宝石。');
 const used=new Map(),chosen=new Set();
 for(const x of arr){
  check(x&&typeof x==='object'&&Object.keys(x).every(k=>['index','from','to'].includes(k))&&Number.isInteger(x.index)&&x.index>=1&&x.index<=6&&
   name(x.from)&&name(x.to)&&x.from!==x.to&&!used.has(x.index)&&!chosen.has(x.to),'辅助宝石参数错误，不能重复、添加孔位或使用相同宝石。');
  if(menu){
   const old=menu.current.find(g=>g.index===x.index&&g.editable&&g.name===x.from);
   const match=menu.options.find(o=>o.name===x.to);
   check(old&&match,'所选辅助不在当前技能和动作的可替换范围内。');
   used.set(x.index,match.family)
  }else used.set(x.index,true);
  chosen.add(x.to)
 }
 if(menu){
  const families=menu.current.map(s=>used.get(s.index)||s.family).filter(Boolean);
  check(families.length===new Set(families).size,'有同族辅助冲突，请替换原有同族宝石，或选择其他辅助。')
 }
 return arr.map(({index,from,to})=>({index,from,to}))
}
function validate(response,request){
 const err=response?.error;
 if(err==='supportFocus')check(false,'召唤构筑需要明确灵体变体和动作。其他召唤物的动作暂未覆盖。');
 if(err==='supportGroup')check(false,'仅支持主技能组中有一颗已启用主动宝石的构筑。');
 if(err==='supportFamily')check(false,'同族辅助冲突，已停止比较。');
 if(/^supportSlot\d+$/.test(err))check(false,'第 '+err.slice(11)+' 项辅助的原孔位、宝石或技能兼容性不符，未替换。');
 if(/^supportDisabled\d+$/.test(err))check(false,'组内第 '+err.slice(15)+' 颗宝石未作用于所选技能或灵体动作，可能排挤了原辅助。请换一种组合。');
 const expected=request.supports;
 if(!expected||!response?.ok)return;
 const a=response.result?.supports;
 check(Array.isArray(a)&&a.length===expected.length&&a.every((x,i)=>x.index===expected[i].index&&x.from===expected[i].from&&x.to===expected[i].to),'辅助替换未通过核验，请更新计算组件。')
}
function format(response,req){
 validate(response,req);
 const m=response?.result;
 check(response?.ok&&response.id===1&&m?.skillId&&Array.isArray(m.current)&&Array.isArray(m.options)&&
  (!req.group||m.group===req.group)&&(!req.weaponSet||m.weaponSet===req.weaponSet)&&(!req.minion||m.skillId===req.minion.action),
 '无法获取本组辅助，请核对主技能、武器组、灵体动作及引擎版本。');
 const localize=x=>({...x,...translations.get(token(x.name)),label:label(x.name)});
 const current=m.current.map(localize),options=m.options.filter(x=>name(x.name)&&x.family&&x.tier>=1&&x.tier<=5).map(localize);
 return {skill:m.skill,skillId:m.skillId,group:m.group,weaponSet:m.weaponSet,current,options}
}
module.exports={plan,validate,format,label};

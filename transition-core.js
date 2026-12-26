'use strict';
// Local evidence only. No skill choice, trade query or build recommendation.
const transitionCore=(()=>{
 const shared=['Helm','BodyArmour','Gloves','Boots','Amulet','Belt','Ring','Ring2'];
 const sets={Weapon:'1',Offhand:'1',Weapon2:'2',Offhand2:'2'};
 const attrs={str:'力量',dex:'敏捷',int:'智慧'};
 const resist={fire:'火焰',ice:'冰霜',light:'闪电',chaos:'混沌'};
 const list=v=>Array.isArray(v)?v:[];
 const scrub=(v,max=100)=>typeof v!=='string'?'':v
  .replace(/[\u200b\u202a-\u202e\u2066-\u2069]/g,'')
  .replace(/(?:https?:\/\/|www\.|#?\/share\/)[^\s，。；、]+/gi,' ')
  .replace(/(?:\b(?:api[-_ ]?key|access[-_ ]?token|authorization|token|password|share_code)|密钥|分享码|密码)\s*['"]?\s*[:=：]?\s*['"]?(?:bearer\s+)?[^\s"',，；。]+/gi,' ')
  .replace(/(?:bearer\s+|(?:sk|rk|pk|sess)-|gh[pousr]_|github_pat_)[a-z0-9_+./=-]+|[a-z0-9_-]{40,}/gi,' ')
  .replace(/[\x00-\x1F\s]+/g,' ').trim().slice(0,max);
 function requirements(text){
  const req={level:0,str:0,dex:0,int:0};
  const keys={等级:'level',力量:'str',敏捷:'dex',智慧:'int'};
  const add=(name,n)=>{req[keys[name]]=Math.max(req[keys[name]],Number(n));return ' '};
  // Both “力量 30” (share) and “30 力量” (copied item text).
  scrub(text,300).replace(/物品等级\s*[:：]?\s*\d+/g,' ')
   .replace(/(等级|力量|敏捷|智慧)\s*[:：]?\s*(\d+)/g,(_,k,n)=>add(k,n))
   .replace(/(\d+)\s*(等级|力量|敏捷|智慧)/g,(_,n,k)=>add(k,n));
  return req
 }
 function floorOf(items){
  const out={level:0,str:0,dex:0,int:0};
  for(const req of items)for(const k of Object.keys(out))out[k]=Math.max(out[k],req[k]);
  return out
 }
 // The trade and transition checks must agree on the sign and the exact
 // label. A number in a condition is not a permanent attribute roll.
 function singleRoll(raw){
  const line=raw.normalize('NFKC').replace(/−/g,'-').replace(/\s+/g,'')
   .replace(/(?:\((?:implicit|rune|desecrated|fractured|crafted|explicit|enchant|mutated|augmented|符文|亵渎)\))+$/i,'');
  const start=line.match(/^([+-]?\d+)(%?)(.+)$/);
  const end=line.match(/^(.+?)(提高|增加|降低|减少)?([+-]?\d+)(%?)$/);
  if(!start&&!end)return;
  const label=(start?start[3]:end[1]).replace(/^点/,'');
  const percent=start?start[2]:end[4];
  const n=start?Number(start[1]):/降低|减少/.test(end[2])?-Math.abs(Number(end[3])):Number(end[3]);
  if(!Number.isSafeInteger(n)||!n)return;
  const flatAttribute=!percent&&/^(?:全属性|所有属性|全部属性|(?:力量|敏捷|智慧)(?:[与和、及](?:力量|敏捷|智慧))*)$/.test(label);
  return {label,percent,n,flatAttribute}
 }
 function readItem(g){
  const slot=g.slot,set=sets[slot]||null,props=scrub(g.props,350);
  const kind=scrub(g.kind,50)||props.split(/[·\s]/)[0];
  const mods=list(g.mods).map(x=>scrub(x,150)).filter(Boolean).slice(0,40);
  const levels=[],loss={},req=requirements(g.req);
  const add=(k,n)=>{loss[k]=(loss[k]||0)+n};
  for(const raw of mods){
   const line=raw.replace(/\s+/g,'');
   if(/羁绊|每[有点个秒\d]|附近|队友|期间|有几率|当你|击杀|若你|处于/.test(line))continue;
   if(/技能等级|授予.*等级.*技能|获得等级.*技能/.test(line))levels.push(raw);
   // Only unconditional, single-value modifiers. E.g. “上限提高 10%” isn't +10 life.
   const roll=singleRoll(raw);
   if(!roll)continue;
   const {label,percent,n,flatAttribute}=roll;
   if(percent){
    if(label==='移动速度')add('move',n);
    if(!/^(?:所有元素|全元素|(?:火焰|冰霜|闪电|混沌|[与和、及])+?)抗性$/.test(label))continue;
    for(const [k,word] of Object.entries(resist))if(label.includes(word)||k!=='chaos'&&label.includes('元素'))add(k,n)
   }else{
    if(flatAttribute){
     for(const [k,word] of Object.entries(attrs))if(label.includes(word)||label.includes('属性'))add(k,n)
    }
    if(/^(生命上限|最大生命)$/.test(label))add('life',n);
    if(/^(魔力上限|最大魔力)$/.test(label))add('mana',n);
    if(/^(精魂|精魂上限)$/.test(label))add('spirit',n);
    if(/^(能量护盾|能量护盾上限)$/.test(label))add('es',n)
   }
  }
  // Item properties already include local rolls. Counting both doubles the loss.
  for(const [k,label] of [['es','能量护盾'],['spirit','精魂']]){
   const m=props.match(new RegExp(label+'\\s*[:：]?\\s*([\\d,]+)'));
   if(m)loss[k]=Number(m[1].replace(/,/g,''))
  }
  for(const k of Object.keys(loss))if(!loss[k]||!Number.isSafeInteger(loss[k]))delete loss[k];
  return {slot,set,kind,base:scrub(g.base)||kind,props,mods,req,levels,loss}
 }
 function analyze(p={},input={}){
  input=input||{};
  const items=list(p?.gear).filter(g=>shared.includes(g?.slot)||Object.hasOwn(sets,g?.slot)).map(readItem);
  const skills=list(p?.skills).map(s=>requirements(s?.req));
  const floor=(set,skip)=>floorOf([...skills,...items.filter(x=>x!==skip&&(!x.set||x.set===set||set==='auto')).map(x=>x.req)]);
  const groups=['1','2'].flatMap(id=>{
   const group=items.filter(x=>x.set===id).sort((a,b)=>b.slot.localeCompare(a.slot));
   return !group.length?[]:[{id,items:group.map(({slot,kind,base,props,mods,req})=>({slot,kind,base,props,mods:mods.slice(0,16),req})),floor:floor(id)}]
  });
  const weaponSet=groups.some(g=>g.id===input.weaponSet)?input.weaponSet:'auto';
  const target=scrub(input.target);
  const locked=[...new Set(list(input.locked).filter(s=>items.some(x=>x.slot===s)))];
  const budget=Number.isInteger(input.budget)&&input.budget>=0&&input.budget<=99999?input.budget:null;
  const panel={};
  for(const k of ['life','es','mana','spirit',...Object.keys(attrs)])panel[k]=p?.[k];
  Object.keys(resist).forEach((k,i)=>{panel[k]=p?.res?.[i]});
  const slots=items.map(item=>{
   const {slot,set,kind,base,loss,levels}=item,after={},gaps={},warnings=[];
   const remaining=floor(weaponSet,item);
   const inactive=set&&weaponSet!=='auto'&&set!==weaponSet;
   const unknown=set&&weaponSet==='auto'&&groups.length>1;
   if(inactive||unknown)warnings.push(inactive?'非所选武器组，未扣面板':'武器组未确认，未扣面板');
   else{
    if(set&&groups.length>1)warnings.push('假设面板对应所选组');
    for(const [k,n] of Object.entries(loss)){
     if(!Number.isFinite(panel[k]))continue;
     const projected=panel[k]-n;
     after[k]=Object.hasOwn(resist,k)?projected:Math.max(0,projected);
     const min=Object.hasOwn(attrs,k)?remaining[k]:['fire','ice','light'].includes(k)?75:null;
     if(min!==null&&after[k]<min)gaps[k]=min-after[k];
     if(min===75&&panel[k]===75)warnings.push(resist[k]+'抗性溢出未知')
    }
   }
   return {slot,set,kind,base,locked:locked.includes(slot),loss,levels,after,gaps,note:warnings.join('，')}
  });
  const notes=[
   'loss 是单件可识别的直接数值，after 仅按面板减去该件试算。血盾、魔力和精魂未重算倍率、属性联动或保留，不能叠加多件结果。',
   'gaps 只列受影响属性低于其余装备和技能需求的差额，以及火冰电抗距 75% 的总缺口。若面板隐藏溢出，缺口可能偏大。',
   'floor 取已知需求最大值。技能归组未知，按全部已列技能计。未识别的条件词缀、天赋及辅助需求要另核。'
  ];
  if(groups.length>1)notes.push('两套武器分开计算。未指定组时，共用装备的卸下试算兼顾两组需求，武器不扣面板。');
  if(items.some(x=>x.set&&x.mods.filter(m=>/附加.*(?:火焰|冰霜|闪电)伤害/.test(m)).length>1))
   notes.push('武器摘要可能只列出部分元素，需同时看词缀。两处数值不能直接相加。');
  if(!items.length)notes.push('没有可识别的装备记录，不能据此判定槽位空缺。');
  return {target,weaponSet,locked,budget,sets:groups,floor:floor(null),slots,notes}
 }
 return {analyze,requirements,singleRoll}
})();
if(typeof module!=='undefined')module.exports=transitionCore;

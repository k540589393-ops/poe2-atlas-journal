'use strict';
const {requirements}=require('./transition-core.js');
const {bellData,whirlingData}=require('./bell-data.cjs');
const attrs=['str','dex','int'],keys=['level',...attrs];
const valid=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const check=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const blank=()=>Object.fromEntries(keys.map(k=>[k,null]));
function needsOf(req){
 if(req==null)return blank();
 if(typeof req==='string'){
  check(req.length<=300,'请只填写节杖需求栏，最多 300 个字符。');
  const text=req.normalize('NFKC').replace(/物品等级\s*:?\s*\d+/g,'');
  const values=requirements(text);
  if(!keys.some(k=>values[k]))return blank();
  // In an intact Ctrl+C line an absent requirement is zero. A named field
  // without a usable value, however, cannot be inferred from its neighbours.
  for(const [i,label] of ['等级','力量','敏捷','智慧'].entries()){
   if(text.includes(label)&&!values[keys[i]])values[keys[i]]=null
  }
  req=values
 }
 check(object(req),'请填写节杖需求对象或需求栏文字。');
 const out=blank(),staff=keys.some(k=>Object.hasOwn(req,k+'Req'));
 for(const key of keys){
  const n=req[staff?key+'Req':key]??null;
  check(n===null||valid(n,0,key==='level'?100:100000),'节杖需求应为非负整数，等级最多 100，属性最多 100000。未知项请留空。');
  out[key]=n
 }
 return out
}
function levelMods(lines,notes){
 if(lines==null){
  notes.push('未提供节杖词缀，无法核对技能等级。');
  return {attackLevel:null,meleeLevel:null,bonus:null}
 }
 check(Array.isArray(lines)&&lines.length<=80&&lines.every(s=>typeof s==='string'&&s.length<=300),
  '请提供节杖的有效词缀数组，最多 80 行，每行最多 300 个字符。');
 const found={攻击:[],近战:[]};
 let uncertain=false;
 for(const raw of lines){
  const s=raw.normalize('NFKC').replace(/\s+/g,'').replace(/\((?:rune|desecrated|implicit|explicit|fractured|enchant|crafted|corrupted)\)$/i,'');
  const m=/^(?:所有(攻击|近战)技能等级\+(\d{1,2})|\+(\d{1,2})所有(攻击|近战)技能等级)$/.exec(s);
  if(m&&+(m[2]||m[3])>0)found[m[1]||m[4]].push(+(m[2]||m[3]));
  else if(/技能(?:石)?等级/.test(s)&&/(?:攻击|近战|所有技能)/.test(s))uncertain=true
 }
 const single=a=>a.length>1?null:a[0]||0;
 const attackLevel=single(found.攻击),meleeLevel=single(found.近战);
 // The ordinary two-handed prefixes and essence roll checked in the
 // client share a mod family. Never add a second source without proof.
 const conflict=found.攻击.length+found.近战.length>1;
 if(conflict)notes.push('发现多条技能等级词缀。普通双手近战与精华攻击词缀同组，先核对来源及重复行，不直接叠加。');
 if(uncertain)notes.push('有条件或无法识别的技能等级词缀，暂停等级推演。');
 return {attackLevel,meleeLevel,bonus:conflict||uncertain?null:attackLevel+meleeLevel}
}
function skillView(name,read,list,bonus){
 const rows=list.filter(g=>g?.name===name&&g.seen!==false);
 const row=rows.length===1?rows[0]:null;
 const level=valid(row?.level,1,40)?row.level:null;
 const projected=level==null||bonus==null?null:level+bonus;
 const view=n=>{
  const d=read(n,row?.quality??0);
  if(d&&row.quality==null){
   d.quality=null;
   if(name==='风雷钟')d.morePerHitPct=null;
   else d.stunMorePct=null
  }
  return d
 };
 return {name,level,projected,base:view(level),assumed:view(projected)}
}
// All inputs concern ONE independently worn quarterstaff. The owner panel
// and the old weapon's stats must not contribute to the equip check.
function weaponRules(input={}){
 check(object(input),'请填写单把侍从节杖的信息。');
 const {companion,panel,req,mods,skills=[]}=input;
 check(panel==null||object(panel),'侍从面板需分别提供卸下旧节杖后的力量、敏捷和智慧。');
 check(Array.isArray(skills),'请提供侍从已连接的技能列表。');
 const notes=[],needs=needsOf(req);
 const level=valid(companion?.level,1,99)?companion.level:null;
 const source=panel!=null?'panel':object(companion?.known)?'subtotal':'unknown';
 const available={level},short=blank();
 for(const key of attrs){
  const n=(panel??companion?.known)?.[key]??null;
  check(n===null||valid(n,0,100000),'侍从属性应为 0 至 100000 的整数，未知项请留空。');
  available[key]=n
 }
 for(const k of keys){
  if(needs[k]===0)short[k]=0;
  else if(needs[k]!=null&&available[k]!=null)short[k]=Math.max(0,needs[k]-available[k])
 }
 let wearable=null;
 if(short.level>0||source==='panel'&&attrs.some(k=>short[k]>0))wearable=false;
 else if(source==='panel'&&level!=null&&keys.every(k=>short[k]===0))wearable=true;
 if(short.level>0)notes.push('侍从等级低于节杖需求。侍从等级比本体低一级。');
 if(source!=='panel')notes.push('未提供卸下旧节杖后的侍从面板。属性差额只对照已知小计，无法据此判定能否穿戴。');
 if(keys.some(k=>short[k]==null))notes.push('部分需求或侍从数值未知，未用本体属性代填。');
 const levels=levelMods(mods,notes);
 const rows=[skillView('旋风击',whirlingData,skills,levels.bonus),skillView('风雷钟',bellData,skills,levels.bonus)];
 if(rows.some(s=>s.projected>40))notes.push('假设等级超过已核实的 40 级，不外推倍率。');
 if(levels.bonus>0)notes.push('两项技能都有攻击及近战标签。等级推演假设传入等级尚未含该节杖，且侍从确实获得加成。未验证等级压缩、施放或实际命中。');
 return {level,needs,available,source,short,wearable,...levels,skills:rows,verified:false,notes}
}
module.exports={weaponRules};

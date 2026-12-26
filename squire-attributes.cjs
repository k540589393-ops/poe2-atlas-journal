'use strict';
const {requirements}=require('./transition-core.js');
const db=require('./poe2db.js');
const fields=['str','dex','int'];
const list=v=>Array.isArray(v)?v:[];
const integer=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const empty=()=>({str:0,dex:0,int:0});

// SquireCompanionPlayer, standard quality. Only the attribute types on a
// socketed skill matter. Its level requirement and the player's equipment
// requirements do not grant attributes to the companion.
function gemBonus(g){
 const name=String(g?.name||'');
 if(g?.support===true||Object.hasOwn(db.supports,name))return null;
 const unknown={name,keys:[],bonus:null};
 if(!name||g?.support!==false&&!Object.hasOwn(db.active,name))return unknown;
 if(typeof g.req!=='string'||g.req.length>300)return unknown;
 const req=requirements(g.req);
 const keys=fields.filter(k=>req[k]>0);
 if(!keys.length)return unknown;
 // A missing second value would falsely double the first one.
 if(['力量','敏捷','智慧'].some((label,i)=>g.req.includes(label)&&!req[fields[i]]))return unknown;
 return {name,keys,bonus:keys.length===1?50:25}
}
function squireAttributes(p,tree,attrs=p,manualQuality){
 const level=integer(p?.level,2,100)?p.level-1:null;
 const groups=list(p?.skills).filter(g=>g?.name==='召唤侍从');
 const group=groups.length===1?groups[0]:null;
 const m=/^(\d{1,2})(?:\s*[(（](?:最高等级|Max Level)[)）])?$/.exec(String(group?.level??'').trim());
 const skillLevel=m&&integer(+m[1],1,40)?+m[1]:null;
 const base=skillLevel==null?null:skillLevel*6;
 const manual=!!group&&integer(manualQuality,0,100);
 const quality=manual?manualQuality:integer(group?.quality,0,100)?group.quality:null;
 const qualitySource=manual?'手动填写':quality==null?'未核实':'分享值';
 const qualityBonus=quality;
 const inheritedStr=tree?.stale?null:tree?.sturdyAlly===false?0:
  tree?.sturdyAlly===true&&Number.isSafeInteger(attrs?.str)&&attrs.str>=0?attrs.str:null;
 const gems=[],fromGems=empty(),notes=[];
 const linked=list(group?.linked);
 for(const g of linked){
  const row=gemBonus(g);
  if(!row)continue;
  gems.push(row);
  for(const key of row.keys)fromGems[key]+=row.bonus
 }
 const missing=list(group?.supports).some(name=>!Object.hasOwn(db.supports,name)&&!linked.some(g=>g?.name===name));
 if(level==null)notes.push('未确认角色等级，无法推算侍从等级。');
 if(base==null)notes.push('未确认唯一的召唤侍从技能及其有效等级。');
 if(group?.enabled===false)notes.push('召唤侍从已关闭，以下仅为配置小计。');
 if(quality==null)notes.push('未确认召唤侍从品质，未计品质加成。');
 if(inheritedStr==null)notes.push('未确认顽强的战友或本体力量，未计继承。');
 if(!gems.length||missing||gems.some(g=>g.bonus==null))notes.push('部分主动技能石或属性需求未确认，未按辅助颜色推算。');
 const known=base==null?null:Object.fromEntries(fields.map(k=>[
  k,base+(qualityBonus??0)+fromGems[k]+(k==='str'?inheritedStr??0:0)
 ]));
 // Compare linked active gems to the companion's own known subtotal.
 // A deficit here may be supplied by inaccessible companion gear.
 const checks=linked.filter(g=>g?.support===false&&!Object.hasOwn(db.supports,g.name)).map(g=>{
  const req=requirements(g.req);
  const keys=fields.filter(k=>req[k]>0),short={};
  if(known)for(const key of keys)if(known[key]<req[key])short[key]=req[key]-known[key];
  const evaluated=!!known&&keys.length>0&&gems.some(row=>row.name===g.name&&row.bonus!=null);
  return {name:g.name,needs:Object.fromEntries(keys.map(k=>[k,req[k]])),short:evaluated?short:null,
   covered:evaluated?Object.keys(short).length===0:null}
 });
 const complete=!notes.length;
 notes.push('仅合计技能、普通品质、已知镶嵌和力量继承。未计侍从独立装备，不能用作穿戴上限或伤害。');
 return {level,skillLevel,base,quality,qualitySource,qualityBonus,inheritedStr,gems,fromGems,known,checks,complete,notes}
}
module.exports={squireAttributes};

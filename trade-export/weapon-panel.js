'use strict';
// Same checks for the CN extension, the journal, and API-side verification.
const atlasWeaponPanel=(()=>{
 const dpsKeys=['pdps','edps','dps'];
 // Compare the weapon as listed. Quality, local modifiers and runes are
 // already included in its damage ranges. Do not apply a second multiplier.
 function weaponAudit(weapon,key,min,officialMin=min){
  if(!dpsKeys.includes(key))return null;
  const lines=weapon?.lines,listed=weapon?.listed?.[key];
  const official=Number.isFinite(listed)&&listed>=0?listed:null;
  const speed=lines?.speed;
  const aps=Array.isArray(speed)&&speed.length===1&&/^\d{1,2}(?:\.\d{1,4})?$/.test(speed[0])?Number(speed[0]):null;
  const parts=key==='pdps'?['physical']:key==='edps'?['elemental']:['physical','elemental','chaos'];
  let sum=0,valid=aps>0,found=false;
  for(const part of parts){
   const row=lines?.[part];
   if(row===undefined)continue;
   if(!Array.isArray(row)||!row.length||row.length>3){valid=false;break}
   for(const text of row){
    const match=typeof text==='string'&&text.match(/^\s*(\d{1,7})\s*[-–—至]\s*(\d{1,7})\s*$/);
    if(!match||Number(match[1])>Number(match[2])){valid=false;break}
    sum+=Number(match[1])+Number(match[2]);found=true
   }
  }
  const current=valid&&found?Math.round(sum*aps*5000)/10000:null;
  const reason=current===null?'面板信息不完整':current<min?'当前面板低于下限':official!==null&&official<officialMin?'官方数值低于下限':null;
  return {key,min,official,current,aps,reason}
 }
 function rule(query,panelMin){
  const eq=query?.filters?.equipment_filters?.filters;
  const [key,...also]=dpsKeys.filter(k=>Number.isFinite(eq?.[k]?.min)&&eq[k].min>0);
  if(!key)return null;
  const officialMin=eq[key].min;
  const min=key==='pdps'&&Number.isInteger(panelMin)&&panelMin>0&&Math.ceil(panelMin*1.2)===officialMin?panelMin:officialMin;
  const r={key,min,officialMin};
  // Squire staves can require both physical and elemental DPS. The price
  // sample must satisfy both before we stop fetching further pages.
  if(also.length)r.also=also.map(k=>({key:k,min:eq[k].min}));
  return r
 }
 function inspect(weapon,r){
  if(!r)return null;
  const primary=weaponAudit(weapon,r.key,r.min,r.officialMin);
  if(primary?.reason||!r.also)return primary;
  for(const {key,min} of r.also){
   const extra=weaponAudit(weapon,key,min);
   if(extra.reason)return extra
  }
  return primary
 }
 // Probe a different price-sorted sample only when the current panel was
 // consistently low, without assuming the site actually uses 20% quality.
 function refine(batch,query){
  const r=rule(query);
  if(r?.key!=='pdps'||r.min>2500||batch?.items?.length!==8||batch.inspected!==16||!Number.isSafeInteger(batch.total)||batch.total<=batch.inspected)return null;
  const price=query.filters.trade_filters.filters.price;
  const seen=new Set();
  for(const it of batch.items){
   const a=inspect(it?.weapon,r);
   if(!it||!it.id||seen.has(it.id)||it.currency!==price.option||!Number.isFinite(it.price)||it.price<=0||it.price>price.max||
      a.key!==r.key||a.current===null||a.current>=r.min||a.official===null||a.official<r.min)return null;
   seen.add(it.id)
  }
  const next=structuredClone(query);
  next.filters.equipment_filters.filters.pdps.min=Math.ceil(r.min*1.2);
  return {query:next,panelMin:r.min}
 }
 return {weaponAudit,rule,inspect,refine}
})();
if(typeof module!=='undefined')module.exports=atlasWeaponPanel;

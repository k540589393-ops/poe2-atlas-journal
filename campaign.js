'use strict';
// These IDs are story markers carried in the WeGame passive list. They do
// not consume points and have no position on the passive graph.
const campaign=(()=>{
 const fixed={
  34570:['冬狼之首',{ice:10}],49308:['格鲁坎的姐妹',{light:10}],49123:['烈焰之核',{fire:10}],
  46213:['宝石盛放徽记',{spirit:30}],14354:['宝石枯朽徽记',{spirit:30}],55625:['宝石外壳徽记',{spirit:40}],
  17386:['烛火精华',{life:20}],9654:['辛格拉之眼',{manaPct:5}],48343:['神秘小瓶',{lifePct:5}],
  59392:['卡芭菈部族遗物',{charmSlots:1,charmCharges:30}],53229:['烈日部族遗物',{charmSlots:1,charmDuration:30}],
  51539:['岩石之蛇毒饮剂',{stun:25}],1322:['帷幕之蛇毒饮剂',{ailment:30}],23584:['清晰之剧毒饮剂',{manaRegen:25}],
  53541:['岗姆的训诫',{defences:30}],28333:['拉其塔的训诫',{eleArmour:15,deflection:12,esDelayReduction:12}],
  27836:['塔赫亚的敏捷文身',{dex:5}],24890:['塔赫亚的闪电文身',{light:5}],
  29191:['塔萨里奥的智慧文身',{int:5}],37405:['塔萨里奥的冰霜文身',{ice:5}],
  28411:['努葛玛呼的力量文身',{str:5}],47471:['努葛玛呼的火焰文身',{fire:5}],
  37114:['正义女神 · 生命药剂',{flaskLife:30}],57480:['正义女神 · 魔力药剂',{flaskMana:30}],
  44745:['沃拉娜的恩典',{fire:5,ice:5,light:5}],7753:['乌崔德的恩典',{spirit:10}],57906:['梅德维德的恩典',{lifePct:5,manaPct:5}]
 };
 const choices={22820:['部族遗物',59392,53229],52660:['剧毒饮剂',51539,1322,23584],61963:['卡鲁的训诫',53541,28333],
  30762:['塔赫亚的文身',27836,24890],61559:['塔萨里奥的文身',29191,37405],7855:['努葛玛呼的文身',28411,47471],64768:['正义女神',37114,57480]};
 const parent=new Map(Object.entries(choices).flatMap(([key,[, ...ids]])=>ids.map(id=>[id,+key])));
 const known=k=>Object.hasOwn(fixed,k)||Object.hasOwn(choices,k);
 function match(key,o){
  if(!Object.hasOwn(choices,key)||!o)return;
  if(+key===64768){
   if(o.name!=='正义女神'||!Array.isArray(o.stats)||o.stats.length!==1||typeof o.stats[0]!=='string')return;
   const m=/^药剂的(生命|魔力)回复提高30%$/.exec(o.stats[0].replace(/\[([^|\]]+\|)?([^\]]+)\]/g,'$2').replace(/\s/g,''));
   return m?m[1]==='生命'?37114:57480:undefined
  }
  return choices[key].slice(1).find(id=>fixed[id][0]===o.name)
 }
 function facts(ids,rewards={}){
  const found=new Map(),rows=[],sum={};
  for(const raw of ids){
   const id=+raw;if(!known(id))continue;
   const key=parent.get(id)||id;
   if(!found.has(key))found.set(key,new Set());
   if(id!==key||!choices[key])found.get(key).add(id);
   else if(choices[key].slice(1).includes(rewards?.[key]))found.get(key).add(rewards[key])
  }
  for(const [key,set] of found){
   const id=set.size===1?[...set][0]:null;
   const [name,mods]=id?fixed[id]:[choices[key][0],null];
   rows.push({key,id,name,mods});
   for(const [k,n] of Object.entries(mods||{}))sum[k]=(sum[k]||0)+n
  }
  return {rows,sum,unresolved:rows.filter(x=>!x.id).length}
 }
 return {known,match,facts}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=campaign;

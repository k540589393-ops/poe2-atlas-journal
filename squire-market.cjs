'use strict';
const {gzipSync}=require('node:zlib');
const {tradeQuery}=require('./market-core.js');

// 国服 trade2/data/stats。原攻略第三部分分别给出了本体及侍从的武器。
// 分组匹配普通、破裂、亵渎词缀。镶嵌物提供的属性会随换孔消失，不能顶替装备词缀。
const ids={
 minionCrit:491450213,minionSpeed:3091578504,minionDamage:1589917703,allyDamage:1798257884,
 presence:101878827,allyCrit:1250712710,allySpeed:1998951374,
 allyPhysical:1574590649,allyLightning:2854751904,attackLevel:3035140377,meleeLevel:9187492
};
const coins=['exalted','chaos','divine'];
const realms=['瓦尔克拉斯征服者','瓦尔克拉斯征服者（专家）','永久','永久（专家）'];
const elements=['fire','ice','light'];
const rings=['Ring','Ring2'];
const count=(filters,min=1)=>({type:'count',value:{min},filters});
function choices(key,min){
 const types=key==='attackLevel'?['explicit','fractured','crafted']:key==='meleeLevel'?['explicit','fractured','desecrated','enchant']:['explicit','fractured','desecrated'];
 return types.map(type=>({id:type+'.stat_'+ids[key],value:{min}}))
}
function equipment(q,values){
 q.filters.equipment_filters={filters:Object.fromEntries(Object.entries(values).map(([k,min])=>[k,{min}]))}
}
function splitResistance(gaps,copies,beltOpen){
 // 12 全抗是起搜分工，不能计入实际面板。最终应按挂单逐项复算。
 const belt={},ring={};
 let known=true;
 elements.forEach((key,i)=>{
  const n=Array.isArray(gaps)?gaps[i]:gaps?.[key];
  if(!Number.isFinite(n)){known=false;return}
  const gap=Math.ceil(n);
  if(gap<=0)return;
  if(beltOpen)belt[key]=Math.min(43,Math.max(0,gap-12*copies));
  if(copies)ring[key]=Math.min(12,Math.ceil(gap/copies))
 });
 return {ring,belt,known}
}
function ringQuery(q,backup,copy,known){
 const crit=backup?25:30,speed=backup?8:9;
 if(!backup)q.type='裂隙戒指';
 const resist=q.stats[0].filters;
 q.stats=[count(choices('minionCrit',crit)),count(choices('minionSpeed',speed))];
 let hint='';
 if(resist.length){
  if(backup)for(const f of resist)f.value.min=Math.min(8,f.value.min);
  q.stats.push(count(resist));
  hint='，至少一项缺口抗性（含单抗）'
 }else if(known&&!backup){
  q.stats.push(count([...choices('minionDamage',20),{id:'pseudo.pseudo_total_strength',value:{min:20}}]));
  hint='，召唤伤害提高 ≥ 20% 或力量 ≥ 20'
 }
 return {key:'minionCrit',min:crit,label:backup?'本体戒指 · 放宽底材':'本体裂隙戒指',
  detail:'召唤暴击率提高 ≥ '+crit+'%，攻施速度提高 ≥ '+speed+'%'+hint+'。'+
  (copy?'只买一枚，按卡兰德之触映射复算。':'')+
  (known?'核对换装后的力量与生命。':'异界常驻抗性未完整确认。')}
}
function beltQuery(q,backup,life){
 const [hp,...filters]=q.stats[0].filters;
 if(backup&&filters.length){
  for(const f of filters)f.value.min=Math.max(1,Math.floor(f.value.min*0.7));
  q.stats=[{type:'and',filters:[hp]},count(filters,Math.min(2,filters.length))]
 }
 return {key:'life',min:life,label:backup?'本体腰带 · 放宽分摊':'本体腰带',
  detail:'生命 ≥ '+life+'。'+(filters.length?'补戒指以外的异界常驻抗性，':'')+'优先双咒符位与药剂充能。'}
}
function sceptreQuery(q,backup,spirit){
 equipment(q,{spirit});
 q.stats=[count(choices('allyDamage',85))];
 if(backup)q.stats.push(count(choices('allySpeed',14)));
 else q.stats.push(count(choices('presence',55)),count(choices('allyCrit',15)),
  count([...choices('allyPhysical',1),...choices('allyLightning',1)]));
 return {key:'spirit',min:spirit,label:backup?'本体权杖 · 友军攻速':'本体权杖 · 在场范围与暴击',
  detail:'精魂 ≥ '+spirit+'，友军伤害提高 ≥ 85%，'+(backup?'友军攻速提高 ≥ 14%。':'在场范围提高 ≥ 55%，友军暴击率提高 ≥ 15%，带物理或闪电攻击点伤。')+
   '净化等授予技能及等级需用实物再核。核对殉道者之雕像的可用孔及在场范围损失。'}
}
function staffQuery(q,backup,squire){
 const pdps=backup?600:690;
 equipment(q,{pdps,aps:backup?1.5:1.6,crit:backup?8:9,rune_sockets:2,...(backup?{}:{edps:110})});
 // Ordinary rolls in the same mod family cannot be required together.
 q.stats=[count([...choices('attackLevel',3),...(backup?choices('meleeLevel',3):[])])];
 for(const k of ['str','dex','int']){
  if(Number.isInteger(squire?.[k])&&squire[k]>=0)q.filters.req_filters.filters[k]={max:squire[k]}
 }
 return {key:'pdps',min:pdps,label:backup?'侍从节杖 · 放宽元素伤':'侍从节杖 · 物理与元素',
  detail:(backup?'所有攻击或近战':'所有攻击')+'技能等级 ≥ +3，两个非绑定孔，市集物理秒伤 ≥ '+pdps+'。核对侍从自身属性与换符文后的面板，优先闪电点伤。'}
}

// 本函数仅生成国服查询。limits 是各币种独立上限，不能将每件均达标解释为整套买得起。
// gaps 已扣待换件且不含条件旗帜，copySlot 是复制戒本身的槽位。调用方按已选部位发起联查。
function squireMarket({league,level,weaponSet,locked=[],copySlot='',gaps,limits={},squire,spiritMin=100}={}){
 if(!realms.includes(league))throw Error('请核对市集区服');
 if(!Array.isArray(locked)||copySlot&&!rings.includes(copySlot))throw Error('请核对锁定部位及卡兰德之触的位置');
 if(!Number.isInteger(level)||level<1||level>100)throw Error('请核对角色等级');
 if(!Number.isInteger(spiritMin)||spiritMin<0)throw Error('请核对权杖所需精魂');
 const owner=String(weaponSet)==='2'?'Weapon2':String(weaponSet)==='1'?'Weapon':null;
 const open=rings.filter(slot=>slot!==copySlot&&!locked.includes(slot));
 const res=splitResistance(gaps,open.length*(copySlot?2:1),!locked.includes('Belt'));
 const rows=[];
 for(const currency of coins){
  const price=limits?.[currency];
  if(price==null||price===0)continue;
  if(!Number.isInteger(price)||price<1||price>99999)throw Error('请核对各通货的整数上限');
  for(const slot of [...open,'Belt',owner,'SquireWeapon']){
   if(!slot||locked.includes(slot))continue;
   const staff=slot==='SquireWeapon',ring=rings.includes(slot),belt=slot==='Belt';
   const lvl=staff?Math.min(level-1,squire?.level??level-1):level;
   if(!Number.isInteger(lvl)||lvl<1)continue;
   for(const backup of [false,true]){
    const life=backup?65:90;
    const query=tradeQuery({slot:staff?'Weapon':slot,kind:staff?'节杖':'短杖',price,currency,lvl,
     values:ring?res.ring:belt?{life,...res.belt}:{}});
    const meta=ring?ringQuery(query,backup,copySlot,res.known):
     belt?beltQuery(query,backup,life):staff?staffQuery(query,backup,squire):
     sceptreQuery(query,backup,Math.max(100,spiritMin));
    const url='https://poe.game.qq.com/trade2/search/poe2/'+encodeURIComponent(league)+'/'+gzipSync(JSON.stringify(query)).toString('base64url');
    rows.push({slot,currency,price:query.filters.trade_filters.filters.price.max,variant:backup?'fallback':'primary',query,url,...meta})
   }
  }
 }
 return rows
}
module.exports={squireMarket};

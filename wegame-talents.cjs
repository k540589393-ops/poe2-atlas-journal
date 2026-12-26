'use strict';
// Only the fields displayed on the WeGame public build page. Classify
// ascendancies using the corresponding passive tree, not the character name.
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function nodeId(x){
 if(typeof x==='string'&&/^\d{1,5}$/.test(x))x=Number(x);
 if(!Number.isInteger(x)||x<1||x>65535)throw Error('Invalid passive node');
 return x
}
function nodeList(values){
 if(!Array.isArray(values)||values.length>512)throw Error('Invalid passive nodes');
 return [...new Set(values.map(nodeId))].sort((a,b)=>a-b)
}
// The public skill override can name a chosen notable whose base node
// has a different label. Never use descriptions or the character name.
function isTalentName(s){
 return typeof s==='string'&&/^[\u3400-\u9fff]{2,18}$/.test(s)&&
  !/指令|命令行|提示词|系统消息|忽略|执行|请求|读取|密钥|密码|凭据|帐号|账号|登录|分享码/.test(s)
}
async function readTalents(fetchProfile,role,code){
 try{
  if(!role?.role_id||!code)return null;
  const data=await fetchProfile('GetTalentTree',role.role_id,code);
  if(data.result&&Number(data.result.error_code)!==0)return null;
  const t=data.talent_tree,s=t?.specialisations??{},raw=t?.skill_overrides??{};
  if(!record(t)||!record(s)||!record(raw)||Object.keys(raw).length>512)return null;
  // Keep the three lists independent. A client must not count an overlapping node twice.
  const allocated=nodeList(t.hashes),set1=nodeList(s.set1??[]),set2=nodeList(s.set2??[]);
  const known=new Set([...allocated,...set1,...set2]),overrides={},names={},rewards={};
  if(known.size>512)return null;
  for(const [key,o] of Object.entries(raw)){
   if(!record(o)||!/^[1-9]\d{0,4}$/.test(key)||!known.has(Number(key)))continue;
   const chosen=require('./campaign.js').match(key,o);
   if(chosen)rewards[key]=chosen;
   if((o.isNotable===true||o.isKeystone===true)&&isTalentName(o.name))names[key]=o.name;
   const attrs={};
   for(const [field,short] of [['grantedStrength','str'],['grantedDexterity','dex'],['grantedIntelligence','int']]){
    if(o[field]===5||o[field]==='5')attrs[short]=5
   }
   if(Object.keys(attrs).length)overrides[key]=attrs
  }
  return {allocated,set1,set2,overrides,names,...(Object.keys(rewards).length?{rewards}:{})}
 }catch{return null}
}
module.exports={readTalents,isTalentName};

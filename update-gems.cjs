// Only numeric tiers, tags and levels are imported. Never execute downloaded Lua.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const url='https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/v0.25.0/src/Data/Gems.lua';
const names={'灵体：混沌狂热者':'Spectre: {0}',魔侍祭司:'Skeletal Cleric',元素要害:'Elemental Weakness',寒霜爆:'Frost Bomb',苦痛奉献:'Pain Offering',强效诅咒:'Heightened Curse',诅咒之地:'Cursed Ground','穿透 III':'Pierce III','狂噬 II':'Feeding Frenzy II','狂野碎片 II':'Wildshards II','肉盾 II':'Meat Shield II','快速施法 II':'Rapid Casting II','范围扩大 II':'Magnified Area II','焚躯烈焰 III':'Infernal Legion III'};
(async()=>{
 const res=await fetch('https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2/contents/src/Data/Gems.lua?ref=v0.25.0',{headers:{Accept:'application/vnd.github.raw+json'},signal:AbortSignal.timeout(18000)});if(!res.ok)throw Error(res.status);
 const lua=await res.text(),facts={};
 for(const [cn,en] of Object.entries(names)){
  const part=lua.split('name = "'+en+'",')[1]?.split('\n\t},')[0];
  if(!part||part.length>2600)throw Error(en);
  const num=k=>Number(part.match(new RegExp(k+' = (\\d+),'))?.[1]);
  const tier=num('Tier'),max=num('naturalMaxLevel'),color=['Str','Dex','Int'].find(k=>num('req'+k)===100);
  if(!max||!Number.isFinite(tier))throw Error(en);
  facts[cn]={tier,max,color};
 }
 fs.writeFileSync(path.join(__dirname,'gems.json'),JSON.stringify({url,sha256:crypto.createHash('sha256').update(lua).digest('hex'),facts},null,2));console.log(Object.keys(facts).length,'gem records')
})().catch(e=>{console.error(e);process.exitCode=1})

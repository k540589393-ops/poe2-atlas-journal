'use strict';
// Build-time adapter. Only reads source text and public metadata. No upstream code is run.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const pin='dc2a099b925dd3812540d1cf4188a3da0a8f68ea';
const file='renderer/src/web/price-check/trade/pathofexile-trade.ts';
const statsText={spell:'法术伤害提高 #%',cast:'施法速度提高 #%',attackEle:'攻击技能的元素伤害提高 #%',minionDamage:'召唤生物的伤害提高 #%'};
function generate(source,filters,stats){
 const props=source.match(/enum TradePropType\s*\{([^}]+)\}/)?.[1].split(',').map(x=>x.trim());
 const metrics=source.match(/interface FetchResultExtended\s*\{([^}]+)\}/)?.[1]||'';
 const expected={9:'WeaponPhysicalDamage',10:'WeaponElementalDamage',11:'WeaponChaosDamage',12:'WeaponCriticalChance',13:'WeaponSpeed'};
 const colours=source.match(/enum TradeNumberColors\s*\{([^}]+)\}/)?.[1]||'';
 if(!/\bFire\s*=\s*4\b/.test(colours)||!/\bCold\s*=\s*5\b/.test(colours)||!/\bLightning\s*=\s*6\b/.test(colours))
  throw Error('上游元素伤害颜色映射变更，请核对市集面板分项。');
 if(!Object.entries(expected).every(([n,key])=>props?.[n]===key)||!['dps','pdps','edps'].every(key=>metrics.includes(key+'?: number;')))
  throw Error('上游武器面板字段变更，请核对扩展的秒伤读取。');
 const types=filters.result.flatMap(x=>x.filters).find(x=>x.id==='category').option.options;
 const equipment=filters.result.find(x=>x.id==='equipment_filters').filters;
 const rows=stats.result.flatMap(x=>x.entries);
 const keys=new Set([...source.matchAll(/\[ItemCategory\.(\w+),\s*"weapon\.(\w+)"\]/g)].filter(m=>!['Trap','FishingRod'].includes(m[1])).map(m=>m[2]));
 const weaponTypes=Object.fromEntries(types.flatMap(({id,text})=>{
  const suffix=id?.match(/^weapon\.(\w+)$/)?.[1];
  return keys.has(suffix)?[[text,suffix]]:[]
 }));
 if(Object.keys(weaponTypes).length<17||weaponTypes['双手剑']!=='twosword'||weaponTypes['法杖']!=='wand')throw Error('武器类别与国服目录不符，请核对上游结构。');
 const dpsKeys=[],weaponLabels={},weaponStats={};
 for(const match of source.matchAll(/case "item\.(?:total|physical|elemental)_dps":\s*propSet\(\s*query\.filters,\s*"equipment_filters\.filters\.(\w+)\.min"/g)){
  const k=match[1],filter=equipment.find(x=>x.id===k&&x.minMax);
  if(!filter)throw Error('缺少国服装备筛选项 '+k);
  weaponLabels[k]='武器'+filter.text;dpsKeys.push(k);
 }
 if([...dpsKeys].sort().join()!=='dps,edps,pdps')throw Error('上游秒伤字段变更，请重新检查。');
 for(const [key,text] of Object.entries(statsText)){
  const match=rows.filter(x=>x.type==='explicit'&&x.text===text&&/^explicit\.stat_\d+$/.test(x.id));
  if(match.length!==1)throw Error('国服词缀无法唯一匹配 '+text);
  weaponStats[key]=match[0].id;weaponLabels[key]=text.replace('#','');
 }
 return {weaponTypes,weaponStats,dpsKeys,weaponLabels}
}
async function read(url){
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('HTTP '+res.status+' '+url);
 return res.text()
}
async function upstream(){
 try{return await read('https://raw.githubusercontent.com/Kvan7/Exiled-Exchange-2/'+pin+'/'+file)}
 catch{return cp.execFileSync('gh',['api','repos/Kvan7/Exiled-Exchange-2/contents/'+file+'?ref='+pin,'-H','Accept: application/vnd.github.raw+json'],{encoding:'utf8',timeout:15000})}
}
async function main(){
 const api='https://poe.game.qq.com/api/trade2/data/';
 const [src,filters,stats]=await Promise.all([upstream(),read(api+'filters'),read(api+'stats')]);
 const result=generate(src,JSON.parse(filters),JSON.parse(stats));
 const compiled=Object.entries(result).map(([k,v])=>' const '+k+'='+JSON.stringify(v)+';').join('\n');
 const dst=path.join(__dirname,'..','market-core.js'),current=fs.readFileSync(dst,'utf8').replace(/\r\n/g,'\n');
 const block=/\/\/ BEGIN EE2-CN\n[\s\S]*?\/\/ END EE2-CN/;
 if(!block.test(current))throw Error('找不到生成标记。');
 const next=current.replace(block,()=>'// BEGIN EE2-CN\n'+compiled+'\n // END EE2-CN');
 if(process.argv.includes('--write'))fs.writeFileSync(dst,next);
 else if(next!==current)throw Error('上游映射已改变，请核对差异后使用 --write。');
 console.log('EE2 '+pin.slice(0,8)+' / 国服市集 · '+Object.keys(result.weaponTypes).length+' 类武器，'+result.dpsKeys.length+' 种武器秒伤，'+Object.keys(result.weaponStats).length+' 条输出词缀。');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={generate};

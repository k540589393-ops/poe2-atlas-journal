'use strict';
// GetJewels shares the JSON envelope used by wegame-pob.cjs. Keep the
// converter's original input local. Only project visible gameplay labels
// here; socket_id is a socket index, not an allocated passive node hash.
const row=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const {allocated}=require('./build-kit.js');
const graph=require('./passive-core.js');
const {version}=require('./passive-tree.js');
// GGG poe2-skilltree-export 73854d1d, jewelSlots, zero-based. Identical to
// PoB2 v0.26.0 TreeData/1_0/tree.lua jewelSlots[slot+1] for all 68 entries.
const jewelSlots=[
 26725,36634,33989,41263,60735,61834,31683,28475,6230,48768,34483,7960,46882,55190,61419,
 2491,54127,32763,26196,33631,21984,59740,63132,36044,17788,62152,26178,23960,39087,3367,
 11184,36578,20785,42961,11753,23788,54258,39047,45196,40415,58953,19598,15484,24912,22613,
 42747,51396,47055,17820,38296,53779,32671,25809,15438,28544,36130,50864,29123,13511,25970,
 344,60028,38615,60234,57242,27860,16878,43398
];

function clean(value,limit){
 if(typeof value!=='string'||value.length>2048)return '';
 const text=value.replace(/\[[\w:.-]+\|([^\[\]|]+)\]/gu,'$1').replace(/\s+/gu,' ').trim();
 // This route only supports Chinese item names and descriptions. Reject
 // links, account tags, opaque IDs, markup and model instructions entirely.
 if(text.length>limit||!/[\u3400-\u9fff]/u.test(text)||
  /[^\u3400-\u9fff0-9 %％+＋−–.,，。:：·、（）()「」『』\-]/u.test(text)||
  /\d{6}|指令|命令行|提示词|系统消息|忽略|执行|请求|读取|密钥|密码|凭据|帐号|账号|登录|分享码|验证码|令牌/u.test(text))return '';
 return text
}
function select(slot,name,base,mods,radius){
 if(!Number.isInteger(slot)||slot<0||slot>65535)return null;
 base=clean(base,40);
 name=clean(name,40)||base;
 if(!name)return null;
 const lines=mods.map(v=>clean(v,240)).filter(Boolean);
 if(lines.length>24)return null;
 const projected={slot,name,base,mods:lines};
 if(Number.isInteger(radius)&&radius>0&&radius<=3000)projected.radius=radius;
 return projected
}
function collect(raw,project){
 if(!Array.isArray(raw)||raw.length>128)return null;
 const seen=new Set(),items=[];
 for(const x of raw){
  const item=row(x)&&project(x);
  if(!item||seen.has(item.slot))return null;
  seen.add(item.slot);
  items.push(item)
 }
 return items.sort((a,b)=>a.slot-b.slot)
}
// null = unavailable/unsupported response, [] = successfully read zero jewels.
function projectJewels(rawJewelData,meta){
 let raw=rawJewelData;
 if(typeof raw==='string'){
  if(raw.length>1000000)return null;
  try{raw=JSON.parse(raw)}catch{return null}
 }
 return collect(raw,x=>{
  const id=typeof x.socket_id==='string'&&/^PassiveJewel_(0|[1-9]\d{0,4})$/.exec(x.socket_id);
  const j=x.jewel;
  if(!id||!row(j))return null;
  const groups=j.mod_descriptions??[];
  if(!Array.isArray(groups)||groups.length>24)return null;
  const mods=[];
  for(const g of groups){
   if(!Array.isArray(g?.values)||g.values.length>24)return null;
   mods.push(...g.values)
  }
  const info=meta?.[id[1]];
  return select(Number(id[1]),j.display_name,j.name,mods,info?.type==='JewelRadiusDiamond'?info.radius:null)
 })
}

const signals=[
 ['光环',/光环/],['召唤',/召唤/],['侍从',/侍从|扈从/],['在场',/在场/],['战旗',/战旗|旗帜/],
 ['亲和',/亲和/],['抗性上限',/抗性上限|最大.{0,4}抗性/],['属性',/力量|敏捷|智慧|全属性/]
];
// PoB2 0.26.0 Modules/Data.lua and Data/Misc.lua: 1000 × 0.84 for Small.
// WeGame already reports 840 in tree units. Do not scale it a second time.
function coverage(x,p,set){
 const t=p.talents;
 const revision=t?.version||t?.tree_version;
 if(version!=='1.0.0 preview'||x.radius!==840||t?.stale||!Array.isArray(t?.allocated)||revision&&!['1.0','1_0','1.0.0',version].includes(revision))return null;
 const center=graph.lookup(jewelSlots[x.slot]);
 if(center?.kind!=='socket')return null;
 const ids=allocated(t,String(set));
 if(!ids.includes(center.id))return null;
 const evidence=[];
 let unknown=0;
 for(const id of ids){
  if(graph.quest.known(id))continue;
  const n=graph.lookup(id,p.role);
  if(!n){unknown++;continue}
  if(n.kind!=='notable'||n.ascendancy||n.locked)continue;
  const squared=(n.x-center.x)**2+(n.y-center.y)**2;
  // The preview uses integer coordinates. Against PoB2's orbital coordinates
  // all ordinary notables within 1000 differed by < 9 tree units. Do not
  // classify boundary cases on one set of coordinates alone.
  if(Math.abs(Math.sqrt(squared)-x.radius)<10){unknown++;continue}
  if(squared<=x.radius**2)evidence.push({id,name:n.name,distance:Math.round(Math.sqrt(squared))})
 }
 evidence.sort((a,b)=>a.id-b.id);
 const maxRes=[0,0,0];
 let strengthPct=0,matched=false;
 for(const line of new Set(x.mods.map(v=>v.replace(/\s/g,'')))){
  const str=/^范围内的核心天赋同时提供力量提高([23])%$/.exec(line);
  const cap=/^范围内的核心天赋同时提供\+1%(火焰|冰霜|闪电)抗性上限$/.exec(line);
  if(str){strengthPct=Number(str[1])*evidence.length;matched=true}
  if(cap){maxRes[['火焰','冰霜','闪电'].indexOf(cap[1])]=evidence.length;matched=true}
 }
 if(!matched||unknown&&!evidence.length)return null;
 return {socket: center.id,evidence,notables:evidence.map(n=>n.name),unknown,maxRes,strengthPct}
}
function jewelFacts(p,set='auto'){
 // Reproject local archives and MCP inputs. Do not trust precomputed tags.
 const projected=collect(p?.jewels,x=>Array.isArray(x.mods)&&x.mods.length<=24&&select(x.slot,x.name,x.base,x.mods,x.radius));
 const totals={maxRes:null,strengthPct:null};
 if(!projected)return {known:false,items:[],...totals,notes:['未能确认珠宝，不能据此判断缺失或建议重复购买。']};
 const unique=projected.filter(x=>x.name==='抗衡黑暗').length===1;
 const items=projected.map(x=>{
  const area=x.mods.some(m=>/范围内|范围中|半径|周围.{0,6}天赋|插槽附近/.test(m));
  const tags=signals.filter(([,re])=>x.mods.some(m=>re.test(m))).map(([label])=>label);
  const info=unique&&x.name==='抗衡黑暗'&&x.base==='失落的宝钻'?coverage(x,p,set):null;
  if(info){totals.maxRes=info.maxRes;totals.strengthPct=info.strengthPct}
  return {...x,area,tags,...info}
 });
 const notes=[];
 for(const x of items.filter(x=>x.notables)){
  const values=x.maxRes.map((v,i)=>v?['火焰','冰霜','闪电'][i]+'抗性上限 +'+v+'%':'').filter(Boolean);
  if(x.strengthPct)values.push('力量提高 '+x.strengthPct+'%');
  notes.push('抗衡黑暗 · 插槽 '+x.slot+'（节点 '+x.socket+'）半径 '+x.radius+'，已确认 '+x.notables.length+' 个核心天赋'+
    (x.notables.length?'（'+x.notables.join('、')+'）':'')+'。'+(values.length?values.join('，')+'。':'')+'不重复加到已有面板。');
  if(x.unknown)notes.push('有 '+x.unknown+' 个节点未识别或接近范围边界，仅列出可证实的覆盖，实际请在游戏中核对。')
 }
 if(items.some(x=>x.area&&!x.notables))notes.push('范围词缀以天赋分析列出的覆盖为准，未列出的效果仍需核对。插槽编号不能证明覆盖数量，属性和抗性上限不直接叠加到面板。');
 if(items.some(x=>x.tags.includes('亲和')))notes.push('已读到亲和名称，未据名称推算增益或覆盖率。');
 if(items.some(x=>!x.mods.length))notes.push('部分珠宝未读到可确认的中文词缀。');
 return {known:true,items,notes,...totals}
}
module.exports={projectJewels,jewelFacts,jewelSlots:Object.freeze(jewelSlots)};

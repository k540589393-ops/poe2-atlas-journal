'use strict';
// Read only the first visible active-gem tooltip. Never execute page scripts or
// search the surrounding support results, descriptions, ads or level tables.
function check(ok){if(!ok)throw Error('PoE2DB 技能名称、页面标识或机制分段不匹配')}
const chinese=/[\u3400-\u9fff]/;
const entities={nbsp:' ',amp:'&',ndash:'–',mdash:'—',minus:'−',percnt:'%',quot:'"',apos:"'",lt:'<',gt:'>'};
function decode(s){
 return s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
  if(key[0]!=='#')return Object.hasOwn(entities,key)?entities[key]:all;
  const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return n>0&&n<=0x10ffff?String.fromCodePoint(n):''
 })
}
function attrs(raw){
 const out=Object.create(null);
 for(const m of raw.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))
  out[m[1].toLowerCase()]=m[2]??m[3]??m[4]??'';
 return out
}
const has=(node,cls)=>node?.classes?.includes(cls);
const children=(n,cls)=>n.items.filter(x=>has(x,cls));
function one(n,cls){const a=children(n,cls);check(a.length===1);return a[0]}
function rawText(n){return typeof n==='string'?n:n.items.map(rawText).join('')}
const clean=s=>decode(s).replace(/\s+/g,' ').replace(/\s+%/g,'%').trim();
const text=n=>clean(rawText(n));
const voids=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
function ignored(a){
 return 'hidden' in a||a['aria-hidden']==='true'||/(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:[;\s]|$))/i.test(a.style)||
  /(?:^|\s)(?:d-none|collapse|hidden|invisible|secondary|visually-hidden|sr-only|quality-text|qualityMod|secondaryQualityMod|ad|ads|adsbygoogle|advertisement|banner)(?:\s|[-_]|$)/i.test(a.class)
}
function popup(html,name,slug){
 check(typeof html==='string'&&html.length<=10*1024*1024);
 // Bound scanning even for malformed pages. Tags inside quoted attributes are data.
 const source=html.slice(0,512*1024);
 const tags=/<!--[\s\S]*?-->|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'"><])*)>/gi;
 const stack=[];
 let start=0,count=0,heading='',id='',root=null;
 for(let m;(m=tags.exec(source));){
  check(++count<=12000);
  const parent=stack.at(-1);
  if(root&&parent&&!parent.hidden&&m.index>start)parent.items.push(source.slice(start,m.index).replace(/\s+/g,' '));
  start=tags.lastIndex;
  if(!m[2])continue;
  const tag=m[2].toLowerCase();
  if(m[1]){
   if(!root)continue;
   check(parent?.tag===tag);
   stack.pop();
   if(parent===root)return root;
   continue
  }
  if(['script','style','noscript','template','iframe','svg','title','textarea'].includes(tag)){
   if(m[3].endsWith('/'))continue;
   const end=new RegExp('</'+tag+'\\s*>','ig');
   end.lastIndex=start;
   const close=end.exec(source);check(close);
   if(tag==='title'&&!root)heading=clean(source.slice(start,close.index)).split(' - ')[0];
   start=tags.lastIndex=end.lastIndex;
   continue
  }
  const a=attrs(m[3]),classes=(a.class||'').split(/\s+/);
  if(!root){
   if(tag==='a'&&classes.includes('dropdown-item')&&a.href?.startsWith('/cn/'))id=a.href.slice(4);
   if(!classes.includes('newItemPopup')||!classes.includes('GemPopup')||ignored(a))continue;
   check(heading===name&&id===slug);
   root={tag,classes,items:[]};stack.push(root);continue
  }
  if(tag==='br'&&!parent.hidden)parent.items.push('\n');
  if(voids.has(tag))continue;
  const node={tag,classes,items:[],hidden:parent.hidden||ignored(a)};
  if(!node.hidden)parent.items.push(node);
  if(!m[3].endsWith('/'))stack.push(node);
  check(stack.length<48)
 }
 check(false)
}
function label(s){
 check(s.length<=40&&chinese.test(s)&&/^[\u3400-\u9fffA-Za-z0-9 ，·：()（）-]+$/.test(s));
 return s
}
function parseSkillFacts(html,name,slug){
 check(typeof name==='string'&&typeof slug==='string'&&/^[\w-]{1,140}$/.test(slug));
 label(name);
 const root=popup(html,name,slug);
 const h=one(root,'itemHeader'),content=one(root,'content');
 const names=children(h,'itemName'),type=text(one(h,'typeLine'));
 check(names.length===2&&text(names[0])===name&&!type.includes('辅助'));
 const first=children(content,'Stats')[0];check(first);
 const props=children(first,'property').map(text).filter(x=>!/[：:]/.test(x));
 const tags=[...new Set([type,...props].flatMap(s=>s.split(/[,，、]/)).map(x=>label(x.trim())))];
 const weapons=new Set();
 function collect(n){
  for(const x of n.items)if(typeof x!=='string'){
   if(has(x,'ItemClasses'))weapons.add(label(text(x)));
   else collect(x)
  }
 }
 children(first,'requirements').forEach(collect);
 check(tags.length<=20&&weapons.size<=16);
 const parts=[];
 let pending='',sections=0;
 for(const block of content.items){
  if(has(block,'hybridHeader')){
   check(!pending&&++sections<=10);
   pending=label(text(block));continue
  }
  if(!has(block,'Stats'))continue;
  check(first===block||pending);
  const stats=new Set();
  for(const mod of children(block,'explicitMod')){
   for(const line of rawText(mod).split(/\n/)){
    const s=clean(line);
    if(!chinese.test(s)||s.length>96||/[<>]|https?:|www\.|品质额外效果|广告|[\x00-\x1f]/i.test(s))continue;
    if(stats.size<16)stats.add(s)
   }
  }
  // Some minion tabs contain only hidden values or quality bonuses.
  if(stats.size)parts.push({name:pending||'基本',stats:[...stats]});
  pending=''
 }
 check(!pending&&parts.length>0&&parts.length<=10);
 return {name,slug,tags,weapons:[...weapons],parts}
}
module.exports={parseSkillFacts};

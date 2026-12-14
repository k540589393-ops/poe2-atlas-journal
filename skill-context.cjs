'use strict';
// No profile text, link or arbitrary URL is used as a request target.
// The current skill must be equipped. The planner can also resolve an indexed target skill.
const database=require('./poe2db.js');
function chooseSkill(skills,answers={},db=database){
 const names=[...new Set(skills.map(g=>g.name).filter(n=>Object.hasOwn(db.active,n)))];
 let name=answers.主技能;
 if(!name||name==='请根据搭配判断'||name==='未知'){
  const notes=[answers.补充,answers.玩法,answers.备注].filter(Boolean).join(' ');
  const found=names.filter(n=>notes.includes(n));
  name=found.length===1?found[0]:skills.length===1?names[0]:null
 }
 if(!name||!names.includes(name))return null;
 const {slug}=db.active[name];
 if(!/^[a-zA-Z0-9_-]{1,140}$/.test(slug))return null;
 return {name,slug}
}
function localFacts(main,db=database){
 if(!main||!Object.hasOwn(db.skills,main.name))return null;
 const facts=db.skills[main.name].facts;
 return facts?.slug===main.slug&&facts.name===main.name?facts:null
}
function createResolver({db=database,read,parse,clock=Date.now}={}){
 const cache=new Map(),inflight=new Map();
 return async function resolve(main){
  if(!main||!Object.hasOwn(db.active,main.name)||db.active[main.name].slug!==main.slug||!/^[A-Za-z0-9_-]{1,140}$/.test(main.slug))return null;
  const local=localFacts(main,db);
  if(local)return local;
  const key=[db.revision,main.name,main.slug].join('/');
  const hit=cache.get(key);
  if(hit&&clock()<hit.until)return hit.facts;
  if(inflight.has(key))return inflight.get(key);
  if(inflight.size>=2)return null;
  const work=(async()=>{
   let facts=null;
   try{
    const source=read||require('./update-poe2db.cjs').readSkillPage;
    const extract=parse||require('./skill-facts.cjs').parseSkillFacts;
    const page=await source(main.slug,db);
    const result=extract(page,main.name,main.slug);
    if(result.name===main.name&&result.slug===main.slug&&result.parts?.length)facts=result
   }catch{/* A missing page must not block the rest of the build. */}
   if(cache.size>=48)cache.delete(cache.keys().next().value);
   cache.set(key,{facts,until:clock()+(facts?6*3600000:60000)});
   return facts
  })();
  inflight.set(key,work);
  try{return await work}finally{inflight.delete(key)}
 }
}
module.exports={chooseSkill,localFacts,createResolver,resolveSkill:createResolver()};

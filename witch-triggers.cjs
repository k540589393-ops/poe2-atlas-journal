'use strict';
// Read data from the pinned installation. Never evaluate Lua or accept XML from the model.
const fs=require('node:fs'),path=require('node:path'),pob=require('./pob.cjs'),db=require('./poe2db.js');
const check=(ok,msg)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const normalize=x=>x.replace(/[^a-z0-9]/gi,'').toLowerCase();
const drivers=['凛冬之眼','天雷之珠','寒冰弹','电球','冰霜新星','火球','电弧','冰霜飞镖'];
const targets=[...drivers,'彗星落','冰墙','寒霜爆','风暴漩涡','闪电通道','烈炎风暴','雷霆风暴','画地为牢'];
const keys={CoA:'元素异常状态时施放',CoC:'暴击时施放',CoMD:'召唤生物死亡时施放'};
const scenarios=['CoA','CoC','CoA+CoC','CoMD'];
const summon='魔侍神射手';
function catalog(dir=path.join(require('./home.cjs'),'engines','pob26','src','Data')){
 check(fs.existsSync(path.join(dir,'Gems.lua')),'请安装固定版本的 PoB2 计算组件。');
 const read=f=>fs.readFileSync(path.join(dir,f+'.lua'),'utf8').replace(/\r/g,'');
 const gems=read('Gems'),skills=read('Skills/act_int'),out={};
 const blocks=new Map([...skills.matchAll(/^skills\["(\w+)"\] = \{([\s\S]*?)^\}/gm)].map(m=>[m[1],m[2]]));
 const names=new Map([...targets,...Object.values(keys),summon].map(n=>[normalize(db.active[n].slug),n]));
 for(const [,block] of gems.matchAll(/^\t\["Metadata\/Items\/Gems\/SkillGem\w+"\] = \{([\s\S]*?)^\t\},/gm)){
  const field=k=>block.match(new RegExp('\\n\\t\\t'+k+' = "([^"]+)"'))?.[1];
  const name=field('name'),key=names.get(normalize(name||''));
  if(!key||out[key]||!/^[A-Za-z ']+$/.test(name))continue;
  const id=field('grantedEffectId'),variant=field('variantId'),gameId=field('gameId');
  if(!/^\w+$/.test(id||'')||!/^\w+$/.test(variant||'')||!/^Metadata\/Items\/Gems\/SkillGem\w+$/.test(gameId||''))continue;
  const effect=blocks.get(id);
  if(!effect)continue;
  const level=effect.match(/\[17\] = \{ ([^\n]*?levelRequirement = 72,[^\n]*)/)?.[1];
  if(!level)continue;
  const trigger=Object.values(keys).includes(key),cast=Number(effect.match(/\bcastTime = ([\d.]+)/)?.[1]);
  if(trigger){
   const support=blocks.get(field('additionalGrantedEffectId1'));
   if(!support?.includes('"generic_ongoing_trigger_1_maximum_energy_per_Xms_total_cast_time", 10 }'))continue
  }else if(key!==summon&&(!effect.includes('[SkillType.Triggerable] = true')||effect.includes('[SkillType.InbuiltTrigger] = true')||!(cast>0)))continue;
  const xml='<Gem count="1" skillId="'+id+'" gemId="'+gameId+'" variantId="'+variant+'" nameSpec="'+name+'" level="17" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" corrupted="nil"/>';
  out[key]={xml,id,energy:trigger||key===summon?null:Math.round(cast*100),cooldown:Number(level.match(/cooldown = ([\d.]+)/)?.[1]||0),
   reserve:Number(level.match(/spiritReservationFlat = (\d+)/)?.[1]||0),description:effect.match(/description = "([^"]+)"/)?.[1]?.slice(0,380)}
 }
 return out
}
function assemble(code,catalog,route){
 const {xml,level}=pob.decode(code);
 check(level>=72,'本轮用 17 级技能作统一对照，需角色至少 72 级。');
 const {driver,mode,spell,second}=route;
 check(scenarios.includes(mode)&&drivers.includes(driver)&&catalog[driver],'未识别的起手法术或触发模式。');
 const chain=mode.split('+').map((name,i)=>{
  const target=i?second:spell,meta=keys[name];
  check(catalog[meta]&&targets.includes(target)&&catalog[target]&&driver!==target&&(!i||target!==spell),'法术不兼容、未收录或与其他孔位重复。');
  return {name,meta,target}
 });
 const groups=[[driver],...chain.map(c=>[c.meta,c.target])];
 if(mode==='CoMD'){
  check(catalog[summon],'无法核对常驻魔侍。');
  groups.push([summon])
 }
 const template=groups.map(g=>'<Skill enabled="true" mainActiveSkill="'+g.length+'" mainActiveSkillCalcs="'+g.length+'" label="">'+g.map(n=>catalog[n].xml).join('')+'</Skill>').join('');
 check((xml.match(/<SkillSet\s/g)||[]).length===1,'只支持一份当前技能配置。');
 const build=xml.replace(/(<SkillSet [^>]+>)([\s\S]*?)<\/SkillSet>/,(_,s,body)=>{
  const keep=[...body.matchAll(/<Skill\s[^>]*>[\s\S]*?<\/Skill>/g)].filter(m=>/^<Skill\s[^>]*source="Item:/.test(m[0]));
  return s+template+keep.map(m=>m[0]).join('')+'</SkillSet>'
 });
 check(build!==xml,'无法构造隔离技能组。');
 return {build,chain}
}
async function evaluate(code,weaponSet,route,book,verify=()=>{},probe=pob.resourceSnapshot){
 const {build,chain}=assemble(code,book,route);
 const inspect=async(group,key)=>{
  verify();
  const s=await probe({code:build,group,weaponSet});
  verify();check(s.skillId===book[key].id,'触发法术没有被引擎正确选中。');
  return s
 };
 const base=await inspect(1,route.driver);
 const issues=new Set(base.gaps);
 check([base.freeSpirit,base.sheet.Spirit,base.mana,base.manaCost,base.payable].every(Number.isFinite),'缺少资源信息。');
 let cost=base.manaCost;
 const sockets=[];
 for(const [i,c] of chain.entries()){
  const row=await inspect(i+2,c.target),spec=book[c.target];
  check(Number.isFinite(row.manaCost)&&row.manaCost>0&&row.freeSpirit===base.freeSpirit,'触发技能的魔耗或精魂未能确认。');
  row.gaps.forEach(g=>issues.add(g));
  cost+=row.manaCost;
  sockets.push({...c,energy:spec.energy,cooldown:spec.cooldown,mana:row.manaCost,baseReserve:book[c.meta].reserve})
 }
 if(cost>base.payable)issues.add('起手与各触发一次的总消耗超过可支付魔力');
 if(base.freeSpirit>=base.sheet.Spirit)issues.add('未检测到精魂保留');
 return {driver:route.driver,mode:route.mode,sockets,spirit:base.sheet.Spirit,free:base.freeSpirit,mana:base.mana,
   entry:base.manaCost,cost,life:base.life,es:base.es,requirements:base.requirements,issues:[...issues]}
}
module.exports={catalog,assemble,evaluate,drivers,targets,keys,scenarios};

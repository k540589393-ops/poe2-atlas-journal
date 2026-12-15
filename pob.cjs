'use strict';
const path=require('node:path'),fs=require('node:fs'),{execFile}=require('node:child_process');
const {inflateSync}=require('node:zlib');
const root=path.join(__dirname,'engines','pob26');
const example='<PathOfBuilding2><Build level="81" targetVersion="0_1" mainSocketGroup="1"/><Skills><Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="Spark" gemId="Metadata/Items/Gems/SkillGemSpark" variantId="Spark" level="17" quality="0" enabled="true"/></Skill></Skills></PathOfBuilding2>';
const engine='Path of Building 2 v0.26.0 · 3d6df1a6 / MCP 3432c48c';
const fields={life:['to maximum Life',2000],fire:['% to Fire Resistance',150],cold:['% to Cold Resistance',150],light:['% to Lightning Resistance',150],chaos:['% to Chaos Resistance',150]};
function requireInput(ok,message){
 if(!ok)throw Object.assign(Error(message),{publicMessage:message})
}
function decode(code){
 requireInput(typeof code==='string'&&code.length<=600000,'请粘贴 PoB2 导出码或 XML，最多 60 万字符。');
 let xml=code.trim().replace(/^<\?xml[^>]*>\s*/,'');
 if(!xml.startsWith('<')){
  const compact=xml.replace(/\s/g,'');
  requireInput(/^[A-Za-z0-9_+/=-]{8,600000}$/.test(compact),'仅接受 PoB2 导出码或 XML。网页链接和 WeGame 分享码不能直接用于此项。');
  try{xml=inflateSync(Buffer.from(compact,'base64url'),{maxOutputLength:1200000}).toString('utf8').trim().replace(/^<\?xml[^>]*>\s*/,'')}
  catch{requireInput(false,'PoB2 导出码无效或解压后过大。')}
 }
 requireInput(/^<PathOfBuilding2>\s*<Build\s/.test(xml)&&xml.endsWith('</PathOfBuilding2>')&&!/[<][!?]|[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(xml)&&xml.split('<Build ').length<=2,'请使用完整的 PoB2 构筑，暂不支持外部声明或其他 XML 格式。');
 const build=xml.match(/<Build\s[^>]*>/)?.[0]||'';
 const level=Number(build.match(/\slevel="(\d{1,3})"/)?.[1]);
 requireInput(level>=1&&level<=100&&/\stargetVersion="0_1"/.test(build)&&/<Skills[\s>]/.test(xml)&&/<Gem\s/.test(xml),'构筑版本或等级不兼容，或缺少技能组。');
 return {xml,level}
}
function prepare(data){
 requireInput(data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).every(k=>['code','upgrade'].includes(k)||Object.hasOwn(fields,k)),'不支持此试算参数。');
 const {xml,level}=decode(data.code);
 requireInput(data.upgrade===undefined||typeof data.upgrade==='boolean','请确认是否升级技能。');
 const mods=[],changes={upgrade:!!data.upgrade};
 for(const [k,[text,max]] of Object.entries(fields)){
  const n=data[k]===undefined?0:data[k];
  requireInput(Number.isInteger(n)&&Math.abs(n)<=max,'请核对生命和抗性差值范围。');
  if(!n)continue;
  changes[k]=n;
  mods.push((n>0?'+':'')+n+(text.startsWith('%')?'':' ')+text)
 }
 requireInput(changes.upgrade||mods.length,'请至少选择一项改动。');
 return {changes,request:{id:1,cmd:'atlas_compare',level,xml,upgrade:changes.upgrade,mods:mods.join('\n')}}
}
function report(response,request,changes){
 const r=response?.result;
 requireInput(response?.ok&&response.id===1&&r?.level===request.level,response?.error==='gem'?'仅支持主技能组内唯一启用、可升至下一等级的主动宝石。可取消升一级后单独测试防御。':'PoB2 无法识别这份构筑或主技能，请在对应版本打开并重新导出。');
 requireInput(!changes.upgrade||r.upgrade?.to===r.upgrade?.from+1,'主技能升级未生效。');
 const delta={},base=r.before?.map;
 for(const [scene,enemy] of [['map','None'],['boss','Boss']]){
  const a=r.before?.[scene],b=r.after?.[scene];
  for(const row of [a,b]){
   requireInput(row?.enemy===enemy&&row.skillId&&row.skillId===base.skillId&&row.group===base.group&&row.weaponSet===base.weaponSet&&row.tree===base.tree&&Number.isFinite(row.pools?.Life),'试算结果不完整或主技能、武器组、天赋版本不一致。');
   if(row.unsupported||!Number.isFinite(row.dps)||row.dps<=0)row.dps=null;
  }
  const pct=(x,y)=>Number.isFinite(x)&&x>0&&Number.isFinite(y)?(y/x-1)*100:null;
  delta[scene]={dpsPct:pct(a.dps,b.dps),ehpPct:pct(a.pools.TotalEHP,b.pools.TotalEHP)}
 }
 return {engine,changes,delta,...r,example:request.xml===example,
  limits:'仅计算导入的 PoB2 主技能 CombinedDPS 和该配置下的防御，保留原有增益和敌人参数。未校准国服伤害、实战覆盖率和多单位总伤。未校验改动所需等级、属性、精魂和预算。'}
}
let running=false;
async function compare(data,dir=root){
 const {request,changes}=prepare(data);
 const exe=path.join(dir,'runtime','AtlasEngine.exe');
 requireInput(fs.existsSync(exe),'尚未安装 PoB2。请在手记目录运行 node tools/setup-pob.cjs。');
 requireInput(!running,'计算引擎正在使用中，请稍后再试。');
 running=true;
 try{
  const raw=await new Promise((resolve,reject)=>{
   const child=execFile(exe,[],{cwd:dir,windowsHide:true,timeout:35000,maxBuffer:4*1024*1024,env:{SystemRoot:process.env.SystemRoot,CI:'true'}},
    (err,out)=>err?reject(err):resolve(out));
   child.stdin.on('error',reject);
   child.stdin.end(JSON.stringify(request)+'\n')
  });
  return report(JSON.parse(raw),request,changes)
 }catch(e){if(e.publicMessage)throw e;requireInput(false,'引擎超时或无法完成计算，请核对 PoB2 安装和构筑版本。')}
 finally{running=false}
}
module.exports={prepare,decode,compare,report,example,engine};

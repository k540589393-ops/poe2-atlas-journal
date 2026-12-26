'use strict';
const {checkedEvidence}=require('./wegame-pob.cjs');

// Keep the same bounds as the engine audit and copy only the three numbers.
// In particular, neither the converter payload nor the quote tickets belong
// in the model prompt, the search response or the error message.
function triple(value){
 if(['Str','Dex','Int'].every(k=>Number.isSafeInteger(value?.[k])&&value[k]>=0&&value[k]<=100000)){
  return {str:value.Str,dex:value.Dex,int:value.Int}
 }
}
function attach(ctx,card,input){
 const key=input.pobKey;
 if(input.evidence===false||key==null)return;
 if(typeof key!=='string'||!key){
  const message='PoB2 试算已失效，请重新计算或移除它后再联查。';
  throw Object.assign(Error(message),{publicMessage:message})
 }
 // The server owns the evidence and rechecks any underlying market tickets
 // across both model calls, every retry and the stock recovery path.
 return attachChecked(ctx,()=>checkedEvidence(card,key),input)
}
// Trusted in-process callbacks only. Reuse the same proof when a confirmed
// basket is split into individual swaps and recombined with a new staff.
function attachChecked(ctx,checkEvidence,input){
 if(checkEvidence==null)return;
 ctx.checkEvidence=checkEvidence;
 const data=ctx.checkEvidence(),env=data?.模拟环境,set=data?.武器组;
 const {facts}=ctx;
 const skip=reason=>{
  const note='未采用 PoB2 宝石需求，'+reason+'。仍按已识别的装备和技能核对。';
  facts.PoB2改前={说明:note};
  return note
 };
 if(set!==1&&set!==2)return skip('试算武器组不明确');
 if([facts.武器组,ctx.c?.set].some(group=>group&&group!=='auto'&&group!==String(set)))return skip('试算与联查的武器组不一致');
 if(env?.模拟关闭!=null&&(!Array.isArray(env.模拟关闭)||env.模拟关闭.length))return skip('试算包含模拟关闭的技能');
 const before=env?.本体属性?.before,gems=triple(before?.gems),supports=triple(before?.supports),owner=triple(before?.owner);
 if(!gems&&!supports)return skip('试算缺少完整的改前宝石需求');
 // The engine's gems row already includes supports and nested trigger gems.
 // It owns the Squire split. Never infer a split here or keep an old item's
 // requirement by folding the full owner row into the fixed gem minimum.
 const req=Object.fromEntries(['str','dex','int'].map(k=>[k,Math.max(gems?.[k]??0,supports?.[k]??0)]));
 const scope=(['1','2'].includes(input.strategy?.weaponSet)?'':'自动选组，')+'PoB2 仅核对第 '+set+' 武器组';
 const label=x=>'力量 '+x.str+'、敏捷 '+x.dex+'、智慧 '+x.int;
 const coverage=gems?'本体主动与辅助宝石（含触发的子技能）':'辅助宝石，主动宝石需求未由此次试算核实';
 const note=scope+'的改前'+coverage+'。每步至少保留'+label(req)+'。'+
  (owner?'改前本体总需求为'+label(owner)+'，可能随卸装改变，仅供参考。':'');
 facts.PoB2改前={武器组:set,...(gems?{本体宝石最高需求:gems}:{}),...(supports?{辅助宝石总需求:supports}:{}),
  ...(owner?{本体总需求仅参考:owner}:{}),
  说明:scope+'的改前'+coverage+'。各类宝石与其他需求逐项取最大值，每步均须满足。本体总需求可能随卸装改变，不作为固定下限。'};
 // A slot-less retained skill is never dropped with an old item. The shared
 // verifier, swap-order search and retry direction all consume this list.
 const base=ctx.r.activeRequirements;
 const name='PoB2 第 '+set+' 组'+(gems?'本体宝石最高需求':'辅助宝石总需求');
 ctx.r.activeRequirements=()=>[...base(),{slot:null,name,req:{...req,level:0}}];
 for(const k of Object.keys(req)){
  facts.已识别需求[k]=Math.max(facts.已识别需求[k],req[k]);
  facts.目标[k]=Math.max(facts.目标[k],req[k]);
  const point=facts.天赋试算?.[k];
  if(point){
   point.低于当前装备技能要求=Math.max(0,facts.已识别需求[k]-point.试算值);
   point.目标差额=Math.max(0,facts.目标[k]-point.试算值)
  }
 }
 return note
}
module.exports={attach,attachChecked};

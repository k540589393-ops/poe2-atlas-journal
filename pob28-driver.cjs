'use strict';
// This is a one-way transform of the installed 0.26 adapter. Never patch
// the installed driver or accept arbitrary Lua as a replacement adapter.
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const path=require('node:path');
// LF SHA-256 of MCP 3432c48c with tools/pob/compare.lua inserted by setup-pob.
const digest='ba315c5842dd47449f90192b127f47789bc57be1ace5bc30989e73218d0bc7ac';
function driver28(oldDriverText){
 const code=typeof oldDriverText==='string'?oldDriverText.replaceAll('\r\n','\n'):'';
 if(createHash('sha256').update(code).digest('hex')!==digest)
  throw Error('无法识别原有 PoB2 驱动，请核对已安装的 v0.26.0 与手记适配器。');
 const helpers=readFileSync(path.join(__dirname,'tools/pob/adapter28.lua'),'utf8').replaceAll('\r\n','\n');
 // Keep the common actions and actual engine-selected main group intact.
 // The pinned 0.28 tree owns campaign rewards, including variant choices.
 const patched=code
  .replace('function handlers.atlas_compare(req)',()=>helpers+'\nfunction handlers.atlas_compare(req)')
  .replace(/ local mods = input\.customMods[\s\S]*?(?= if req\.minion and not bindUnit)/,()=>
   ' cfg.input = input\n'+
   ' local questNodes,reason=readQuests28(req,input)\n'+
   ' if not questNodes then return nil,reason end\n'+
   ' local blocks=cfg.configSets[cfg.activeConfigSetId].customModsList\n'+
   ' local hadMods=hasMods28(blocks,input)\n')
  .replace(/ -- Sample only unresolved Act 4 rewards[\s\S]*?(?= local singleCost\n)/,'')
  .replace('freeSpirit=num(output.SpiritUnreserved),','freeSpirit=num(output.SpiritUnreserved), spiritCosts=spiritCosts28(output), grantedNodes=granted28(),')
  .replace('if req.mods ~= "" then input.customMods=mods.."\\n"..req.mods record("mods") end',
   'if req.mods ~= "" then table.insert(blocks,{title="Atlas",enabled=true,text=req.mods}) record("mods") end')
  .replace('return {before=before,after=after,checkpoints=checkpoints,',
   'if not sameQuests28(questNodes) then return nil,"tree28" end\n return {questNodes=questNodes,before=before,after=after,checkpoints=checkpoints,')
  .replace('trials=trials,','trials={},')
  .replace('applied=applied, supports=supports,upgrade=upgrade, hasCustomMods=mods:match("%S")~=nil',
   'applied=0, supports=supports,upgrade=upgrade, hasCustomMods=hadMods');
 if(patched.includes('data.questRewards')||!patched.includes('questNodes=questNodes')||!patched.includes('hasCustomMods=hadMods'))
  throw Error('PoB2 v0.28.0 适配器构建失败。');
 return patched
}
module.exports={driver28};

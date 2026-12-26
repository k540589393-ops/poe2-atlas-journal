'use strict';
// This is a one-way transform of the installed 0.26 adapter. Never patch
// the installed driver or accept arbitrary Lua as a replacement adapter.
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const path=require('node:path');
// LF SHA-256 of MCP 3432c48c with tools/pob/compare.lua inserted by setup-pob.
const digest='ba315c5842dd47449f90192b127f47789bc57be1ace5bc30989e73218d0bc7ac';
// Reuse the exact upstream attribute calculation on a filtered copy of
// the requirement list. The upstream code stays in the local installation.
function requirementBlock(bytes){
 if(!Buffer.isBuffer(bytes)||createHash('sha256').update(bytes).digest('hex')!=='75faf33943c3b76ceba93dcdb05b184d32a8750dd7d6f61b6afcd1521e025630')
  throw Error('PoB2 0.28.0 属性需求源码校验失败。');
 const source=bytes.toString('utf8');
 const start=source.indexOf('-- Process attribute requirements');
 const end=source.indexOf('-- Calculate number of active heralds and auras affecting self',start);
 if(start<0||end<=start)throw Error('没有找到对应版本的需求计算。');
 return source.slice(start,end)
}
// PoB2 v0.28 ConfigOptions adds these entries to the enemy, not the
// player's defensive sheet. Tabulate omits real zeroes and Sum returns
// zero for missing entries, so first verify the source in ModDB.mods.
const enemies28=String.raw`
local function enemyDefense28(scene,skill,output,result)
 local env=build.calcsTab.mainEnv
 local db=env.enemyDB
 if env.mode~="MAIN" or env.configInput.enemyIsBoss~=scene or db~=env.enemy.modDB or not db.mods then return nil end
 local function configured(key,source)
  for _,mod in ipairs(db.mods[key] or {}) do
   if mod.type=="BASE" and mod.source==source and not mod[1] and mod.flags==0 and mod.keywordFlags==0 and num(mod.value) then
    return num(db:Sum("BASE",{source=source},key))
   end
  end
 end
 local base={armour=configured("Armour","Config"),evasion=configured("Evasion","Config"),
  physicalReduction=configured("PhysicalDamageReduction","EnemyConfig")}
 local resist,hit={},{}
 local misc=env.data.misc
 -- Generic resistance on the final enemy DB. Follow CalcOffence's
 -- calcResistForType with no skill flags, before the per-hit branch.
 local function general(kind,raw)
  local key=kind.."Resist"
  local other=kind~="Chaos" and "ElementalResist" or nil
  local n=db:Override(nil,key)
  if not n then
   if env.modDB:Flag(nil,"Enemy"..key.."EqualToYours") then
    n=env.player.output[key]
   elseif env.partyMembers.modDB:Flag(nil,"Enemy"..key.."EqualToYours") then
    n=env.partyMembers.output[key]
   elseif raw~=nil or #db:Tabulate("BASE",nil,key,other)>0 then
    n=db:Sum("BASE",nil,key,other)*math.max(calcLib.mod(db,nil,key,other),0)
   end
  end
  if not num(n) then return nil end
  local cap=misc.EnemyMaxResist
  if not db:Flag(nil,"DoNotChangeMaxResFromConfig") and num(env.configInput["enemy"..key]) then
   cap=math.min(math.max(env.configInput["enemy"..key],cap),misc.MaxResistCap)
  end
  return num(math.max(math.min(n,cap),misc.ResistFloor))
 end
 for _,kind in ipairs({"Fire","Cold","Lightning","Chaos"}) do
  local k=kind:lower()
  base[k]=configured(kind.."Resist","EnemyConfig")
  resist[k]=general(kind,base[k])
 end
 -- Only the non-critical hit pass with a real damage component. PoB's
 -- final EffMult already accounts for resistance and damage-taken mods.
 if not result.unsupported and skill.actor==env.player and not output.Minion and
   ((result.dps and result.dps>0) or (result.averageDamage and result.averageDamage>0)) then
  local mh=output.MainHand and next(output.MainHand) and output.MainHand
  local oh=output.OffHand and next(output.OffHand) and output.OffHand
  if not (mh and oh) then
   local stats=mh or oh or output
   for _,kind in ipairs({"Physical","Fire","Cold","Lightning","Chaos"}) do
    local avg=num(stats[kind.."HitAverage"])
    if avg and avg>0 then hit[kind:lower()]=num(stats[kind.."EffMult"]) end
   end
  end
 end
 return {level=num(env.enemyLevel),base=next(base) and base,resist=next(resist) and resist,playerHit=next(hit) and hit}
end
`;
function driver28(oldDriverText,perform){
 const code=typeof oldDriverText==='string'?oldDriverText.replaceAll('\r\n','\n'):'';
 if(createHash('sha256').update(code).digest('hex')!==digest)
  throw Error('无法识别原有 PoB2 驱动，请核对已安装的 v0.26.0 与手记适配器。');
 const helpers=readFileSync(path.join(__dirname,'tools/pob/adapter28.lua'),'utf8').replaceAll('\r\n','\n')+
  '\n'+readFileSync(path.join(__dirname,'tools/pob/requirements28.lua'),'utf8').replaceAll('\r\n','\n')
   .replace('-- INSERT PINNED CALCPERFORM',()=>requirementBlock(perform));
 // Keep the common actions and actual engine-selected main group intact.
 // The pinned 0.28 tree owns campaign rewards, including variant choices.
 const patched=code
  .replace('function handlers.atlas_compare(req)',()=>helpers+enemies28+'\nfunction handlers.atlas_compare(req)')
  .replace(/ local mods = input\.customMods[\s\S]*?(?= if req\.minion and not bindUnit)/,()=>
   ' cfg.input = input\n'+
   ' local questNodes,reason=readQuests28(req,input)\n'+
   ' if not questNodes then return nil,reason end\n'+
   ' local blocks=cfg.configSets[cfg.activeConfigSetId].customModsList\n'+
   ' local hadMods=hasMods28(blocks,input)\n')
  .replace(/ -- Sample only unresolved Act 4 rewards[\s\S]*?(?= local singleCost\n)/,'')
  .replace('local unsupported = flags.minion','local unsupported = isSquire28(sg) or flags.minion')
  // CalcOffence uses the final skillData.showAverage, not the cached flag,
  // to choose the base of CombinedDPS. Never infer the unit from equality.
  .replace('if not unsupported then result.dps=stats.offense.CombinedDPS end',()=>
   'local data28=skill.skillData\n'+
   '  local flags28=safeget(skill,"activeEffect","statSet","skillFlags") or {}\n'+
   '  if not data28 or data28.triggered or flags28.triggered or flags28.disable or flags28.minion or flags28.totem or flags28.mine or flags28.trap then result.unsupported=true end\n'+
   '  if not result.unsupported then\n'+
   '   result.showAverage=data28.showAverage and true or false\n'+
   // Bell placement cooldown cannot stand in for the actual striking rate.
   '   if effect.id=="TempestBellPlayer" then\n'+
   '    result.statSet=safeget(skill,"activeEffect","statSet","index")\n'+
   '    if result.statSet==2 or result.statSet==3 then result.averageDamage=num(output.AverageDamage) end\n'+
   '   elseif result.showAverage then result.averageDamage=num(output.AverageDamage)\n'+
   '   else result.dps=num(stats.offense.CombinedDPS) end\n'+
   '  end\n'+
   '  result.enemyDefense=enemyDefense28(enemy,skill,output,result)')
  // CalcPerform emits a zero String marker but no number for a zero requirement.
  .replace(/num\(output\.Req(Str|Dex|Int)\)/g,'(num(output.Req$1) or (output.Req$1String==0 and 0 or nil))')
  .replace('levelRequirements=levelRequirements(),','levelRequirements=levelRequirements(), owners=owners28(output), squireGroup=isSquire28(sg) or nil,')
  .replace('freeSpirit=num(output.SpiritUnreserved),','freeSpirit=num(output.SpiritUnreserved), spiritCosts=spiritCosts28(output), grantedNodes=granted28(),')
  .replace('if req.mods ~= "" then input.customMods=mods.."\\n"..req.mods record("mods") end',
   'if req.mods ~= "" then table.insert(blocks,{title="Atlas",enabled=true,text=req.mods}) record("mods") end')
  .replace('return {before=before,after=after,checkpoints=checkpoints,',
   'if not sameQuests28(questNodes) then return nil,"tree28" end\n return {questNodes=questNodes,before=before,after=after,checkpoints=checkpoints,')
  .replace('trials=trials,','trials={},')
  .replace('applied=applied, supports=supports,upgrade=upgrade, hasCustomMods=mods:match("%S")~=nil',
   'applied=0, supports=supports,upgrade=upgrade, hasCustomMods=hadMods');
 if(patched.includes('data.questRewards')||!patched.includes('questNodes=questNodes')||!patched.includes('hasCustomMods=hadMods')||
  !patched.includes('owners=owners28(output)')||!patched.includes('local unsupported = isSquire28(sg)')||!patched.includes('Process attribute requirements')||
  !patched.includes('result.averageDamage=num(output.AverageDamage)')||!patched.includes('result.enemyDefense=enemyDefense28('))
  throw Error('PoB2 v0.28.0 适配器构建失败。');
 return patched
}
module.exports={driver28};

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

-- CalcTriggers.isTriggered and isUseSource distinguish a triggerable
-- player skill (e.g. Spark) from a trigger, proxy or socketed meta spell.
local function indirect28(skill,output)
 local types,data=skill.skillTypes or {},skill.skillData or {}
 if types[SkillType.UsedByProxy] or types[SkillType.OtherThingUsesSkill] or types[SkillType.InbuiltTrigger] or
  types[SkillType.Triggered] or data.triggeredByUnique or data.triggered or data.triggeredOnDeath or
  data.triggerSourceUUID or output.SkillTriggerRate or skill.activeEffect.grantedEffect.triggered or
  safeget(skill,"activeEffect","srcInstance","triggered") then return true end
 for _,gem in ipairs(safeget(skill,"socketGroup","gemList") or {}) do
  if gem.enabled and safeget(gem,"gemData","grantedEffect","skillTypes",SkillType.Meta) then return true end
 end
 return false
end
local function playerHitStats28(scene,skill,flags,output,result)
 local env=build.calcsTab.mainEnv
 local types=skill.skillTypes
 if result.unsupported or result.squireGroup or output.Minion or skill.actor~=env.player or not env.mode_effective or
  env.mode~="MAIN" or env.configInput.enemyIsBoss~=scene or not flags.hit or flags.fakeHit or flags.monsterExplode or
  not types or not types[SkillType.Hit] or types[SkillType.Minion] or types[SkillType.Meta] then return nil end
 if not ((result.dps and result.dps>0) or (result.averageDamage and result.averageDamage>0)) then return nil end
 -- CalcOffence combines HitChance and CritChance in different ways for
 -- dual wield. A spell's AccuracyHitChance is a placeholder, even if
 -- Accuracy is populated. Read each actual damage pass and nothing else.
 local function pass(s)
  if not s or not num(s.AverageHit) or s.AverageHit<=0 or not num(s.HitChance) then return nil end
  local r={hitChance=s.HitChance,enemyBlockChance=num(s.enemyBlockChance),
   preEffectiveCritChance=num(s.PreEffectiveCritChance),critChance=num(s.CritChance)}
  if r.critChance and r.critChance>0 then r.critMultiplier=num(s.CritMultiplier) end
  if flags.attack then r.accuracy=num(s.Accuracy) r.accuracyHitChance=num(s.AccuracyHitChance) end
  return r
 end
 if flags.attack and not flags.spell and types[SkillType.Attack] then
  local main=flags.weapon1Attack and pass(output.MainHand) or nil
  local off=flags.weapon2Attack and pass(output.OffHand) or nil
  if (flags.weapon1Attack and not main) or (flags.weapon2Attack and not off) or not (main or off) then return nil end
  return {kind="attack",main=main,off=off}
 elseif flags.spell and not flags.attack and types[SkillType.Spell] then
  local spell=pass(output)
  if spell then return {kind="spell",spell=spell} end
 end
end

-- CalcOffence sets StoredCombinedAvg before mitigation. The later
-- HitAverage and CritAverage fields, per pass, are the ones it actually
-- combines for AverageHit. Never partition a DPS or damage-over-time total.
local function playerHitDamage28(skill,flags,output,result)
 local hits=result.playerHitStats
 if not hits then return nil end
 local types=skill.skillTypes
 if types[SkillType.HasReservation] or types[SkillType.Persistent] or types[SkillType.Aura] or
   types[SkillType.OngoingSkill] or types[SkillType.Buff] or flags.dotOnly or flags.triggered then return nil end
 local source=safeget(skill,"socketGroup","source")
 if type(source)=="string" and source:match("^Tree:") then return nil end
 local elements={"Physical","Fire","Cold","Lightning","Chaos"}
 local function pass(s)
  local normal,critical,conversion={},{},{}
  for _,kind in ipairs(elements) do
   local k=kind:lower()
   normal[k]=num(s[kind.."HitAverage"])
   critical[k]=num(s[kind.."CritAverage"])
   -- Final conversion fractions, not gainTable. A conversion rule alone
   -- is insufficient evidence if this hand has no damage of that origin.
   local table28=safeget(skill,"conversionTable",kind)
   local base=num(s[kind.."MaxBase"])
   if not skill.skillData.unscalableDamage and base and base>0 and table28 and num(table28.mult) and table28.mult<1 then
    local dst={remaining=table28.mult,base=base}
    for _,to in ipairs(elements) do
     dst[to:lower()]=num(table28[to])
    end
    conversion[k]=dst
   end
  end
  return {averageHit=num(s.AverageHit),averageDamage=num(s.AverageDamage),
   normal=normal,critical=critical,conversion=next(conversion) and conversion}
 end
 local r={kind=hits.kind,averageDamage=num(output.AverageDamage)}
 if hits.main then r.main=pass(output.MainHand) end
 if hits.off then r.off=pass(output.OffHand) end
 if hits.spell then r.spell=pass(output) end
 if hits.main and hits.off then
  if not flags.bothWeaponAttack then return nil end
  r.dualMode=skill.skillData.combinesHitsWhenDualWielding and "sum" or "mean"
 end
 return r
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
   '  if not data28 or indirect28(skill,output) or flags28.triggered or flags28.disable or flags28.minion or flags28.totem or flags28.mine or flags28.trap then result.unsupported=true end\n'+
   '  if not result.unsupported then\n'+
   '   result.showAverage=data28.showAverage and true or false\n'+
   // Bell placement cooldown cannot stand in for the actual striking rate.
   '   if effect.id=="TempestBellPlayer" then\n'+
   '    result.statSet=safeget(skill,"activeEffect","statSet","index")\n'+
   '    if result.statSet==2 or result.statSet==3 then result.averageDamage=num(output.AverageDamage) end\n'+
   '   elseif result.showAverage then result.averageDamage=num(output.AverageDamage)\n'+
   '   else result.dps=num(stats.offense.CombinedDPS) end\n'+
   '  end\n'+
   '  result.resistCaps,result.armourSockets=armour28(output)\n'+
   '  result.enemyDefense=enemyDefense28(enemy,skill,output,result)\n'+
   '  result.playerHitStats=playerHitStats28(enemy,skill,flags28,output,result)\n'+
   '  result.playerHitDamage=playerHitDamage28(skill,flags28,output,result)')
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
  !patched.includes('result.averageDamage=num(output.AverageDamage)')||!patched.includes('result.enemyDefense=enemyDefense28(')||
  !patched.includes('result.playerHitStats=playerHitStats28(')||!patched.includes('result.playerHitDamage=playerHitDamage28('))
  throw Error('PoB2 v0.28.0 适配器构建失败。');
 return patched
}
module.exports={driver28};

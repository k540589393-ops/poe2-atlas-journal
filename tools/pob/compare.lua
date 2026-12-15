-- Inserted before the pinned MCP driver's main loop at local setup time.
-- Both scenarios use the same build, equipment, loadout and buffs.
function handlers.atlas_compare(req)
 local baseline,err = handlers.import_build({xml=req.xml})
 if not baseline then return nil,err end
 if build.targetVersion ~= liveTargetVersion or build.characterLevel ~= req.level then
  return nil,"incompatible"
 end
 local cfg = build.configTab
 local input = cfg.configSets[cfg.activeConfigSetId].input
 local mods = input.customMods or ""
 cfg.input = input
 local applied=0
 for _,choice in ipairs(req.baseline or {}) do
  for _,quest in ipairs(data.questRewards) do
   if quest.Info==choice.name and quest.Options and quest.Options[choice.index] then
    local key="quest"..quest.Description..quest.Area..quest.Info
    if input[key] and input[key]~="" and input[key]~="None" then return nil,"reward" end
    input[key]=quest.Options[choice.index]
    applied=applied+1
    break
   end
  end
 end
 local function snapshot(enemy)
  input.enemyIsBoss = enemy
  local control = cfg.varControls.enemyIsBoss
  for i,entry in ipairs(control.list) do
   if entry.val == enemy then control.selIndex = i end
  end
  recalc()
  local sg = resolve_group({})
  if not sg or not sg.enabled then error("no group") end
  local active = sg.displaySkillList and sg.displaySkillList[sg.mainActiveSkill or 1]
  local effect = safeget(active,"activeEffect","grantedEffect")
  local skill = safeget(build,"calcsTab","mainEnv","player","mainSkill")
  local actual = safeget(skill,"activeEffect","grantedEffect")
  if not effect or not actual or effect.id ~= actual.id then error("no main skill") end
  local flags = skill.skillFlags or {}
  local unsupported = flags.minion or flags.triggered or flags.totem or flags.mine or flags.trap
      or skill.minion or safeget(build,"calcsTab","mainOutput","Minion")
  for _,g in ipairs(sg.gemList or {}) do
   if g.enabled and safeget(g,"gemData","grantedEffect","id")==effect.id
       and safeget(g,"gemData","tags","minion") then unsupported=true end
  end
  local d = handlers.get_defenses()
  local stats = handlers.calc_stats()
  local output=build.calcsTab.mainOutput
  local sheet={}
  for _,key in ipairs({"Str","Dex","Int","Spirit","FireResist","ColdResist","LightningResist","ChaosResist"}) do
   sheet[key]=num(output[key])
  end
  local result = {
   skill=effect.name, skillId=effect.id, group=build.mainSocketGroup,
   pools=stats.defense, sheet=sheet, maximumHit=d.MaximumHitTaken, enemy=enemy,
   unsupported=unsupported and true or false,
   tree=safeget(build,"spec","treeVersion"), weaponSet=safeget(build,"calcsTab","mainEnv","weaponSet")
  }
  if not unsupported then result.dps=stats.offense.CombinedDPS end
  return result
 end
 local function both()
  return {map=snapshot("None"), boss=snapshot("Boss")}
 end
 -- Sample only unresolved Act 4 rewards, including the unclaimed case.
 -- Restore every option before collecting either actual comparison.
 local trials={}
 if req.probe and #req.probe>0 and #req.probe<=4 then
  local function visit(n,choice)
   if n>#req.probe then
    local row=snapshot("None")
    local s=row.sheet
    s.Life=row.pools.Life
    s.Mana=row.pools.Mana
    s.EnergyShield=row.pools.EnergyShield
    table.insert(trials,{choice=choice,sheet=s})
    return
   end
   for _,q in ipairs(data.questRewards) do
    if q.Info==req.probe[n] and q.Options and #q.Options==2 then
     local k="quest"..q.Description..q.Area..q.Info
     local previous=input[k]
     if previous and previous~="" and previous~="None" then return end
     for i=0,2 do
      input[k]=q.Options[i] or previous
      visit(n+1,choice..i)
     end
     input[k]=previous
     return
    end
   end
  end
  visit(1,"")
 end
 local before=both()
 local upgrade
 if req.upgrade then
  local sg,gi = resolve_group({})
  local chosen
  for i,g in ipairs(sg.gemList or {}) do
   if g.enabled and g.gemData and g.gemData.grantedEffect and not g.gemData.grantedEffect.support then
    if chosen or g.gemData.grantedEffect.id ~= before.map.skillId then return nil,"gem" end
    chosen=i
   end
  end
  if not chosen then return nil,"gem" end
  local gem = sg.gemList[chosen]
  local old=gem.level
  if not old or old<1 or old >= math.min(20,gem.gemData.naturalMaxLevel or 20) then return nil,"gem" end
  local change=handlers.set_gem({group=gi,gemIndex=chosen,level=old+1})
  if not change or change.gem.level ~= old+1 then return nil,"gem" end
  upgrade={from=old,to=old+1}
 end
 if req.mods ~= "" then input.customMods=mods.."\n"..req.mods end
 local after=both()
 return {before=before,after=after,trials=trials,level=baseline.level,className=baseline.className,
  ascendancy=baseline.ascendancy, applied=applied, upgrade=upgrade, hasCustomMods=mods:match("%S")~=nil}
end

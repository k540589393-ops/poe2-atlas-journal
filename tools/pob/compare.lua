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
  local d = handlers.get_defenses()
  local stats = handlers.calc_stats()
  local result = {
   skill=effect.name, skillId=effect.id, group=build.mainSocketGroup,
   pools=stats.defense, maximumHit=d.MaximumHitTaken, enemy=enemy,
   unsupported=unsupported and true or false,
   tree=safeget(build,"spec","treeVersion"), weaponSet=build.itemsTab.useSecondWeaponSet and 2 or 1
  }
  if not unsupported then result.dps=stats.offense.CombinedDPS end
  return result
 end
 local function both()
  return {map=snapshot("None"), boss=snapshot("Boss")}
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
 return {before=before,after=after,level=baseline.level,className=baseline.className,
  ascendancy=baseline.ascendancy, upgrade=upgrade, hasCustomMods=mods:match("%S")~=nil}
end

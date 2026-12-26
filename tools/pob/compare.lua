-- Inserted before the pinned MCP driver's main loop at local setup time.
-- Only present skills backed by actual skill data. PoB otherwise substitutes
-- a basic attack when a monster's abilities are not yet implemented.
local function actionList(monster)
 local list={}
 for _,id in ipairs(monster.skillList or {}) do
  local effect=data.skills[id]
  if effect then table.insert(list,{id=id,name=effect.name}) end
 end
 return list
end
function handlers.atlas_units()
 local units={}
 for id,m in pairs(data.minions) do
  local actions=actionList(m)
  if #actions>0 and not m.hostile and data.spectres[id] then
   table.insert(units,{id=id,name=m.name,actions=actions,
     spectre=data.spectres[id]~=nil,reservation=num(m.spectreReservation)})
  end
 end
 return units
end
local function bindUnit(spec)
 local sg=resolve_group({})
 if not sg or not sg.enabled then return false end
 local gem,actionIndex
 for _,g in ipairs(sg.gemList or {}) do
  local eff=safeget(g,"gemData","grantedEffect")
  if g.enabled and eff and eff.minionList then
   if gem then return false end
   gem=g
  end
 end
 local m=data.minions[spec.id]
 if not gem or not m or m.hostile then return false end
 local eff=gem.gemData.grantedEffect
 if eff.id=="SummonSpectrePlayer" then
  if not data.spectres[spec.id] then return false end
  for _,group in ipairs(build.skillsTab.socketGroupList) do
   for _,g in ipairs(group.gemList or {}) do
    if g~=gem and g.enabled and group.enabled and safeget(g,"gemData","grantedEffect","id")==eff.id
       and not g.skillMinion then return false end
   end
  end
  if not isValueInArray(build.spectreList,spec.id) then table.insert(build.spectreList,spec.id) end
 else return false end
 for i,skill in ipairs(actionList(m)) do
  if skill.id==spec.action then actionIndex=i break end
 end
 if not actionIndex then return false end
 gem.skillMinion=spec.id
 gem.skillMinionCalcs=spec.id
 gem.skillMinionSkill=actionIndex
 gem.skillMinionSkillCalcs=actionIndex
 gem.count=spec.count
 if sg.groupCount then sg.groupCount=spec.count end
 reprocess_and_recalc(sg)
 return true
end

-- Batch the MCP equip_item operations with the v0.26 Item constructor. A valid
-- individual item may have displaced a retained item in another slot.
local function applyEquipment(req)
 local tab=build.itemsTab
 local expected={}
 for name,slot in pairs(tab.slots) do
  if slot.selItemId and slot.selItemId~=0 then expected[name]=slot.selItemId end
 end
 for i,entry in ipairs(req.equipment) do
  local old=equipped_item(entry.slot)
  local item=new("Item"):Item(entry.raw)
  if not item.base or not tab:IsItemValidForSlot(item,entry.slot) or (req.replaceOnly and not old) then
   return nil,"slot"..i
  end
  if (item.quality or 0)~=entry.quality then return nil,"mod"..i end
  local count=0
  for _,lines in ipairs({item.enchantModLines,item.runeModLines,item.implicitModLines,item.explicitModLines}) do
   for _,line in ipairs(lines) do
    if line.extra or not line.modList or #line.modList==0 then return nil,"mod"..i end
    count=count+1
   end
  end
  if count~=entry.count then return nil,"mod"..i end
  tab:AddItem(item,true)
  tab.slots[entry.slot]:SetSelItemId(item.id)
  local current,id=equipped_item(entry.slot)
  if current~=item or current==old then return nil,"slot"..i end
  expected[entry.slot]=id
 end
 tab:PopulateSlots()
 build.buildFlag=true
 recalc()
 for name,id in pairs(expected) do
  local _,now=equipped_item(name)
  if id~=now then return nil,"retained" end
 end
 return #req.equipment
end

-- Only spend ordinary points, one adjacent node at a time. In particular,
-- don't let PoB silently promote a weapon-set branch to a global path.
local function applyPassives(plan)
 local spec=build.spec
 if not spec or spec.treeVersion~="1_0" then return nil,"treeVersion" end
 local previous={}
 for id,n in pairs(spec.allocNodes) do previous[id]=n.allocMode or 0 end
 local used=spec:CountAllocNodes()
 local mode,index=spec.allocMode,spec.attributeIndex
 spec.allocMode=0
 spec:BuildAllDependsAndPaths()
 local accepted={}
 for i,step in ipairs(plan.nodes) do
  local n=spec.nodes[step.id]
  local err="path"..i
  if not n or n.alloc or not n.path or n.ascendancyName or n.isGrantedPassive or n.isFreeAllocate
   or n.isMultipleChoiceOption or n.isMultipleChoiceVariant or n.isMultipleChoice or n.variantRequirement
   or (n.type~="Normal" and n.type~="Notable" and n.type~="Keystone" and n.type~="Socket") then return nil,err end
  local path=spec:GetEffectiveAllocationPath(n)
  if not path or #path~=1 or path[1]~=n then return nil,err end
  local adjacent=false
  for _,other in ipairs(n.linked) do
   if other.alloc and not other.ascendancyName and (other.allocMode or 0)==0 and not other.isGrantedPassive then adjacent=true end
  end
  if not adjacent then return nil,err end
  if n.isAttribute then
   spec.attributeIndex=spec:GetAttributeIndexForNodeId(step.id,step.attribute)
   if spec.attributeIndex==0 then return nil,"attr"..i end
  elseif step.attribute then return nil,"attr"..i end
  spec:AllocNode(n)
  if not spec.allocNodes[step.id] or n.allocMode~=0 or spec:CountAllocNodes()~=used+i then return nil,err end
  if n.isAttribute and safeget(spec.hashOverrides,step.id,"dn")~=step.attribute then return nil,"attr"..i end
  table.insert(accepted,{id=step.id,attribute=step.attribute,name=n.dn})
 end
 spec.allocMode,spec.attributeIndex=mode,index
 build.buildFlag=true
 recalc()
 for id,old in pairs(previous) do
  if not spec.allocNodes[id] or (spec.allocNodes[id].allocMode or 0)~=old then return nil,"promoted" end
 end
 for _,step in ipairs(accepted) do
  if not spec.allocNodes[step.id] then return nil,"promoted" end
 end
 return {nodes=accepted,usedBefore=used,usedAfter=spec:CountAllocNodes()}
end

-- Rebuild socket effects on the actual item, retaining its other augments.
local function applyRunes(plan)
 local tab=build.itemsTab
 for i,x in ipairs(plan) do
  local item=equipped_item(x.slot)
  local err="rune"..i
  if not item or item.corrupted or item.mirrored or item.sanctified or
    (item.rarity~="NORMAL" and item.rarity~="MAGIC" and item.rarity~="RARE") or
    not item.runes or (item.itemSocketCount or 0)<x.index or
    (item.runes[x.index] or "None")~=x.from or item:GetSocketedAugmentTypes()~="armour" then return nil,err end
  local options=tab:GetValidRunesForItem(item)
  local allowed={}
  for _,r in ipairs(options) do
   if r.type=="Rune" and not r.isSocketBound and not r.limit and r.req and r.req<=build.characterLevel then allowed[r.name]=true end
  end
  if not allowed[x.to] or (x.from~="None" and not allowed[x.from]) then return nil,err end
  local expected={}
  for j=1,item.itemSocketCount do
   expected[j]=item.runes[j] or "None"
   if expected[j]~="None" and not allowed[expected[j]] then return nil,err end
  end
  expected[x.index]=x.to
  item.runes[x.index]=x.to
  item:UpdateRunes()
  item:BuildAndParseRaw()
  if #item.runeModLines==0 or #expected~=item.itemSocketCount then return nil,err end
  for j,name in ipairs(expected) do
   if (item.runes[j] or "None")~=name then return nil,err end
  end
 end
 tab:PopulateSlots()
 build.buildFlag=true
 recalc()
 for i,x in ipairs(plan) do
  local item=equipped_item(x.slot)
  if not item or item.runes[x.index]~=x.to then return nil,"rune"..i end
 end
 return plan
end

-- A support may fit a summoning gem without being applied to its chosen action.
-- Only accept swaps present in the engine's effective support list.
local function supportFocus(req)
 local skill=safeget(build,"calcsTab","mainEnv","player","mainSkill")
 if not skill then return nil end
 if req.minion then
  local m=skill.minion
  if not m or m.type~=req.minion.id or safeget(m,"mainSkill","activeEffect","grantedEffect","id")~=req.minion.action then return nil end
  return m.mainSkill
 end
 if skill.minion or safeget(skill,"activeEffect","grantedEffect","id")=="SummonSpectrePlayer" then return nil end
 return skill
end
local function supportApplied(focus,g)
 if not focus or not g or safeget(g,"supportEffect","superseded") then return false end
 for _,e in ipairs(focus.effectList or {}) do
  if e.srcInstance==g and not e.superseded and e.grantedEffect.support then return true end
 end
 return false
end
local function normalSupport(d)
 return d and d.grantedEffect and d.grantedEffect.support and d.gemFamily and
  not (d.tags and d.tags.lineage) and d.naturalMaxLevel==1 and (d.Tier or 0)>0 and d.Tier<=5
end
local function supportMenu(req)
 local focus=supportFocus(req)
 if not focus then return nil,"supportFocus" end
 local sg=resolve_group({})
 if not sg or not sg.enabled then return nil,"supportGroup" end
 local list=handlers.list_compatible_supports({})
 if not list then return nil,"supportGroup" end
 local active=0
 local current,options={},{}
 for i,g in ipairs(sg.gemList) do
  local d=g.gemData
  if g.enabled and d and d.grantedEffect and d.grantedEffect.support then
   table.insert(current,{index=i,name=d.name,family=d.gemFamily,quality=g.quality or 0,
    editable=normalSupport(d) and true or false,applied=supportApplied(focus,g)})
  elseif g.enabled then active=active+1 end
 end
 if active~=1 then return nil,"supportGroup" end
 for _,option in ipairs(list.supports) do
  local d=build.data.gems[option.gemId]
  if normalSupport(d) and not option.alreadySocketed and calcLib.canGrantedEffectSupportActiveSkill(d.grantedEffect,focus) then
   table.insert(options,{name=d.name,tier=d.Tier,family=d.gemFamily})
  end
 end
 return {current=current,options=options,group=build.mainSocketGroup,weaponSet=build.calcsTab.mainEnv.weaponSet,
  skill=list.activeSkill,skillId=focus.activeEffect.grantedEffect.id}
end
local function applySupports(req)
 local menu,err=supportMenu(req)
 if not menu then return nil,err end
 local sg=resolve_group({})
 local occupied,edits,byName={},{},{}
 for _,x in ipairs(menu.options) do byName[x.name]=x end
 for i,x in ipairs(req.supports) do
  local g=sg.gemList[x.index]
  if not g or not g.enabled or not normalSupport(g.gemData) or g.gemData.name~=x.from or
     not byName[x.to] or edits[x.index] then return nil,"supportSlot"..i end
  edits[x.index]=x
 end
 for _,s in ipairs(menu.current) do
  local family=s.family
  if edits[s.index] then family=byName[edits[s.index].to].family end
  if family and occupied[family] then return nil,"supportFamily" end
  if family then occupied[family]=true end
 end
 for i,x in ipairs(req.supports) do
  local changed=handlers.swap_gem({gemIndex=x.index,name=x.to,level=1,quality=0})
  if not changed or changed.to~=x.to then return nil,"supportSlot"..i end
 end
 local focus=supportFocus(req)
 for _,s in ipairs(menu.current) do
  local g=sg.gemList[s.index]
  if (edits[s.index] or s.applied) and not supportApplied(focus,g) then return nil,"supportDisabled"..s.index end
 end
 return req.supports
end

-- Both scenarios use the same character, active loadout and configuration.
-- Use the same sources as CalcPerform's attribute checks. SkillsTab stores
-- reqLevel on the socketed gem before bonuses, while Item.requirements.level
-- accounts for the base and known rune requirements. Never substitute ilvl.
local function levelRequirements()
 local requirements=safeget(build,"calcsTab","mainEnv","requirementsTable")
 if not requirements then return nil end
 local result={character=num(build.characterLevel)}
 for _,entry in ipairs(requirements) do
  local kind,level
  if entry.source=="Gem" then
   kind,level="gem",num(safeget(entry,"sourceGem","reqLevel"))
  elseif entry.source=="Item" then
   kind,level="item",num(safeget(entry,"sourceItem","requirements","level"))
  end
  if level and level>(result[kind] or 0) then result[kind]=level end
 end
 return result
end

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
 if req.minion and not bindUnit(req.minion) then return nil,"minion" end
 if req.supportMenu then return supportMenu(req) end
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
   requirements={Str=num(output.ReqStr),Dex=num(output.ReqDex),Int=num(output.ReqInt)},
   levelRequirements=levelRequirements(),
   freeSpirit=num(output.SpiritUnreserved),
   manaCost=num(output.ManaCost),manaRate=num(output.ManaPerSecondCost),payable=num(output.ManaCostPayablePool),
   skill=effect.name, skillId=effect.id, group=build.mainSocketGroup,
   pools=stats.defense, sheet=sheet, maximumHit=d.MaximumHitTaken, enemy=enemy,
   unsupported=unsupported and true or false,
   tree=safeget(build,"spec","treeVersion"), weaponSet=safeget(build,"calcsTab","mainEnv","weaponSet")
  }
  if req.minion then
   local a=skill.minion
   local activeAction=safeget(a,"mainSkill","activeEffect","grantedEffect")
   local mo=output.Minion
   if not a or a.type~=req.minion.id or not activeAction or activeAction.id~=req.minion.action or not mo then
    error("minion mismatch")
   end
   local unitFlags=a.mainSkill.skillFlags or {}
   local count=sg.groupCount or skill.activeEffect.srcInstance.count or 1
   result.unit={id=a.type,name=a.minionData.name,action=activeAction.id,actionName=activeAction.name,
    level=num(a.level),gemLevel=num(skill.activeEffect.level),count=num(count),
    spiritCost=num(skill.skillData.SpiritReservedBase),free=num(output.SpiritUnreserved),
    reserved=num(output.SpiritReserved),hitDps=num(mo.TotalDPS),hit=num(mo.AverageHit),
    speed=num(mo.HitSpeed or mo.Speed),hitChance=num(mo.HitChance),
    quantity=num(mo.QuantityMultiplier) or 1,triggered=unitFlags.triggered and true or false}
   result.unsupported=true
  end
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
 local singleCost
 if req.minion then
  if req.minion.count~=1 then
   if not bindUnit({id=req.minion.id,action=req.minion.action,count=1}) then return nil,"minion" end
  end
  singleCost=snapshot("None").unit.spiritCost
  if req.minion.count~=1 and not bindUnit(req.minion) then return nil,"minion" end
 end
 local before=both()
 local checkpoints={}
 local function record(kind)
  local step=both()
  step.kind=kind
  table.insert(checkpoints,step)
 end
 local equipped
 if req.equipment then
  local err
  equipped,err=applyEquipment(req)
  if not equipped then return nil,err end
  record("equipment")
 end
 local passives
 if req.passives then
  local err
  passives,err=applyPassives(req.passives)
  if not passives then return nil,err end
  record("passives")
 end
 local runes
 if req.runes then
  local err
  runes,err=applyRunes(req.runes)
  if not runes then return nil,err end
  record("runes")
 end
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
  record("upgrade")
 end
 local supports
 if req.supports then
  local err
  supports,err=applySupports(req)
  if not supports then return nil,err end
  record("supports")
 end
 if req.mods ~= "" then input.customMods=mods.."\n"..req.mods record("mods") end
 if req.minion and req.nextCount and req.nextCount~=req.minion.count then
  if not bindUnit({id=req.minion.id,action=req.minion.action,count=req.nextCount}) then return nil,"minion" end
  record("quantity")
 end
 local after=table.remove(checkpoints) or both()
 if supports then
  local sg=resolve_group({})
  local focus=supportFocus(req)
  for _,x in ipairs(supports) do
   local g=sg.gemList[x.index]
   if not supportApplied(focus,g) or g.gemData.name~=x.to or g.level~=1 or g.quality~=0 then return nil,"supportDisabled"..x.index end
  end
 end
 return {before=before,after=after,checkpoints=checkpoints,passives=passives,runes=runes,equipped=equipped,singleCost=singleCost,trials=trials,level=baseline.level,className=baseline.className,
  ascendancy=baseline.ascendancy, applied=applied, supports=supports,upgrade=upgrade, hasCustomMods=mods:match("%S")~=nil}
end

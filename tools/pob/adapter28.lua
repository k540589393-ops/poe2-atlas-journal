-- v0.28.0 imports Config.input.customMods into customModsList. Writing to
-- input alone is silently ignored if an enabled modifier block has text.
local function hasMods28(blocks,input)
 if (input.customMods or ""):match("%S") then return true end
 for _,block in ipairs(blocks) do
  if block.enabled~=false and (block.text or ""):match("%S") then return true end
 end
 return false
end

-- Grant names come only from active PoB tree nodes, never from a
-- custom item string or a user-provided label.
local function granted28()
 local env=build.calcsTab.mainEnv
 if not env.grantedPassives or not env.allocNodes then return nil end
 local rows={}
 for id,granted in pairs(env.grantedPassives) do
  local node=env.allocNodes[id]
  if granted and node and node.dn and type(id)=="number" then
   table.insert(rows,{id=id,name=node.dn})
  end
 end
 table.sort(rows,function(a,b) return a.id<b.id end)
 return rows
end

-- CalcDefence.doActorLifeManaSpiritReservation records each final amount
-- on the active skill. SpiritReserved is capped, SpiritUnreserved is not.
-- Per-skill rounding of percentage costs can differ from the aggregate.
-- CalcDefence writes the final resistance and the gap to the actual
-- cap, even if the character is below that cap. Never assume 75.
local function armour28(output)
 local caps, sockets = {}, {}
 for _,elem in ipairs({"Fire","Cold","Lightning","Chaos"}) do
  local stat=elem.."Resist"
  local value,missing=num(output[stat]),num(output["Missing"..stat])
  if value and missing and missing>=0 then caps[stat]=value+missing end
 end
 for _,slot in ipairs({"Helmet","Body Armour","Gloves","Boots","Weapon 2"}) do
  local item=equipped_item(slot)
  if item and not item.corrupted and not item.mirrored and not item.sanctified and
    (item.rarity=="NORMAL" or item.rarity=="MAGIC" or item.rarity=="RARE") and
    item.runes and (item.itemSocketCount or 0)>0 and item.itemSocketCount<=3 and
    item:GetSocketedAugmentTypes()=="armour" then
   local entries={}
   for i=1,item.itemSocketCount do entries[i]=item.runes[i] or "None" end
   sockets[slot]=entries
  end
 end
 return caps,sockets
end
local function spiritCosts28(output)
 local player=build.calcsTab.mainEnv.player
 if not player.activeSkillList or not num(output.Spirit) or not num(output.SpiritUnreserved) then return nil end
 local groups,rows,total={},{},0
 for index,g in ipairs(build.skillsTab.socketGroupList) do groups[g]=index end
 for _,s in ipairs(player.activeSkillList) do
  local d=s.skillData or {}
  if (s.actor==player or d.reservesInAllWeaponSets) and d.SpiritReservedBase then
   local amount=num(d.SpiritReservedBase)
   if not amount or amount<0 then return nil end
   if amount>0 then
    local group=s.socketGroup
    local active=s.activeEffect
    local effect=active and active.grantedEffect
    if not groups[group] or not group.enabled or not effect or not effect.id or not effect.name then return nil end
    local row={id=effect.id,name=effect.name,group=groups[group],amount=amount}
    -- An item can grant the head gem while the banners linked to it still
    -- pay separate support costs. Do not mark those banners as item skills.
    if group.sourceItem and active.srcInstance and active.srcInstance.fromItem and active.srcInstance==group.gemList[1] then
     row.grantedByItem=true
    end
    table.insert(rows,row)
    total=total+amount
   end
  end
 end
 if total==output.Spirit-output.SpiritUnreserved then return rows end
end

-- Verify the actual allocations, not merely the choices cached by the tree
-- editor. Ignore dormant overrides for unallocated quests.
local function sameQuests28(expected)
 local spec=build.spec
 local count=0
 for id in pairs(spec.allocNodes) do
  if safeget(spec.tree.nodes,id,"isQuestReward") then count=count+1 end
 end
 if count~=#expected then return false end
 for _,entry in ipairs(expected) do
  local node=spec.allocNodes[entry.id]
  if not node or (node.allocMode or 0)~=0 or
   safeget(spec.hashOverrides,entry.id,"variantEffectId")~=entry.effectId then return false end
 end
 return true
end

local function readQuests28(req,input)
 if req.baseline and next(req.baseline) then return nil,"reward28" end
 for key,value in pairs(input) do
  if key:match("^quest") and value and value~="" and value~="None" then return nil,"reward28" end
 end
 -- Reuse the engine XML reader. PassiveSpec:Load may continue after an
 -- invalid variant or class, so the loaded tree alone is not sufficient.
 local doc=common.xml.ParseXML(req.xml)
 local selected
 for _,part in ipairs(doc[1]) do
  if type(part)=="table" and part.elem=="Tree" then
   local n=tonumber(part.attrib.activeSpec) or 1
   for _,child in ipairs(part) do
    if type(child)=="table" and child.elem=="Spec" then
     n=n-1
     if n==0 then selected=child end
    end
   end
   if n>0 then return nil,"tree28" end
  elseif type(part)=="table" and part.elem=="Spec" then
   selected=part
  end
 end
 local expected,choices,seen={},{},{}
 for _,tag in ipairs(selected or {}) do
  if type(tag)=="table" and tag.elem=="Overrides" then
   for _,override in ipairs(tag) do
    if type(override)=="table" and override.elem=="VariantOverride" then
     local id=tonumber(override.attrib.nodeId)
     if id and safeget(build.spec.tree.nodes,id,"isQuestReward") then
      if choices[id] then return nil,"tree28" end
      choices[id]=tonumber(override.attrib.effectId)
      if not choices[id] then return nil,"tree28" end
     end
    end
   end
  end
 end
 for token in (safeget(selected,"attrib","nodes") or ""):gmatch("%d+") do
  local id=tonumber(token)
  local node=build.spec.tree.nodes[id]
  if node and node.isQuestReward then
   if seen[id] or (node.isMultipleChoiceVariant and not choices[id]) then return nil,"tree28" end
   seen[id]=true
   table.insert(expected,{id=id,effectId=choices[id]})
  end
 end
 if not sameQuests28(expected) then return nil,"tree28" end
 table.sort(expected,function(a,b) return a.id<b.id end)
 return expected
end

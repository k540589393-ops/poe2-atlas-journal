-- Same modifiers and character stats as the engine. Never mutate the
-- loaded profile, equipment, gem list, main output or requirementsTable.
local function requirementsFor28(state, rows, original)
 local env={data=state.data,requirementsTable=rows}
 local modDB=state.modDB
 local output={Str=original.Str,Dex=original.Dex,Int=original.Int}
 local breakdown=nil
 local m_max,m_floor=math.max,math.floor
 local t_insert,s_format=table.insert,string.format
 -- INSERT PINNED CALCPERFORM
 return output
end

local function gemId28(gem)
 return safeget(gem,"gemData","grantedEffect","id")
end
local function isSquire28(group)
 return group and group.gemList and gemId28(group.gemList[1])=="SquireCompanionPlayer"
end

local function owners28(output)
 local env=build.calcsTab.mainEnv
 local groups=build.skillsTab.socketGroupList
 if not env.requirementsTable then return nil end
 local byGem,found,sg={},0,nil
 for i,g in ipairs(groups) do
  if g.enabled and isSquire28(g) then found,sg=found+1,g end
  for j,gem in ipairs(g.gemList or {}) do byGem[gem]={group=i,index=j} end
 end
 local attrs={"Str","Dex","Int"}
 local function describe(row)
  if not row then return nil end
  if row.source=="Item" then return {kind="item",slot=row.sourceSlot} end
  if row.source=="Support Gems" then return {kind="supports"} end
  local g=row.sourceGem
  local loc=byGem[g]
  if row.source=="Gem" and loc then
   return {kind="gem",group=loc.group,index=loc.index,id=gemId28(g),
    level=num(g.level),name=safeget(g,"gemData","grantedEffect","name")}
  end
 end
 local function sources(out)
  local result={}
  for _,attr in ipairs(attrs) do result[attr]=describe(out["Req"..attr.."Item"]) end
  return result
 end
 -- An item can mask the winning gem until the item is removed. Replay
 -- every non-item row together, including triggers and support totals.
 local function gemsOnly(rows)
  local gems={}
  for _,e in ipairs(rows) do
   if e.source~="Item" then table.insert(gems,e) end
  end
  local g=requirementsFor28(env,gems,output)
  return {Str=g.ReqStr or 0,Dex=g.ReqDex or 0,Int=g.ReqInt or 0}
 end
 local info={sources=sources(output),gems=gemsOnly(env.requirementsTable)}
 local counted=0
 for _,e in ipairs(env.requirementsTable) do
  if e.source=="Support Gems" then
   counted=counted+1
   local s=requirementsFor28(env,{e},output)
   info.supports={Str=s.ReqStr or 0,Dex=s.ReqDex or 0,Int=s.ReqInt or 0}
  end
 end
 if counted~=1 then info.supports=nil end
 if found~=1 or sg.source~="Tree:52006" or not env.allocNodes[52006] then return info end
 local linked,keep,ids={},{},{}
 for _,e in ipairs(env.requirementsTable) do
  local loc=byGem[e.sourceGem]
  if e.source=="Gem" and loc and groups[loc.group]==sg and loc.index>1 and
     (gemId28(e.sourceGem)=="WhirlingAssaultPlayer" or gemId28(e.sourceGem)=="TempestBellPlayer") then
   local d=describe(e)
   if ids[d.id] or not e.sourceGem.enabled then return info end
   ids[d.id]=true
   d.needs={Str=num(e.Str) or 0,Dex=num(e.Dex) or 0,Int=num(e.Int) or 0}
   table.insert(linked,d)
  else
   table.insert(keep,e)
  end
 end
 if #linked~=2 then return info end
 -- Reject the isolated result unless the stock calculation matches in
 -- this exact scene. Support gem counts and all other gems stay intact.
 local ok,full=pcall(requirementsFor28,env,env.requirementsTable,output)
 if not ok then return info end
 local good,owner=pcall(requirementsFor28,env,keep,output)
 if not good then return info end
 local values={}
 for _,attr in ipairs(attrs) do
  local key="Req"..attr
  if (full[key] or 0)~=(output[key] or 0) or (owner[key] or 0)>(output[key] or 0) then return info end
  values[attr]=owner[key] or 0
 end
 info.pair={linked=linked,owner=values,sources=sources(owner),gems=gemsOnly(keep)}
 return info
end

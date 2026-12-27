'use strict';
// Export numeric membership only, never client data or a player's build.
// Reproduce from the pinned PoB2 0.28.0 checkout using the offline adapter.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const snapshot=require('./pob28-snapshot.cjs');
const {driver28}=require('../pob28-driver.cjs');
const {jewelSlots}=require('../squire-jewels.cjs');
const file=path.join(__dirname,'../jewel-radii.json');
function probe(source){
 return snapshot.stage(path.resolve(source),dir=>{
  const main=driver28(snapshot.ready(),fs.readFileSync(path.join(dir,'src/Modules/CalcPerform.lua')));
  const hook=[
   'local coverage={}',
   'for id,socket in pairs(build.spec.tree.sockets) do',
   ' if socket.nodesInRadius then',
   '  local ranges={}',
   '  for i=1,3 do',
   '   local r={}',
   '   for nodeId,node in pairs(socket.nodesInRadius[i]) do',
   '    if (node.type=="Notable" or node.type=="Normal") and not node.ascendancyName and not node.isAttribute and not node.isQuestReward then table.insert(r,nodeId) end',
   '   end',
   '   table.sort(r) ranges[i]=r',
   '  end',
   '  coverage[tostring(id)]=ranges',
   ' end',
   'end',
   'return {coverage=coverage,questNodes=questNodes,before=before,'
  ].join('\n');
  const adapted=main.replace('return {questNodes=questNodes,before=before,',hook);
  assert.notEqual(adapted,main);
  fs.writeFileSync(path.join(dir,'src/mcp_entry.lua'),adapted);
  const xml=require('../pob.cjs').example;
  const input=JSON.stringify({cmd:'atlas_compare',id:1,level:81,xml,baseline:[],probe:[],mods:''})+'\n';
  const child=spawnSync(path.join(dir,'runtime','AtlasEngine.exe'),[],{cwd:dir,input,encoding:'utf8',timeout:30000,windowsHide:true,
   env:{SystemRoot:process.env.SystemRoot,CI:'true'},maxBuffer:4*1024*1024});
  assert.equal(child.error,undefined);assert.equal(child.status,0);
  const r=JSON.parse(child.stdout.trim());
  assert.ok(r.ok,r.error);
  const groups=r.result.coverage;
  const slots={};
  const tree=JSON.parse(fs.readFileSync(path.join(dir,'src/TreeData/1_0/tree.json')));
  assert.deepEqual(jewelSlots,tree.jewelSlots);
  for(const id of jewelSlots){
   const n=tree.nodes[id];
   if(!n?.isJewelSocket||n.noRadius||n.ascendancyName)continue;
   const a=groups[id];
   assert.ok(Array.isArray(a)&&a.length===3,'missing socket '+id);
   for(const list of a)assert.ok(Array.isArray(list)&&list.every(n=>Number.isInteger(n)&&n>0&&n<=65535));
   assert.ok(a[0].every(n=>a[1].includes(n))&&a[1].every(n=>a[2].includes(n)));
   slots[id]=[a[0],a[1].filter(n=>!a[0].includes(n)),a[2].filter(n=>!a[1].includes(n))]
  }
  return {commit:snapshot.snapshot.commit,tree:'1_0',radii:[840,966,1092],slots}
 })
}
if(require.main===module){
 const data=probe(process.env.ATLAS_TEST_POB28||require('../pob28.cjs').root);
 if(process.argv[2]==='--write')fs.writeFileSync(file,JSON.stringify(data)+'\n');
 else assert.deepEqual(data,JSON.parse(fs.readFileSync(file)));
 console.log('PoB2 0.28.0 · '+Object.keys(data.slots).length+' sockets / '+Object.values(data.slots).flat(2).length+' nodes')
}
module.exports={probe};

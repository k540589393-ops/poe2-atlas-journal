'use strict';
// Synthetic control across every base class and ascendancy in the installed 1.0 tree.
// A shared unarmed spell isolates import and scaling. It cannot validate class builds.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const w=require('../wegame-pob.cjs'),p=require('../pob.cjs');
function matrix(source){
 const section=source.replace(/\r/g,'').split('\n\tclasses={\n')[1]?.split('\n\t},')[0];
 assert.ok(section,'Missing 1.0 classes');
 const rows=[];
 for(const block of section.split(/\n?\t\t\[\d+\]=\{\n\t\t\tascendancies=\{/).slice(1)){
  const names=[...block.matchAll(/\bname="([^"]+)"/g)].map(m=>m[1]);
  const base=names.pop();assert.ok(base);
  rows.push({base,asc:''},...names.map(asc=>({base,asc})))
 }
 assert.ok(rows.length&&rows.length===new Set(rows.map(x=>x.asc||x.base)).size);
 return rows
}
// Same synthetic 1_0 WeGame task fixture as test/pob28-quests.test.cjs.
// Feed the actual converter and talent reader, never fill in engine stats.
const fixed=[34570,49308,49123,46213,14354,55625,17386,9654,48343,44745,7753,57906];
const choices={22820:59392,52660:23584,61963:53541,30762:24890,61559:37405,7855:47471,64768:57480};
function tasks28(){
 const campaign=require('../campaign.js');
 const skill_overrides=Object.fromEntries(Object.entries(choices).map(([k,id])=>[k,{name:campaign.facts([id]).rows[0].name}]));
 skill_overrides[64768]={name:'正义女神',stats:['药剂的魔力回复提高 30%']};
 skill_overrides[30762].stats=['闪电抗性 +5%'];
 const quest_stats=['+30 精魂','+30 精魂','+40 精魂','+10 精魂','+20 生命上限','所有元素抗性 +5%',
  '闪电抗性 +10%','火焰抗性 +10%','冰霜抗性 +10%','生命上限提高 5%','魔力上限提高 5%',
  '生命上限提高 5%','魔力上限提高 5%'];
 return {hashes:[...fixed,...Object.keys(choices).map(Number)],skill_overrides,quest_stats}
}
async function compareSynthetic(source,code,use28){
 const request={code,group:1,weaponSet:1,life:100,upgrade:true};
 if(!use28)return p.compare(request);
 const talents=await require('../wegame-talents.cjs').readTalents(async()=>({talent_tree:source.talent_tree}),{role_id:1},'synthetic');
 const result=await p.compare({...request,engineVersion:'0.28.0'},undefined,{level:81,talents});
 assert.deepEqual(result.questNodes,tasks28().hashes.sort((a,b)=>a-b).map(id=>choices[id]?{id,effectId:choices[id]}:{id}));
 assert.equal(result.audit28.quests.removedInputs,17);
 assert.equal(result.audit28.quests.removedCustom,15);
 assert.deepEqual(result.audit28.quests.unresolved,[]);
 for(const phase of [result.before,result.after])for(const scene of ['map','boss']){
  const row=phase[scene],s=row.sheet;
  assert.equal(row.group,1);assert.equal(row.weaponSet,1);
  assert.deepEqual([s.Spirit,s.FireResist,s.ColdResist,s.LightningResist],[110,-40,-40,-40])
 }
 return result
}
async function run(use28=process.argv.includes('--pob28')){
 const dir=use28?require('../pob28.cjs').directory():path.join(__dirname,'../engines/pob26');
 const list=matrix(fs.readFileSync(path.join(dir,'src/TreeData/1_0/tree.lua'),'utf8'));
 if(use28)console.log('PoB2 0.28.0 · 19 quest nodes, 7 variants');
 const failures=[];
 const skill={baseType:'Spark',typeLine:'Spark',properties:[{name:'等级',values:[['17',0]]}]};
 for(const {base,asc} of list){
  const name=asc||base;
  try{
   const source=w.bundle({level:81,class_name:name},[],[skill],use28?tasks28():{hashes:[]},'[]');
   const x=await w.convert(source);
   const xml=p.decode(x.code).xml;
   assert.equal(xml.match(/<Build\s[^>]*\bclassName="([^"]*)"/)?.[1],base);
   assert.equal(xml.match(/<Build\s[^>]*\bascendClassName="([^"]*)"/)?.[1],asc);
   const result=await compareSynthetic(source,x.code,use28);
   assert.equal(result.className,base);
   if(use28)assert.equal(result.ascendancy,asc||'None');
   for(const k of ['map','boss']){
    assert.ok(result.delta[k].dpsPct>0);
    // 0.28 fixture includes two 5% increased maximum Life quest nodes.
    assert.equal(result.after[k].pools.Life-result.before[k].pools.Life,use28?110:100)
   }
   console.log('OK',base,asc)
  }catch(e){failures.push(name);console.error('FAIL',name,e.publicMessage||(use28&&e.message)||e.code||'mismatch')}
 }
 console.log('Base classes',list.filter(x=>!x.asc).length,'Ascendancies',list.filter(x=>x.asc).length,'Failures',failures.length);
 if(failures.length)process.exitCode=1
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={matrix,tasks28,compareSynthetic};

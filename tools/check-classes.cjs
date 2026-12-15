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
async function run(){
 const list=matrix(fs.readFileSync(path.join(__dirname,'../engines/pob26/src/TreeData/1_0/tree.lua'),'utf8'));
 const failures=[];
 const skill={baseType:'Spark',typeLine:'Spark',properties:[{name:'等级',values:[['17',0]]}]};
 for(const {base,asc} of list){
  const name=asc||base;
  try{
   const x=await w.convert(w.bundle({level:81,class_name:name},[],[skill],{hashes:[]},'[]'));
   const xml=p.decode(x.code).xml;
   assert.equal(xml.match(/<Build\s[^>]*\bclassName="([^"]*)"/)?.[1],base);
   assert.equal(xml.match(/<Build\s[^>]*\bascendClassName="([^"]*)"/)?.[1],asc);
   const result=await p.compare({code:x.code,group:1,weaponSet:1,life:100,upgrade:true});
   assert.equal(result.className,base);
   for(const k of ['map','boss']){
    assert.ok(result.delta[k].dpsPct>0);
    assert.equal(result.after[k].pools.Life-result.before[k].pools.Life,100)
   }
   console.log('OK',base,asc)
  }catch(e){failures.push(name);console.error('FAIL',name,e.publicMessage||e.code||'mismatch')}
 }
 console.log('Base classes',list.filter(x=>!x.asc).length,'Ascendancies',list.filter(x=>x.asc).length,'Failures',failures.length);
 if(failures.length)process.exitCode=1
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={matrix};

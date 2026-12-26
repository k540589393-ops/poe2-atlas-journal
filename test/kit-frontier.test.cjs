'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {shortlist}=require('../kit-frontier.cjs');
const {weaponAudit}=require('../trade-export/weapon-panel.js');

function fixture(i,opts={}){
 return {
  ids:opts.ids??[i],paid:opts.paid??{divine:4},
  after:{str:50,dex:30,int:60,fire:75,ice:75,light:75,chaos:30,...opts.after},
  missing:opts.missing??{},loss:{life:0,es:0,move:0,spirit:0,minion:0,...opts.loss},
  offense:opts.offense===null?null:{minionDamage:0,minionSpeed:0,minionCrit:0,allyDamage:0,allySpeed:0,allyCrit:0,allyFlat:0,...opts.offense},
  coverage:opts.coverage===null?null:{minPct:0,weightedPct:1,maxPct:2,...opts.coverage},
  weapon:opts.weapon??null,stress:opts.stress===undefined?[0,0,0]:opts.stress
 }
}
const ids=rows=>rows.map(r=>r.ids[0]);

test('strict dominance uses signed changes, deficits and like-for-like currency costs',()=>{
 const good=fixture(40,{loss:{life:12,es:5}});
 const rows=[
  fixture(1,{loss:{life:-5,es:5}}),fixture(2,{paid:{divine:4,exalted:0.01}}),
  fixture(3,{after:{str:49},missing:{str:1}}),fixture(4,{loss:{life:12,es:5},stress:[0,0,1]}),
  fixture(5,{loss:{life:12,es:5},offense:{minionSpeed:-1}}),good
 ];
 assert.deepEqual(shortlist(rows),[good]);
 const cheap=fixture(6,{paid:{divine:2},missing:{str:2},after:{str:48}});
 const cheaperButBetter=fixture(7,{paid:{divine:1},missing:{str:1},after:{str:49}});
 assert.deepEqual(shortlist([cheap,good,cheaperButBetter]),[good,cheaperButBetter]);
});

test('currency baskets retain genuine alternatives and do not imply exchange rates',()=>{
 const costs=[{exalted:9},{chaos:20},{divine:2},{exalted:3,chaos:4},{exalted:1,divine:1},{chaos:2,divine:1},{exalted:2,chaos:1,divine:0.5}];
 const rows=costs.map((paid,i)=>fixture(i+1,{paid}));
 rows.push(fixture(99,{paid:{exalted:3,chaos:4,divine:0.5}}));
 assert.deepEqual(ids(shortlist(rows)),[1,2,3,4,5,6,7]);
});

test('the sample keeps a target hit, low budgets, survival and attack extremes',()=>{
 const rows=Array.from({length:40},(_,i)=>fixture(i,{loss:{life:i,es:40-i}}));
 rows.push(
  fixture(40,{paid:{divine:1},missing:{chaos:2},after:{chaos:28}}),
  fixture(41,{paid:{chaos:9}}),fixture(42,{paid:{exalted:90}}),
  fixture(43,{coverage:{minPct:4,weightedPct:5,maxPct:6},stress:[1,2,3]}),
  fixture(44,{coverage:{minPct:-1,weightedPct:10,maxPct:20},stress:[2,3,1]}),
  fixture(45,{after:{chaos:55}}),fixture(46,{offense:{minionCrit:8}})
 );
 const sample=shortlist(rows);
 assert.equal(sample.length,18);
 assert.deepEqual(sample[0].missing,{});
 assert.deepEqual(sample[0].stress,[0,0,0]);
 for(const i of [0,39,40,41,42,43,44,45,46])assert.ok(sample.includes(rows[i]),'missing '+i);
 assert.equal(shortlist(rows,1)[0],sample[0]);
});

test('unknowns remain distinct from zero, stress scenarios are independent',()=>{
 const rows=[
  fixture(1,{coverage:null}),fixture(2,{offense:null}),fixture(3,{stress:null}),
  fixture(4,{coverage:{weightedPct:null}}),fixture(5,{stress:[0,1,0]}),fixture(6,{stress:[1,0,0]})
 ];
 assert.equal(shortlist(rows).length,rows.length);
 const neutral=fixture(7);
 assert.deepEqual(ids(shortlist([...rows,neutral])).sort((a,b)=>a-b),[1,2,3,4,7]);
});

test('a verified weapon peak survives per panel type, excluding official-only values',()=>{
 const audit=(key,n,listed)=>weaponAudit({
  lines:{physical:[n+'-'+n],elemental:[n+'-'+n],speed:['1']},listed:{[key]:listed}
 },key,1);
 const rows=Array.from({length:30},(_,i)=>fixture(i,{loss:{life:i,es:40-i},weapon:audit('pdps',300+i,900)}));
 for(const [i,key] of ['pdps','edps','dps'].entries())rows.push(fixture(30+i,{weapon:audit(key,420,450)}));
 const sample=shortlist(rows);
 for(const i of [30,31,32])assert.ok(sample.includes(rows[i]));
 const weaker=fixture(33,{weapon:{pdps:410}});
 assert.deepEqual(shortlist([rows[30],rows[31],weaker]),[rows[30],rows[31]]);
});

test('order is deterministic, original references and arrays are preserved',()=>{
 const rows=[fixture(1,{ids:[3,1]}),fixture(2,{ids:[1,3]}),fixture(3,{ids:[2,7]}),fixture(4,{ids:[10,8]})];
 const snapshot=structuredClone(rows);
 const sample=shortlist(rows);
 assert.deepEqual(sample,[rows[0],rows[2],rows[3]]);
 assert.equal(sample[0],rows[0]);
 assert.deepEqual(shortlist([rows[3],rows[2],rows[0]]),sample);
 assert.deepEqual(rows,snapshot);
 assert.deepEqual(shortlist([]),[]);
 for(const n of [-2,0,0.5,NaN])assert.deepEqual(shortlist(rows,n),[]);
});

test('on a small pool compare the untruncated sample against exhaustive dominance',()=>{
 const rows=Array.from({length:60},(_,i)=>fixture(i,{
  paid:{divine:1+i%5},missing:{dex:i%3},after:{dex:30-i%3},loss:{life:i%7,es:i%4},
  stress:[i%2,0,0],offense:{allySpeed:i%6}
 }));
 const vector=r=>[-r.paid.divine,r.after.dex,r.loss.life,r.loss.es,-r.stress[0],r.offense.allySpeed];
 const expected=rows.filter(r=>!rows.some(o=>{
  const a=vector(o),b=vector(r);
  return a.every((x,i)=>x>=b[i])&&a.some((x,i)=>x>b[i])
 }));
 assert.deepEqual(new Set(shortlist(rows,60)),new Set(expected));
});

test('24³ valid kits with competing life and attack stay bounded',t=>{
 const n=24**3;
 const rows=Array.from({length:n},(_,i)=>fixture(i,{
  ids:[i%24,24+Math.floor(i/24)%24,48+Math.floor(i/576)],
  paid:[{exalted:i%11+1},{chaos:i%13+1},{divine:i%17+1}][i%3],
  loss:{life:i},offense:{minionDamage:n-i},stress:[i%7,i%5,i%9]
 }));
 const start=performance.now();
 const sample=shortlist(rows);
 t.diagnostic(n+' kits sampled in '+Math.round(performance.now()-start)+' ms');
 assert.equal(sample.length,18);
 assert.ok(sample.includes(rows[0])&&sample.includes(rows[n-1]));
 assert.deepEqual(shortlist([...rows].reverse()),sample);
 assert.equal(shortlist(rows.slice(0,120),120).length,64);
});

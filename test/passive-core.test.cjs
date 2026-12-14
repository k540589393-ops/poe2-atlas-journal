'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const core=require('../passive-core.js'),tree=require('../passive-tree.js');

test('召唤物、攻速等常用简称与原词检索结果一致',()=>{
 for(const [q,word] of [['召唤物','召唤生物'],['随从','召唤生物'],['攻速','攻击速度'],['电抗','闪电抗性']]){
  const nodes=core.search(q,8,'Infernalist');
  assert.ok(nodes.length,q);
  assert.deepEqual(nodes,core.search(word,8,'Infernalist'))
 }
});

test('1.0.0 节点唯一，主树双向连接且不含升华与特殊解锁捷径',()=>{
 const index=new Map(tree.nodes.map(row=>[row[0],row]));
 assert.equal(index.size,4964);
 assert.equal(tree.nodes.length,index.size);
 const starts=tree.nodes.filter(n=>n[4]==='start');
 assert.equal(starts.length,6);
 const ordinary=tree.nodes.filter(n=>!n[10]&&n[4]!=='ascendancy'&&n[4]!=='start');
 assert.equal(ordinary.length,4261);
 for(const row of tree.nodes){
  const node=core.lookup(row[0]);
  assert.match(node.name,/[\u3400-\u9fff]/);
  assert.ok(node.en&&Number.isFinite(node.x)&&Number.isFinite(node.y));
  assert.doesNotMatch([node.name,...node.stats].join(' '),/[<>]/);
  if(node.locked||node.kind==='ascendancy')assert.deepEqual(row[7],[]);
  for(const k of row[7])assert.ok(index.get(k)?.[7].includes(node.id));
 }
 const reached=new Set([50986]);
 for(const id of reached)for(const next of core.neighbors(id,'Knight'))reached.add(next.id);
 assert.equal(reached.size,ordinary.length+1);
 assert.ok(ordinary.every(r=>reached.has(r[0])))
});

test('同一起点按职业使用不同词条，可按中文、英文、效果或数字查询',()=>{
 const n=core.lookup('59915','Knight');
 assert.equal(n.name,'攻击伤害');
 assert.deepEqual(core.lookup(59915,'骑士'),n);
 assert.equal(core.lookup(59915,'Mercenary').name,'投射物伤害');
 assert.equal(core.lookup(4739,'Infernalist').en,'Spell and Minion Damage');
 assert.equal(core.lookup(36189).ascendancy,'骑士');
 assert.equal(core.lookup(722).attribute,true);
 for(const q of ['44836','从容优雅','Effortless Grace','晕眩阈值']){
  assert.ok(core.search(q,100,'Knight').some(x=>x.id===44836))
 }
 assert.equal(core.lookup('__proto__'),null);
 assert.equal(core.lookup(1.1),null);
 assert.deepEqual(core.search(''),[]);
 n.stats.length=0;
 assert.ok(core.lookup('59915','Knight').stats.length)
});

test('按已连通的普通天赋多源寻路，只计新增点，起点不串职业',()=>{
 const path=core.route([],2455,'Knight');
 assert.equal(path.from.id,50986);
 assert.deepEqual(path.path.map(n=>n.id),[59915,2455]);
 assert.equal(path.points,2);
 assert.equal(core.route([59915],2455).points,1);
 assert.equal(core.route([59915,59915,'2455'],2455,'骑士').points,0);
 assert.equal(core.route([54447],2455,'Knight').ok,false);
 assert.equal(core.route([],2455,'未知').ok,false);
 const other=core.route([59915],4739,'Knight');
 assert.ok(other.ok&&other.points>2);
 let previous=other.from.id;
 for(const next of other.path){
  assert.ok(!next.locked&&!['ascendancy','start'].includes(next.kind));
  assert.ok(core.neighbors(previous,'Knight').some(x=>x.id===next.id));
  previous=next.id
 }
 assert.equal(previous,4739)
});

test('未识别、远程分配、职业起点和升华不可免费连接主树',()=>{
 for(const id of [65535,479,36189,54447,50986,3367]){
  assert.equal(core.route([59915],id,'Knight').ok,false);
  if(id!==50986)assert.deepEqual(core.neighbors(id,'Knight'),[])
 }
 const r=core.route([65535,59915,36189,479,4739],2455,'Knight');
 assert.deepEqual(r.unknown,[65535]);
 assert.equal(r.from.id,59915);
 assert.equal(r.points,1);
 assert.match(r.reason,/未连通/);
 const beyond=core.route([59915,4739],18845,'Knight');
 assert.ok(beyond.ok&&beyond.points>2);
 assert.notEqual(beyond.from.id,4739)
});

test('普通浏览器脚本与 CommonJS 调用得到相同路线',()=>{
 const context=vm.createContext({});
 for(const file of ['passive-tree.js','passive-core.js'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),context);
 const raw=vm.runInContext("JSON.stringify(passiveCore.route([59915],2455,'Knight'))",context);
 assert.deepEqual(JSON.parse(raw),core.route([59915],2455,'Knight'))
});

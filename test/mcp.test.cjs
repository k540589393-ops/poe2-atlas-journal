'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{gunzipSync}=require('node:zlib');
const cli=require.resolve('../mcp.cjs'),{callTool,tools}=require(cli);
const sample=require('../demo.js');
const rpc=(id,method,params={})=>({jsonrpc:'2.0',id,method,params});
const clientInfo={name:'journal-test',version:'1'};
const init=rpc(0,'initialize',{protocolVersion:'2025-11-25',clientInfo,capabilities:{}});
const ready=rpc(undefined,'notifications/initialized');
const meta=version=>({'io.modelcontextprotocol/clientInfo':clientInfo,
 'io.modelcontextprotocol/clientCapabilities':{},'io.modelcontextprotocol/protocolVersion':version});
function run(requests){
 const input=requests.map(r=>typeof r==='string'?r:JSON.stringify(r)).join('\n')+'\n';
 const p=spawnSync(process.execPath,[cli],{encoding:'utf8',timeout:10000,input});
 assert.equal(p.status,0,p.stderr);
 assert.equal(p.stderr,'');
 return p.stdout.trim().split('\n').map(s=>JSON.parse(s))
}

test('stdio 完成初始化、发现和调用。通知无输出，结构化结果与文本一致',()=>{
 const a=run([init,ready,rpc(1,'tools/list'),rpc(2,'tools/call',{name:'build_context',arguments:{profile:'demo',answers:{主技能:'灵体：混沌狂热者'},points:{int:2}}}),rpc(3,'ping')]);
 assert.deepEqual(a.map(x=>x.id),[0,1,2,3]);
 assert.equal(a[0].result.protocolVersion,init.params.protocolVersion);
 assert.deepEqual(a[1].result.tools,tools);
 assert.deepEqual(tools.map(t=>t.name),['pob_supports','pob_compare','pob_minions','build_context','squire_review','compare_kits','gem_lookup','compare_dps','trade_search','passive_route']);
 assert.equal(a[0].result.serverInfo.version,require('../version.json').version);
 const r=a[2].result,b=r.structuredContent;
 assert.deepEqual(JSON.parse(r.content[0].text),b);
 assert.equal(b.缺口.light,29);
 assert.equal(b.备选.find(g=>g.部位==='Ring').搜索.light,58);
 assert.equal(b.天赋试算.int.试算值,113);
 assert.equal(b.天赋试算.int.目标差额,3);
 assert.equal(b.面板.力敏智[2],103);
 assert.deepEqual(a[3].result,{})
});
test('逐请求协议协商，支持 discover 和无握手调用，拒绝未知版本',()=>{
 const _meta=meta('2026-07-28');
 const a=run([rpc('d','server/discover',{_meta}),rpc(2,'tools/call',{_meta,name:'gem_lookup',arguments:{name:'寒霜爆',level:3}}),
  rpc('x','tools/list',{_meta:meta('1900-01-01')})]);
 assert.ok(a[0].result.supportedVersions.includes('2026-07-28'));
 assert.equal(a[0].result._meta['io.modelcontextprotocol/serverInfo'].name,'poe2-atlas-journal');
 assert.equal(a[1].result.resultType,'complete');
 assert.equal(a[1].result.structuredContent.values.int,14);
 assert.equal(a[2].error.code,-32022)
});
test('畸形、超长、未初始化、无效参数和未授权档案均可恢复，不回显敏感值',()=>{
 const a=run(['{','x'.repeat(100000),[],rpc(9,'tools/list'),init,ready,rpc(1,'unknown'),
  rpc(2,'tools/call',{name:'constructor'}),rpc(3,'tools/call',{name:'build_context',arguments:{profile:'local'}}),
  rpc(4,'tools/call',{name:'build_context',arguments:{profile:'demo',answers:{备注:'sk-secret_test_token'}}}),rpc(5,'ping')]);
 assert.deepEqual(a.map(r=>r.error?.code||r.result?.isError||'ok'),[-32700,-32600,-32600,-32000,'ok',-32601,-32602,true,true,'ok']);
 assert.doesNotMatch(JSON.stringify(a),/secret_test_token/);
 const p=spawnSync(process.execPath,[cli,'--profile=../private'],{encoding:'utf8',timeout:5000,input:''});
 assert.equal(p.status,2);
 assert.equal(p.stdout,'')
});
test('通用职业按玩家技能、目标和实测 DPS 整理，不夹带账号信息或召唤模板',()=>{
 const p={...sample(),hero:'PRIVATE_HERO',role:'Stormweaver',share:'PRIVATE_CODE',apiKey:'PRIVATE_KEY',
  skills:[{name:'寒霜爆',level:3,count:1,supports:[],src:'PRIVATE_IMG'}],
  gear:[{slot:'Ring',mods:['冰霜抗性 +22%'],src:'PRIVATE_IMG'}],res:[66,45,77,0]};
 const current={hit:400,rate:2.5,units:1,uptime:80};
 const b=callTool('build_context',{profile:p,targets:{price:4},answers:{玩法:'冰系自施法',主技能:'寒霜爆'},guide:{text:'优先实测技能伤害'},
  dps:{mode:'hit',current,candidate:{...current,hit:500},skillIndex:0}});
 assert.equal(b.职业,p.role);
 assert.equal(b.缺口.ice,30);
 assert.equal(b.缺口.fire,9);
 assert.equal(b.每件崇高上限,4);
 assert.equal(b.玩家.玩法,'冰系自施法');
 assert.equal(b.导入攻略.text,'优先实测技能伤害');
 assert.equal(b.灵体门槛,null);
 assert.equal(b.DPS试算.current,800);
 assert.equal(b.DPS试算.changePct,25);
 assert.doesNotMatch(JSON.stringify(b),/PRIVATE_|混沌狂热者/);
 assert.ok(callTool('build_context',{profile:{...p,res:[75]}}).error);
 assert.ok(callTool('build_context',{profile:{...p,gear:[{slot:'Ring',mods:['https://example.org/share/secret']}]}}).error)
});
test('DPS 试算需要完整参数，宝石查表缺行保留未知',()=>{
 const a={dps:1000,units:4,uptime:75};
 const b=callTool('compare_dps',{mode:'dps',current:a,candidate:{...a,units:3}});
 assert.equal(b.current.total,3000);
 assert.equal(b.delta.changePct,-25);
 assert.ok(callTool('compare_dps',{mode:'dps',current:{...a,units:0}}).error);
 assert.ok(callTool('compare_dps',{mode:'hit',current:a}).error);
 assert.ok(callTool('gem_lookup',{name:'constructor'}).error);
 assert.equal(callTool('gem_lookup',{name:'火球',level:1}).values,null);
 assert.equal(callTool('gem_lookup',{name:'灵体：混沌狂热者',level:13}).values.lv,52)
});
test('市集链接解压后符合部位、等级、币种上限和词缀要求',()=>{
 const a={slot:'Gloves',values:{ice:30,es:120},price:3,lvl:62,league:'瓦尔克拉斯征服者'};
 const uri=new URL(callTool('trade_search',a).url);
 assert.equal(uri.origin,'https://poe.game.qq.com');
 const q=JSON.parse(gunzipSync(Buffer.from(uri.pathname.split('/').at(-1),'base64url')));
 assert.equal(q.filters.type_filters.filters.category.option,'armour.gloves');
 assert.equal(q.filters.req_filters.filters.lvl.max,62);
 assert.deepEqual(q.filters.trade_filters.filters.price,{option:'exalted',max:3});
 assert.equal(q.filters.equipment_filters.filters.es.min,120);
 assert.equal(q.stats[0].filters[0].value.min,30);
 for(const extra of [{slot:'constructor'},{price:0},{values:{}},{values:{fake:1}},{league:'unknown'}])
  assert.ok(callTool('trade_search',{...a,...extra}).error)
});
test('构筑工具透传转型约束与天赋证据，保留零预算并拒绝任意文字覆盖',()=>{
 const talents={allocated:[59915,7741],set1:[7741],overrides:{7741:{dex:5}},names:{}};
 const profile={...sample(),role:'Knight',talents};
 const strategy={mode:'convert',target:'充能挥砍',locked:['Weapon'],budget:0,weaponSet:'1',available:2,goalNode:44605};
 const b=callTool('build_context',{profile,strategy});
 assert.equal(b.构筑任务.mode,'convert');
 assert.deepEqual(b.构筑任务.locked,['Weapon']);
 assert.equal(b.构筑任务.budget,0);
 assert.equal(b.天赋证据.attributeBonus.dex,5);
 assert.equal(b.天赋证据.available,2);
 assert.ok(b.天赋证据.candidates.some(n=>n.id===44605&&n.selected));
 assert.ok(callTool('build_context',{profile,strategy:{mode:'unknown'}}).error);
 assert.ok(callTool('build_context',{profile,strategy:{available:151}}).error);
 assert.ok(callTool('build_context',{profile:{...profile,talents:{...talents,names:{7741:'<html>'}}}}).error);
 assert.equal(callTool('build_context',{profile:{...profile,talents:null},strategy:{budget:null}}).天赋证据.count,0)
});
test('天赋搜索与路径分开，按武器组排除另一组节点，模糊匹配不会乱选',()=>{
 const role='Knight',args={role,allocated:[59779,59915,7741],set1:[59915,7741],set2:[59779],targetId:44605};
 const runTool=a=>callTool('passive_route',a);
 const active=runTool({...args,weaponSet:'1'}),swap=runTool({...args,weaponSet:'2'});
 assert.equal(active.allocatedCount,2);
 assert.equal(swap.allocatedCount,1);
 assert.equal(active.route.from.id,7741);
 assert.equal(swap.route.from.id,59779);
 assert.equal(active.route.path.at(-1).id,args.targetId);
 assert.equal(runTool(args).route.ok,false);
 const q=runTool({role,query:'勇气与荣耀'});
 assert.equal(q.matches[0].id,args.targetId);
 assert.equal(q.route,null);
 const many=runTool({role,query:'攻击',allocated:[59915],limit:1});
 assert.equal(many.more,true);
 assert.equal(many.route,null);
 assert.ok(runTool({profile:'local',targetId:44605}).error);
 assert.ok(runTool({...args,weaponSet:'3'}).error);
 assert.ok(runTool({...args,query:'攻击'}).error)
});

test('stdio 可独立调用 compare_kits，返回受限的结构化整套试算',()=>{
 const items=['Belt','Gloves'].map(slot=>({slot,mods:['+25 全属性'],price:1,currency:'chaos'}));
 const a=run([init,ready,rpc(1,'tools/call',{name:'compare_kits',arguments:{profile:'demo',wallet:{chaos:2},items}})]);
 const d=a[1].result.structuredContent;
 assert.equal(d.summary.passed,1);
 assert.deepEqual(d.samples[0].ids,[0,1]);assert.equal(d.baseline.light,46);
 assert.doesNotMatch(JSON.stringify(d),/share|listing|queryId/i)
});

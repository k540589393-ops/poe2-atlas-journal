'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const parse=require('../api-url.js'),{createSettings}=require('../ai-settings.cjs');
const make=t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-url-'));
 t.after(()=>{for(const f of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,f));fs.rmdirSync(dir)});
 return {dir,s:createSettings(dir)}
};
test('反代基础路径与完整端点只拼接一次，区分协议、通配地址和本机地址',()=>{
 for(const [raw,mode,url] of [
  ['127.0.0.1:1234','chat','http://127.0.0.1:1234/v1/chat/completions'],
  ['http://0.0.0.0:9000/gateway/v1/chat/completions/','chat','http://127.0.0.1:9000/gateway/v1/chat/completions'],
  ['http://localhost:8080/responses','responses','http://localhost:8080/responses'],
  ['http://[::1]:1111/api/v1/','responses','http://[::1]:1111/api/v1/responses'],
  ['https://service.test/api/v1','chat','https://service.test/api/v1/chat/completions']
 ]){
  const out=parse(raw,mode);assert.equal(out.url,url);
  assert.equal(parse(out.base,mode).url,url)
 }
 assert.equal(parse('http://localhost:8000/v1/chat/completions','responses').detected,'chat');
 assert.match(parse('http://localhost:8000/v1/responses','chat').error,/Responses/);
 for(const u of ['http://8.8.8.8','http://10.0.0.1.domain.test','http://172.15.0.1','http://172.32.0.1','http://192.167.1.1','http://169.254.22.22','http://localhost@remote.test','http://localhost:5?key=test','http://127.0.0.1:0','http://localhost/responses/responses','//localhost:8080'])
  assert.ok(parse(u,'responses').error,u);
});
test('局域网明文连接需明确授权，改地址不能沿用密钥，重启后保留授权',async t=>{
 const {s,dir}=make(t);
 for(const baseURL of ['http://10.0.0.2:3000','192.168.1.100:8080/v1','http://172.16.20.1','http://172.31.255.254:1234']){
  const config={mode:'chat',baseURL,model:'test'};
  assert.match(s.applySettings(config).error,/明文/);
  assert.match((await s.testSettings(config)).error,/明文/);
  const r=s.applySettings({...config,allowLanHttp:true});
  assert.ok(r.revision,r.error);assert.equal(r.hasKey,false);
  assert.deepEqual(createSettings(dir).getSettings(),r)
 }
 const cfg={mode:'chat',model:'test',allowLanHttp:true};
 s.applySettings({...cfg,baseURL:'http://192.168.1.23',apiKey:'fake-key'});
 assert.equal(s.applySettings({...cfg,baseURL:'http://192.168.1.24'}).hasKey,false);
 assert.ok(s.applySettings({...cfg,baseURL:'http://external.test',apiKey:'fake-key'}).error);
});
test('经过本机 HTTP 反代测试、保存、分析，保留自定义前缀，重定向和错误可区分',async t=>{
 const start=async handler=>{
  const server=http.createServer(handler);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  return server.address().port;
 };
 const paths=[];
 const port=await start(async(req,res)=>{
  let text='';for await(const chunk of req)text+=chunk;
  const body=JSON.parse(text);
  paths.push([req.url,req.headers.authorization,!!body.messages]);
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(body.messages?{choices:[{message:{content:'OK'}}]}:{output_text:'OK'}))
 });
 const proxy=await start((req,res)=>{
  if(req.url.startsWith('/broken/')){res.writeHead(404);res.end('untrusted');return}
  if(req.url.startsWith('/moved/')){res.writeHead(307,{Location:'/api/v1/responses'});res.end();return}
  if(req.url.startsWith('/stream/')){res.writeHead(200,{'Content-Type':'text/event-stream'});res.end('data: test');return}
  const upstream=http.request({host:'127.0.0.1',port,path:req.url.replace(/^\/proxy/,''),method:req.method,headers:req.headers},r=>r.pipe(res));
  req.pipe(upstream);
 });
 const {s}=make(t);
 const root='http://0.0.0.0:'+proxy;
 const chat={mode:'chat',baseURL:root+'/proxy/v1/chat/completions',model:'test',apiKey:'fake-test'};
 assert.ok((await s.testSettings(chat)).ok);
 const saved=s.applySettings(chat);
 assert.equal(await s.runAPI('test',{type:'object'},saved.revision),'OK');
 assert.ok((await s.testSettings({...chat,mode:'responses',baseURL:root+'/proxy/v1',apiKey:''})).ok);
 for(const [seg,expected] of [['broken',/404/],['moved',/重定向/],['stream',/流式/]]){
  const result=await s.testSettings({...chat,baseURL:root+'/'+seg+'/v1'});
  assert.match(result.error,expected);assert.doesNotMatch(result.error,/untrusted|fake-test/)
 }
 assert.deepEqual(paths,[['/v1/chat/completions','Bearer fake-test',true],['/v1/chat/completions','Bearer fake-test',true],['/v1/responses',undefined,false]])
});

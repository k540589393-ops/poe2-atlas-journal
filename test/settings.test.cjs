'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {createSettings}=require('../ai-settings.cjs');
const dir=t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-settings-'));
 t.after(()=>{for(const filename of fs.readdirSync(d))fs.unlinkSync(path.join(d,filename));fs.rmdirSync(d)});
 return d
};
const settings={mode:'responses',baseURL:'https://example.com/v1',model:'sample-model',apiKey:'sk-FAKE-never-a-real-key'};
test('归一化两个端点并拒绝不安全地址、过期写入和跨地址复用',t=>{
 const d=dir(t),s=createSettings(d),before=s.getSettings();
 const a=s.applySettings({...settings,baseURL:settings.baseURL+'/responses/'});
 assert.equal(a.baseURL,settings.baseURL);assert.ok(a.hasKey);
 assert.equal(a.source,'local');assert.notEqual(a.revision,before.revision);
 assert.doesNotMatch(JSON.stringify(a),/sk-FAKE/);
 assert.doesNotMatch(fs.readFileSync(path.join(d,'ai-settings.json'),'utf8'),/sk-FAKE/);
 assert.equal(createSettings(d).getSettings().hasKey,false);
 for(const baseURL of ['http://example.com','https://bad@host.test/v1','https://host.test/x?key=1','https://host.test/v1#key','ftp://localhost','http://localhost.evil.test','https://example.com/v1/chat/completions'])
  assert.ok(s.applySettings({...settings,baseURL}).error);
 for(const [baseURL,mode] of [['https://example.com/v2','responses'],[settings.baseURL,'chat'],['https://other.test','responses']])
  assert.match(s.applySettings({...settings,mode,baseURL,apiKey:''}).error,/重新输入/);
 assert.ok(s.applySettings({clear:true,revision:before.revision}).error);
 assert.equal(s.getSettings().revision,a.revision);
 const b=s.applySettings({...settings,apiKey:'',baseURL:'https://example.com',model:'another-model',revision:a.revision});
 assert.ok(b.hasKey);assert.notEqual(b.revision,a.revision);
 const c=s.applySettings({...settings,mode:'chat',baseURL:'https://example.com/api/v1/chat/completions/'});
 assert.equal(c.baseURL,'https://example.com/api/v1');
 assert.equal(s.applySettings({mode:'codex'}).hasKey,false);
 assert.deepEqual(s.applySettings({clear:true}),before);
 assert.deepEqual(fs.readdirSync(d),[]);
});
test('本机服务仅在原地址接收密钥，测试不保存，拒绝重定向和回显',async t=>{
 const seen=[],fake=http.createServer(async(req,res)=>{
  let text='';for await(const chunk of req)text+=chunk;
  const body=JSON.parse(text);
  seen.push({path:req.url,auth:req.headers.authorization,body});
  if(body.model==='redirect'){res.writeHead(302,{Location:'/no'});res.end();return}
  if(body.model==='denied'){res.writeHead(401);res.end(settings.apiKey);return}
  res.setHeader('Content-Type','application/json');
  const result=body.model==='echo'?settings.apiKey:'{"answer":true}';
  res.end(JSON.stringify(body.messages?{choices:[{message:{content:'\x60\x60\x60json\n'+result+'\n\x60\x60\x60'}}]}:{output:[{type:'message',content:[{type:'output_text',text:result}]}]}))
 });
 await new Promise(resolve=>fake.listen(0,'127.0.0.1',resolve));
 t.after(()=>fake.close());
 const baseURL='http://127.0.0.1:'+fake.address().port+'/v1';
 const d=dir(t),s=createSettings(d),a={...settings,baseURL},schema={type:'object'};
 assert.ok((await s.testSettings(a)).ok);assert.deepEqual(fs.readdirSync(d),[]);
 assert.equal(seen[0].path,'/v1/responses');assert.equal(seen[0].body.input,'Reply only with OK.');
 const saved=s.applySettings(a);
 assert.equal(await s.runAPI('sample',schema,saved.revision),'{"answer":true}');
 assert.equal(seen[1].auth,'Bearer '+settings.apiKey);assert.deepEqual(seen[1].body.text.format.schema,schema);
 assert.equal(seen[1].body.store,false);
 const chat=s.applySettings({...a,mode:'chat',baseURL:baseURL+'/chat/completions',apiKey:''});
 assert.equal(chat.hasKey,false);
 assert.equal(await s.runAPI('sample',schema,chat.revision),'{"answer":true}');
 assert.equal(seen[2].path,'/v1/chat/completions');assert.equal(seen[2].auth,undefined);
 assert.match(seen[2].body.messages[0].content,/JSON Schema/);
 assert.equal(seen[2].body.messages[1].content,'sample');
 await assert.rejects(()=>s.runAPI('sample',schema,saved.revision),/变化/);
 for(const model of ['redirect','denied','echo']){
  const result=await s.testSettings({...a,model});
  assert.ok(result.error);assert.doesNotMatch(result.error,/sk-FAKE/)
 }
 assert.equal(seen.length,6);assert.equal(s.getSettings().revision,chat.revision)
});
test('Windows 记住密钥时，密文绑定账户和目标地址',{skip:process.platform!=='win32'},t=>{
 const d=dir(t),s=createSettings(d),file=path.join(d,'ai-settings.json');
 const saved=s.applySettings({...settings,remember:true});
 assert.equal(saved.remember,true,saved.error);
 const json=fs.readFileSync(file,'utf8');
 assert.doesNotMatch(json,/sk-FAKE/);
 assert.deepEqual(createSettings(d).getSettings(),saved);
 const changed=JSON.parse(json);
 changed.baseURL='https://different.example/v1';fs.writeFileSync(file,JSON.stringify(changed));
 const after=createSettings(d).getSettings();assert.equal(after.hasKey,false);assert.ok(after.warning);
 assert.equal(s.applySettings({...settings,apiKey:'',remember:false}).hasKey,true);
 assert.equal(createSettings(d).getSettings().hasKey,false);
 assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).protectedKey,undefined)
});

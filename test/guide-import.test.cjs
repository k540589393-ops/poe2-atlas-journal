'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {normalize,redact}=require('../guide-import.js');
test('攻略仅保留可读正文，单独记录公开来源并去掉其查询参数和片段',()=>{
 const g=normalize({title:' 电法攻略 ',text:'属性与升华\r\n 重点',source:'https://docs.qq.com/doc/example?trackingID=1#anchor'});
 assert.deepEqual(g,{title:'电法攻略',text:'属性与升华\n 重点',source:'https://docs.qq.com/doc/example'});
 assert.deepEqual(normalize(g),g);
 assert.equal(normalize({text:'示例'}).source,'');
 assert.throws(()=>normalize({text:'https://docs.qq.com/doc/example'}));
 assert.throws(()=>normalize({text:'x'.repeat(8001)}));
 assert.equal(normalize({text:'天'.repeat(8000)}).text.length,8000)
});
test('拒绝不可信来源和带有凭据的地址',()=>{
 for(const source of ['javascript:alert(1)','http://example.org','https://a:b@example.org','https://example.local/','https://127.0.0.1','https://[::1]/','https://www.wegame.com.cn/helper/poe2/#/share/fake-code'])assert.throws(()=>normalize({text:'攻略',source}))
});
test('移除链接、疑似密钥及分享码',()=>{
 const fake='fake_secret_123456789ABC';
 for(const raw of ['sk-'+fake,'API_KEY='+fake,'Bearer '+fake,'分享码：'+fake,'https://www.wegame.com.cn/helper/poe2/#/share/'+fake,'#/share/'+fake]){
  const g=normalize({title:'测试 '+raw,text:'保留 三抗\n'+raw});
  assert.ok(g.text.includes('保留 三抗'));
  assert.equal(JSON.stringify(g).includes(fake),false);
  assert.equal(redact(g.text),g.text)
 }
});

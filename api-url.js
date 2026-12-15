'use strict';
// One parser for the preview, credential binding and actual requests.
function atlasApiURL(value,mode){
 const fail=error=>({error});
 let raw=typeof value==='string'?value.trim():'';
 if(!raw||raw.length>512||/[\s\\?#@\x00-\x1f\x7f]/.test(raw))
  return fail('请填写接口地址。地址里不能带密钥、空格、查询参数或片段。');
 const implied=!/^https?:\/\//i.test(raw);
 if(implied){
  if(!/^(?:localhost|\[::1\]|(?:\d{1,3}\.){3}\d{1,3})(?::\d+)?(?:\/|$)/i.test(raw))return fail('请填写完整地址，例如 http://127.0.0.1:1234/v1 或 https://example.com/v1。');
  raw='http://'+raw;
 }
 let u;
 try{u=new URL(raw)}catch{return fail('无法识别接口地址，请检查主机、端口和路径。')}
 if(!/^https?:\/\/[^/]/i.test(raw)||u.username||u.password||u.port==='0')return fail('请检查主机和端口，地址里不能带账号或密钥。');
 const http=u.protocol==='http:',wildcard=http&&u.hostname==='0.0.0.0';
 if(wildcard)u.hostname='127.0.0.1';
 const local=['localhost','[::1]'].includes(u.hostname)||/^127\.\d+\.\d+\.\d+$/.test(u.hostname);
 const lan=http&&/^(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+$/.test(u.hostname);
 if(http&&!local&&!lan)return fail('公网接口请用 HTTPS。局域网 HTTP 请填写可信设备的私有 IP，本机反代可用 127.0.0.1。');
 const path=u.pathname.replace(/\/+$/,'');
 const ends={chat:'/chat/completions',responses:'/responses'};
 const detected=Object.keys(ends).find(k=>path.endsWith(ends[k]));
 if(detected&&mode!==detected)return {error:'该地址需要选择 '+(detected==='chat'?'Chat Completions':'Responses')+' 协议。',detected};
 const suffix=ends[mode];
 if(!suffix)return fail('请选择 API 协议。');
 const prefix=detected?path.slice(0,-suffix.length):path;
 if(detected&&(prefix.endsWith('/')||Object.values(ends).some(s=>prefix.endsWith(s))))return fail('接口路径有重复，请只填写一次接口路径。');
 const base=u.origin+(prefix||(detected?suffix:'/v1'));
 return {base,url:base.endsWith(suffix)?base:base+suffix,local,lan,wildcard,detected};
}
if(typeof module==='object'&&module.exports)module.exports=atlasApiURL;

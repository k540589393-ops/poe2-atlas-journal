'use strict';
let busy=false;
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(!/^http:\/\/127\.0\.0\.1:1864[0-3]\//.test(sender.url||''))return;
 if(busy){respond({error:'请等待上次查询完成。'});return}
 busy=true;
 (async()=>{
  const tabs=await chrome.tabs.query({url:'https://poe.game.qq.com/trade2/*'});
  if(!tabs.length)return {error:'请先在同一浏览器中打开并登录国服官方市集，再重试。'};
  if(msg.queries?.length===0)return chrome.tabs.sendMessage(tabs[0].id,{type:'atlas-ping'});
  return chrome.tabs.sendMessage(tabs[0].id,{...msg,type:'atlas-search-only'})
 })().then(respond,()=>respond({error:'请刷新已打开的国服市集页面，确保新版扩展已加载。'})).finally(()=>{busy=false});
 return true
});

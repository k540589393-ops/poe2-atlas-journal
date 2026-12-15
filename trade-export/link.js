'use strict';
if(/^http:\/\/127\.0\.0\.1:1864[0-9]$/.test(location.origin)){
 document.documentElement.setAttribute('data-atlas-quote','2');
 document.documentElement.setAttribute('data-atlas-panel','1');
 document.documentElement.setAttribute('data-atlas-gear','1');
 document.documentElement.setAttribute('data-atlas-cn','1');
 document.documentElement.setAttribute('data-atlas-stock','1');
 window.addEventListener('message',async e=>{
  if(e.source!==window||e.origin!==location.origin||e.data?.type!=='atlas-query-cn'||typeof e.data.id!=='string')return;
  const {id,queries,league}=e.data;
  let result;
  try{result=await chrome.runtime.sendMessage({id,queries,league})}catch{result={error:'扩展连接失效，请刷新手记和市集页面。'}}
  window.postMessage({type:'atlas-answer-cn',id,result},location.origin)
 })
}

'use strict';
// Visible item cards only. No requests, storage, cookie access or seller info.
(()=>{
 const button=document.createElement('button');
 button.type='button';button.textContent='手记 · 复制候选';
 button.style.cssText='position:fixed;bottom:24px;right:20px;z-index:2147483000;background:#192524;color:#f2d19e;border:1px solid #a18e6b;border-radius:6px;padding:9px 16px;font-size:14px;cursor:pointer';
 document.body.append(button);
 button.addEventListener('click',async()=>{
  const result=[],seen=new Set();
  for(const row of document.querySelectorAll('.resultset .row')){
   if(!row.getClientRects().length)continue;
   const popup=row.querySelector('.item-popup__content')||row.querySelector('.itemPopupContainer');
   if(!popup)continue;
   const text=parseItemData(popup);
   if(!text.startsWith('物品类别:')||!text.includes('--------'))continue;
   const price=row.querySelector('.price,.price-value,.listing-price,[data-field="price"]');
   const raw=price?.textContent.trim()||'',unit=price?.querySelector('img')?.alt||'';
   const m=(raw+' '+unit).trim().match(/^(?:标价|售价|一口价|直购价)?\s*[:：]?\s*([1-9]\d{0,3})\s*(?:×|x)?\s*(?:崇高石|Exalted Orb|exalted)$/i);
   const item=text+'\n标价 '+(m?m[1]+' E':'待核对');
   if(!seen.has(item)){seen.add(item);result.push(item)}
   if(result.length>=12)break
  }
  if(!result.length){button.textContent='未识别到物品，请手动复制';return}
  try{
   await navigator.clipboard.writeText(result.join('\n\n'));
   button.textContent='已复制 '+result.length+' 件 · 请核价'
  }catch{
   const box=document.createElement('textarea');
   box.value=result.join('\n\n');box.style.cssText='position:fixed;right:20px;bottom:75px;z-index:2147483001;width:380px;height:180px;background:#15171a;color:white';
   document.body.append(box);box.focus();box.select();box.onblur=()=>box.remove();
   button.textContent='按 Ctrl+C 复制已选内容'
  }
 })
})();

'use strict';
// One pasted CN Ctrl+C item. No clipboard, file, URL, market or profile access.
// Section order mirrors trade-export/parser.js. Reuse the market's current
// weapon panel, not base stats or an assumed 20% quality calculation.
const {weaponAudit}=require('./trade-export/weapon-panel.js');
const {requirements}=require('./transition-core.js');
const check=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{publicMessage:message})};
const kindError='请粘贴侍从使用的节杖。权杖、短杖和长杖不适用。';
const inputError='请只粘贴一件已鉴定节杖的国服 Ctrl+C 文本，移除链接、账号和备注。';
const panelError='节杖面板缺失、重复或无法解析。请保留完整伤害区间、暴击率和每秒攻击次数。';
const damageTypes={物理:'physical',火焰:'fire',冰霜:'cold',闪电:'lightning',混沌:'chaos',元素:'untyped'};
const elements=['fire','cold','lightning'];
const reqKeys={等级:'level',力量:'str',敏捷:'dex',智慧:'int'};
const rarityNames={普通:'普通',魔法:'魔法',稀有:'稀有',传奇:'传奇',normal:'普通',magic:'魔法',rare:'稀有',unique:'传奇',未核实:null};
const itemStates={已腐化:'corrupted',已污染:'corrupted',corrupted:'corrupted',
 已镜像:'mirrored',已复制:'mirrored',mirrored:'mirrored',已圣化:'sanctified',sanctified:'sanctified'};
const clean=s=>s.normalize('NFKC').trim();
const property=s=>clean(s).replace(/\s*\((?:augmented|unmet|增幅|已增幅|已强化|未满足)\)/gi,'').trim();

function parseRequirements(raw,warnings){
 const req={levelReq:null,strReq:null,dexReq:null,intReq:null},unknown='节杖穿戴需求不完整，缺少的等级或属性请在游戏内核对。';
 if(!raw){warnings.push(unknown);return req}
 if(/^(?:无|无需求)$/.test(raw))return {levelReq:0,strReq:0,dexReq:0,intReq:0};
 let complete=true;
 for(const part of raw.split(/[,、·;]/)){
  const rest=part.trim();
  if(!rest)continue;
  const tokens=rest.match(/(?:等级|力量|敏捷|智慧)\s*:?\s*\d{1,4}|\d{1,4}\s*(?:等级|力量|敏捷|智慧)/g)||[];
  // Do not reinterpret e.g. 物品等级 or a fragment of a malformed number.
  if(tokens.join('').replace(/\s+/g,'')!==rest.replace(/\s+/g,'')){
   complete=false;continue
  }
  for(const token of tokens){
   const key=reqKeys[token.match(/等级|力量|敏捷|智慧/)[0]];
   const value=requirements(token)[key];
   check(value<=(key==='level'?100:9999)&&req[key+'Req']===null,'节杖需求重复或超出范围，请重新复制。');
   req[key+'Req']=value
  }
 }
 if(Object.values(req).every(n=>n===null))complete=false;
 if(complete)for(const k of ['strReq','dexReq','intReq'])req[k]??=0;
 if(!complete||req.levelReq===null)warnings.push(unknown);
 return req
}

function parseStaff(text){
 check(typeof text==='string'&&text.length>0&&text.length<=8192,inputError);
 const body=text.trim(),safe=clean(body);
 check(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>@\\]|:\/\/|www\.|(?:^|\s)(?:sk-|gh[pousr]_|github_pat_)|[a-z\d_-]{40,}|(?:api[_ -]?key|token|密钥|密码|分享码|账号)\s*[:=]/i.test(safe),inputError);
 const lines=body.split(/\r\n?|\n/).map(s=>s.trim()).filter(Boolean);
 check(lines.length<=96&&lines.every(s=>s.length<=240),inputError);
 const divider=lines.indexOf('--------');
 check(/^物品类别\s*:\s*节杖$/.test(clean(lines[0]||'')),kindError);
 const rarityKey=/^稀有度\s*:\s*(.+)$/.exec(clean(lines[1]||''))?.[1].toLowerCase();
 check((divider===3||divider===4)&&Object.hasOwn(rarityNames,rarityKey),inputError);
 const rarity=rarityNames[rarityKey],states=new Set();
 const name=lines[2],base=lines[divider-1];
 check([name,base].every(s=>/^[\p{Script=Han} ·・'’\-]{1,60}$/u.test(s)&&!/账号|帐号|密码|密钥|登录|指令/.test(s)),inputError);
 check(/节杖$/.test(base)&&!/(?:权杖|短杖|长杖|法杖)/.test(base),kindError);
 const warnings=[],mods=[],ranges={},allElements=[];
 if(rarity==null)warnings.push('来源未提供稀有度，请在游戏内核对物品状态。');
 let speed,crit,reqText,inReq=false,modsStarted=false,seenPanel=false,hasIlvl=false,hasSocketLine=false,sockets=null;
 for(const original of lines.slice(divider+1)){
  if(original==='--------'){inReq=false;continue}
  const line=property(original);
  check(!/^(?:物品类别|稀有度)\s*:|^(?:未鉴定|Unidentified)$/i.test(line),inputError);
  if(/^(?:需求|需要)\s*:/.test(line)){
   check(!modsStarted&&reqText===undefined,inputError);
   reqText=line.slice(line.indexOf(':')+1).trim();inReq=true;continue
  }
  if(inReq&&/^(?:等级|力量|敏捷|智慧|\d)/.test(line)){reqText+=', '+line;continue}
  inReq=false;
  if(/^物品等级\s*:/.test(line)){
   check(!hasIlvl&&!modsStarted&&/^物品等级\s*:\s*\d{1,3}$/.test(line),inputError);
   hasIlvl=true;continue
  }
  if(/^插槽\s*:/.test(line)){
   check(!hasSocketLine&&!modsStarted,inputError);
   hasSocketLine=true;
   const raw=line.slice(line.indexOf(':')+1).trim();
   if(/^S(?:[\s-]+S){0,11}$/i.test(raw))sockets=raw.match(/S/gi).length;
   else if(/^(?:无|\d|1[0-2])$/.test(raw))sockets=raw==='无'?0:Number(raw);
   continue
  }
  if(/^(?:品质(?:\s*\([^)]*\))?|武器范围|武器距离|范围|授予技能|获得技能)\s*:/.test(line)||line==='节杖')continue;
  const m=/^(物理伤害|元素伤害|火焰伤害|冰霜伤害|闪电伤害|混沌伤害|(?:攻击)?暴击(?:几率|率)|每秒攻击次数|攻击速度)\s*:\s*(.*)$/.exec(line);
  if(m){
   check(!modsStarted&&!hasIlvl,panelError);
   const [,label,value]=m;
   if(label.includes('暴击')){
    check(crit===undefined&&/^\d{1,3}(?:\.\d{1,4})?\s*%$/.test(value),panelError);
    crit=parseFloat(value);check(crit<=100,panelError);
   }else if(label==='每秒攻击次数'||label==='攻击速度'){
    check(speed===undefined&&/^\d{1,2}(?:\.\d{1,4})?$/.test(value)&&Number(value)>=0.01,panelError);
    speed=value
   }else{
    const key=damageTypes[label.slice(0,2)];
    const parts=value.split(/\s*[,、·]\s*/);
    check(!ranges[key]&&(key==='untyped'?parts.length<=3:parts.length===1),panelError);
    const total=[0,0];
    for(const part of parts){
     const range=/^(\d{1,7})\s*[-–—至]\s*(\d{1,7})$/.exec(part);
     check(range&&+range[1]<=+range[2],panelError);
     total[0]+=+range[1];total[1]+=+range[2];
     if(key==='untyped'||elements.includes(key))allElements.push(range[1]+'-'+range[2])
    }
    ranges[key]=total;seenPanel=true
   }
   continue
  }
  if(Object.hasOwn(itemStates,line.toLowerCase())){
   states.add(itemStates[line.toLowerCase()]);continue
  }
  if(/^(?:备注|注释|标价|售价|Note)\s*:|^~(?:b\/o|price)\s/i.test(line))continue;
  check(seenPanel&&speed!==undefined&&crit!==undefined&&!/^(?:\S*伤害|暴击率|每秒攻击次数|精魂|权杖|短杖|长杖|法杖|物品等级)\s*(?::|\d)/.test(line),panelError);
  // Status, requirements and item metadata cannot become attack modifiers.
  // Retain the original source suffixes (rune, implicit, crafted, etc.).
  const mod=line.replace(/\s*\((?:rune|implicit|crafted|fractured|enchant|desecrated|mutated|vaal|corrupted|explicit)\)$/i,'');
  check(mods.length<32&&/\p{Script=Han}/u.test(mod)&&!/[\[\]{}=]|[a-z]{3,}|密钥|账号|帐号|密码|分享码|登录|卖家|指令|微信|私聊/i.test(mod),inputError);
  check(!mod.includes(':')||/^(?:羁绊|绑定|符文|灌注)\s*:/.test(mod),inputError);
  if(!/\d|击中|伤害|击退|命中|格挡|闪避|暴击|攻击|技能|诅咒|元素|抗性|偷取|冻结|点燃|感电|猛攻|穿透|护甲|免疫|投射物/.test(mod)&&mod===line)continue;
  modsStarted=true;mods.push(original)
 }
 check(seenPanel&&speed!==undefined&&crit!==undefined,panelError);
 check(!ranges.untyped||!elements.some(k=>ranges[k]),'同时出现元素总栏与单项伤害，无法排除重复，请只保留原始面板的一种写法。');
 if(ranges.untyped)warnings.push('元素伤害没有分项标签，已计入武器秒伤，具体类型未知。');
 if(states.size)warnings.push('节杖有特殊物品状态，请先核对能否改动镶嵌物。');
 warnings.push(sockets===null?'插槽总数未知，请核对实际镶嵌情况。':'插槽仅表示显示的总数，不能据此判断空孔、绑定或能否替换。');
 const panel={speed:[speed]};
 for(const k of ['physical','chaos'])if(ranges[k])panel[k]=[ranges[k].join('-')];
 if(allElements.length)panel.elemental=allElements;
 const {current:dps,aps}=weaponAudit({lines:panel},'dps',0);
 check(dps>=0.01&&dps<=1e6,panelError);
 for(const k of Object.values(damageTypes))ranges[k]??=[0,0];
 const untypedRanges=ranges.untyped[1]?allElements.map(r=>r.split('-').map(Number)):[];
 return {name,base,rarity,states:[...states],...parseRequirements(reqText,warnings),sockets,aps,crit,...ranges,...(untypedRanges.length?{untypedRanges}:{}),dps,mods,warnings}
}
module.exports={parseStaff};

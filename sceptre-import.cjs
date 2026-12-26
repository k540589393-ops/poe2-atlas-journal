'use strict';
// One pasted CN item. Keep the section order and source suffixes used by
// trade-export/parser.js and staff-import.cjs, but a Sceptre has a Spirit
// panel and skill grants, not the Quarterstaff damage panel. No clipboard I/O.
const {requirements}=require('./transition-core.js');
const {active}=require('./poe2db.js');
const invalid='请只粘贴一件已鉴定权杖的国服 Ctrl+C 文本，移除链接、账号和备注。';
const wrongKind='请粘贴本体权杖（短杖）。侍从节杖、法杖和长杖不适用。';
const badPanel='请保留唯一且完整的权杖精魂面板，不能用词缀、品质或底材推算。';
const badReq='权杖穿戴需求重复或超出范围，请重新复制。';
const check=(ok,msg=invalid)=>{if(!ok)throw Object.assign(Error(msg),{publicMessage:msg})};
const states={已腐化:'corrupted',已污染:'corrupted',corrupted:'corrupted',
 已镜像:'mirrored',已复制:'mirrored',mirrored:'mirrored',已圣化:'sanctified',sanctified:'sanctified'};
const warningsByCode={
 requirements:'穿戴需求缺失或不完整，请核对本体的等级与属性。',
 grants:'未能完整确认权杖授予的技能，请在游戏内核对。不能按底材推断净化类型。',
 skillLevel:'授予技能的等级缺失、冲突或超出可核范围，请在游戏内核对。',
 spiritRestriction:'存在影响精魂使用或保留的特殊词缀，请核对换装后的精魂和技能开关。',
 unknownSockets:'插槽总数未知，请核对实际镶嵌情况。',
 unknownRarity:'稀有度未核实，请核对装备状态。',
 corrupted:'权杖已腐化，请核对能否改动镶嵌物。',
 mirrored:'权杖已镜像，请核对能否改动镶嵌物。',
 sanctified:'权杖已圣化，请核对能否改动镶嵌物。',
 extraCraft:'发现额外工艺词缀，替换镶嵌物可能导致已有词缀失效。',
 unknownLine:'有未识别的物品行，请核对原物品状态与词缀。'
};
const normalize=s=>s.normalize('NFKC').trim();
const suffix=/\s*\((?:rune|implicit|crafted|fractured|enchant|desecrated|mutated|vaal|corrupted|explicit)\)$/i;
const modTerms=/精魂|保留|在场|友军|召唤|光环|攻击|施法|暴击|命中|伤害|技能|羁绊|工艺|插槽|抗性|属性|力量|敏捷|智慧|生命|魔力|护盾|护甲|闪避|格挡|稀有度|击中|元素|冻结|点燃|感电|穿透|诅咒|免疫|范围|配置|速度|魔侍|增益|伙伴|同伴|咒符|神龛|阻滞/;
const attrs={等级:'level',力量:'str',敏捷:'dex',智慧:'int'};
function readRequirements(raw,risks){
 if(/^(?:无|无需求)$/.test(raw))return '无需求';
 const values={};
 for(const part of (raw||'').split(/[,、·;]/)){
  const tokens=part.match(/(?:等级|力量|敏捷|智慧)\s*:?\s*\d{1,4}|\d{1,4}\s*(?:等级|力量|敏捷|智慧)/g)||[];
  if(!tokens.length||tokens.join('').replace(/\s/g,'')!==part.replace(/\s/g,'')){
   risks.add('requirements');continue
  }
  for(const token of tokens){
   const label=token.match(/等级|力量|敏捷|智慧/)[0],key=attrs[label];
   const n=requirements(token)[key];
   check(!Object.hasOwn(values,label)&&(key!=='level'||n>=1&&n<=100),badReq);
   values[label]=n
  }
 }
 if(!values.等级)risks.add('requirements');
 return Object.keys(attrs).filter(k=>Object.hasOwn(values,k)).map(k=>k+' '+values[k]).join(' · ')
}

// CN trade skill entries use 获得技能: 等级 # 名称. Unlike the name of a
// Shrine Sceptre, this line can distinguish the three Purity grants.
function grant(line,skills,risks){
 const prefix=/^(?:获得|授予)(?:技能(?:\s*:\s*|\s+|(?=等级\s*\d|\d+\s*级))|\s*(?=(?:等级\s*:?\s*\d+|\d+\s*级).+技能$))/;
 if(!prefix.test(line))return false;
 let value=line.replace(prefix,'').trim();
 const first=/^(?:等级\s*:?\s*(\d+)|(\d+)\s*级)\s*/.exec(value);
 const last=/\s*\(?(?:等级\s*:?\s*(\d+)|(\d+)\s*级)\)?$/.exec(value);
 const m=first||last;
 if(m)value=value.replace(m[0],'').trim();
 value=value.replace(/\s*技能$/,'').trim().replace(/^[「『“](.*)[」』”]$/,'$1')
  .replace(/^\[(?:[A-Za-z0-9_]+\|)?([^\[\]|]+)\]$/,'$1');
 if(value==='魔侍武士召唤生物')value='魔侍武士';
 // Only catalogue labels may leave the parser as skill names.
 if(!Object.hasOwn(active,value)){risks.add('grants');return true}
 const n=m&&Number(m[1]||m[2]);
 const level=n>=1&&n<=40?n:null;
 if(!level)risks.add('skillLevel');
 if(skills.has(value)&&skills.get(value)!==level){
  skills.set(value,null);risks.add('skillLevel')
 }else skills.set(value,level);
 return true
}
function parseSceptre(raw){
 check(typeof raw==='string'&&raw.length>0&&raw.length<=8192);
 const body=normalize(raw);
 check(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>@\\]|:\/\/|www\.|(?:sk-|gh[pousr]_|github_pat_)|[a-z\d_-]{40,}|(?:api[_ -]?key|token|cookie|密钥|密码|分享码|账号|帐号)\s*[:=]/i.test(body));
 const lines=raw.trim().split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean);
 check(lines.length<=96&&lines.every(s=>s.length<=240));
 const divider=lines.indexOf('--------');
 check(/^物品类别\s*:\s*(?:权杖|短杖)$/.test(normalize(lines[0]||'')),wrongKind);
 const rarity=/^稀有度\s*:\s*(普通|魔法|稀有|传奇|Normal|Magic|Rare|Unique|未核实)$/i.exec(normalize(lines[1]||''))?.[1];
 check(rarity&&(divider===3||divider===4));
 const name=lines[2],base=lines[divider-1];
 check([name,base].every(s=>/^[\p{Script=Han} ·・'’\-]{1,60}$/u.test(s)&&!/账号|帐号|密码|密钥|登录|指令/.test(s)));
 check(/(?:权杖|短杖)$/.test(base)&&!/节杖|法杖|长杖/.test(base),wrongKind);
 const risks=new Set(),skillMap=new Map(),mods=[];
 if(rarity==='未核实')risks.add('unknownRarity');
 let spirit,reqText,sockets=null,inReq=false,seenSockets=false,ilvl=false;
 for(const original of lines.slice(divider+1)){
  if(original==='--------'){inReq=false;continue}
  const line=normalize(original).replace(/\s*\((?:augmented|unmet|已增幅|增幅|已强化|未满足)\)/gi,'').trim();
  check(!/^(?:物品类别|稀有度)\s*:|^(?:未鉴定|Unidentified)$/i.test(line));
  check(!/^(?:节杖|法杖|长杖|(?:物理|火焰|冰霜|闪电|混沌|元素)伤害\s*:|(?:攻击)?暴击(?:几率|率)\s*:|每秒攻击次数\s*:|攻击速度\s*:)/.test(line),wrongKind);
  if(/^(?:权杖|短杖)$/.test(line)||/^品质(?:\s*\([^)]*\))?\s*:\s*[+-]?\d{1,3}\s*%$/.test(line))continue;
  if(/^精魂\s*:|^精魂\s+\d+$/.test(line)){
   const panel=/^精魂(?:\s*:\s*|\s+)\+?(\d{1,4})$/.exec(line);
   check(spirit==null&&!ilvl&&!mods.length&&panel,badPanel);
   spirit=+panel[1];continue
  }
  if(/^(?:需求|需要)\s*:/.test(line)){
   check(reqText===undefined&&!mods.length,badReq);
   reqText=line.slice(line.indexOf(':')+1).trim();inReq=true;continue
  }
  if(inReq&&/^(?:等级|力量|敏捷|智慧|\d|无需求)/.test(line)){
   reqText+=(reqText?', ':'')+line;continue
  }
  inReq=false;
  if(/^物品等级\s*:/.test(line)){
   check(!ilvl&&!mods.length&&/^物品等级\s*:\s*\d{1,3}$/.test(line));
   ilvl=true;continue
  }
  if(/^插槽\s*:/.test(line)){
   check(!seenSockets&&!mods.length);
   seenSockets=true;
   const value=line.slice(line.indexOf(':')+1).trim();
   if(/^S(?:[\s-]+S){0,11}$/i.test(value))sockets=value.match(/S/gi).length;
   else if(/^(?:无|\d|1[0-2])$/.test(value))sockets=value==='无'?0:Number(value);
   continue
  }
  if(Object.hasOwn(states,line.toLowerCase())){risks.add(states[line.toLowerCase()]);continue}
  if(/^(?:备注|注释|标价|售价|Note)\s*:|^~(?:b\/o|price)\s/i.test(line))continue;
  const mod=line.replace(suffix,'');
  check(!/密钥|账号|帐号|密码|分享码|登录|卖家|指令|微信|私聊|[{}=]/.test(mod));
  if(grant(mod,skillMap,risks))continue;
  check(!/\[|\]|[a-z]{3,}/i.test(mod)&&(!mod.includes(':')||/^(?:羁绊|绑定|符文|灌注)\s*:/.test(mod)));
  if(!modTerms.test(mod)){
   risks.add('unknownLine');continue
  }
  check(spirit!==undefined,badPanel);
  check(mods.length<32);
  if(/额外.*工艺|工艺.*额外/.test(mod))risks.add('extraCraft');
  if(/精魂|保留/.test(mod)&&!/^该装备精魂(?:提高|降低)\s*\d+%$/.test(mod))risks.add('spiritRestriction');
  mods.push(original)
 }
 check(spirit!==undefined,badPanel);
 if(!skillMap.size)risks.add('grants');
 if(sockets===null)risks.add('unknownSockets');
 const req=readRequirements(reqText,risks);
 const skills=Array.from(skillMap,([name,level])=>({name,level}));
 const warnings=Array.from(risks,k=>warningsByCode[k]);
 if(sockets!==null)warnings.push('插槽仅表示显示的总数，不能据此判断空孔、绑定或能否替换。');
 // The panel already reflects local quality and Spirit modifiers. Retain the
 // original modifier text for review without adding it to the panel again.
 return {name,base,kind:'权杖',props:'精魂 '+spirit,spirit,req,mods,grants:[...skillMap.keys()],skills,sockets,risks:[...risks],warnings}
}
module.exports={parseSceptre};

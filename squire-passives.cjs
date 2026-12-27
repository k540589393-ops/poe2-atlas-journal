'use strict';
const {allocated}=require('./build-kit.js');
const graph=require('./passive-core.js');
const tree=require('./passive-tree.js');
const {modsFromLines}=require('./squire-output.cjs');
const radius=require('./squire-radius.cjs');
const {isTalentName}=require('./wegame-talents.cjs');
const list=a=>Array.isArray(a)?a:[];
const norm=s=>typeof s==='string'?s.trim().toLowerCase().replace(/\s+/g,''):'';
const round=n=>Math.round(n*1e5)/1e5;
const aliases=new Map([['伊泽洛骑士',9863],['尊崇导师',52006]]);
const flags={4661:'inspiringLeader',8791:'sturdyAlly',46365:'giganticFollowing',32976:'gemEnthusiast',52006:'mentor'};
const options={
 36189:[['马拉克斯战旗领主','Bannerlord of the Maraketh'],['卡鲁战旗领主','Bannerlord of the Karui'],
  ['瓦尔战旗领主','Bannerlord of the Vaal'],['艾兹麦战旗领主','Bannerlord of the Ezomyte'],['卡古兰战旗领主','Bannerlord of the Kalguur']],
 52121:[['信仰圣战','Crusade of Faith'],['正义圣战','Crusade of Justice']]
};
// The profile can override a node by name. An option is never an additional
// allocation, and a name belonging to a different node cannot activate it.
function sameName(n,name){
 return [n.name,n.en].some(s=>norm(s)===norm(name))||aliases.get(norm(name))===n.id
}
function anointId(name,role){
 if(!name)return null;
 const alias=aliases.get(norm(name));
 if(alias)return alias;
 const matches=graph.search(name,30,role).filter(n=>n.kind==='notable'&&sameName(n,name));
 return matches.length===1?matches[0].id:null
}
function field(line){
 const compact=line.replace(/\s+/g,'');
 const cn=/^(?:战旗技能的光环强度|旗帜技能的光环强度|光环技能的强度|光环技能的幅度|光环强度)(提高|降低)(\d+)%$/.exec(compact);
 if(cn)return ['aura',+cn[2]*(cn[1]==='提高'?1:-1)];
 const en=/^(?:Banner Skills have )?(\d+)% increased Aura Magnitudes?(?: of Aura Skills)?$/i.exec(line);
 if(en)return ['aura',+en[1]];
 const area=/^在场范围(提高|降低)(\d+)%$/.exec(compact);
 if(area)return ['presence',+area[2]*(area[1]==='提高'?1:-1)];
 const extra=/^Companions gain (\d+)% Damage as Extra (Cold|Chaos) Damage$/.exec(line);
 if(extra)return ['extra'+extra[2],+extra[1]];
 const companion=/^Companions (?:have|deal) (\d+)% increased (Attack Speed|Damage|Critical Hit Chance)$/.exec(line);
 if(companion)return [{'Attack Speed':'minionSpeed',Damage:'minionDamage','Critical Hit Chance':'minionCrit'}[companion[2]],+companion[1]];
 const mods=modsFromLines([line.replace(/^伙伴的/,'召唤生物的')]);
 return Object.entries(mods).find(([k,v])=>k!=='ignored'&&v!==0)
}
function equipped(gear,set){
 const out=[];
 for(const g of gear){
  const hand=/^(?:Weapon|Offhand)(2?)$/.exec(g.slot);
  if(hand&&(hand[1]||'1')!==set)continue;
  if(!hand&&!/^(?:Helm|Gloves|Boots|BodyArmour|Belt|Amulet|Ring2?)$/.test(g.slot))continue;
  out.push(g)
 }
 const copy=out.find(g=>/^Ring2?$/.test(g.slot)&&(g.name==='卡兰德之触'||g.mods?.includes('映射另一枚戒指')));
 return out.flatMap(g=>g===copy?[]:copy&&/^Ring2?$/.test(g.slot)?[g,g]:[g])
}
// PoB2 0.26.0, SupportEnduringLegacyReservationPlayer and the three
// BannerPlayer stat sets. Calculate one conditional scenario, never patch
// the imported sheet. The game may round each individual aura separately.
function bannerFacts(p,r,gearAura,treeAura,allies){
 const skills=list(p.skills).filter(g=>['不灭传承','Enduring Legacy'].includes(g?.name));
 const {skill,flags:linked,formed}=require('./banner-source.cjs').resolve(p);
 const n=String(skill?.level??'').trim().match(/^(\d{1,2})(?:\s*[(（](?:最高等级|Max Level)[)）])?$/i);
 const level=n&&+n[1]>=1&&+n[1]<=40?+n[1]:null;
 const enabled=formed&&linked.length>0;
 const more=level===null?null:level-(level>31?60:70);
 const increased=treeAura+gearAura;
 const multiplier=!enabled||more===null||r.stale||increased<=-100?null:round((100+increased)*(100+more)/10000);
 const scale=n=>multiplier===null?null:round(n*multiplier);
 const perBanner=r.inspiringLeader===null||multiplier===null?null:r.inspiringLeader?scale(25):0;
 const conditionalResist=perBanner===null?null:round(perBanner*linked.length);
 const floorPerBannerTotal=perBanner===null?null:Math.floor(perBanner)*linked.length;
 const effects={};
 if(multiplier!==null){
  if(linked.includes('战旗'))Object.assign(effects,{attackDamageMore:scale(25),attackSpeed:scale(25),accuracy:scale(50)});
  if(linked.includes('抗争战旗'))Object.assign(effects,{armourEvasionMore:scale(30),movementSpeed:scale(30)});
  if(linked.includes('恐怖战旗'))Object.assign(effects,{ailmentThresholdMore:scale(60),maxEleRes:scale(4),flaskChargesPerMinute:scale(30)});
  r.limits.push('假设各旗已开启且分别生效，按条件计入估算上限和在场攻击指数。精魂、辅助、覆盖和取整待核对，不重复加到实测总抗。')
 }else if(skills.length)r.limits.push('未核实唯一的不灭传承、等级、胸甲、旗帜连接或天赋版本，暂停旗帜试算。');
 if(!allies)r.limits.push('独行战士使光环增益对友军无效，旗帜数值仅供本体参考。');
 return {level,linked,treeIncreased:treeAura,gearIncreased:gearAura,increased,more,multiplier,perBanner,conditionalResist,
  floorPerBannerTotal,effects,allies,areaMore:level===null?null:level-61}
}
function passiveFacts(p={},set='auto'){
 const role=p.role||'',t=p.talents;
 set=['1','2'].includes(String(set))?String(set):'auto';
 const revision=t?.version||t?.tree_version;
 const mismatch=!!revision&&!['1.0','1_0','1.0.0',graph.version].includes(revision);
 const stale=!Array.isArray(t?.allocated)||!!t.stale||mismatch;
 const normalizeIds=ids=>list(ids).map(Number).filter(x=>Number.isInteger(x)&&x>0&&x<=65535);
 const ids=stale?[]:allocated({allocated:normalizeIds(t.allocated),set1:normalizeIds(t.set1),set2:normalizeIds(t.set2)},set);
 const r={version:tree.version,set,count:ids.length,stale,unknown:[],overrides:[],anoints:[],contributions:[],limits:[],
  presence:0,gearPresence:0,extraCold:0,extraChaos:0,allAttributes:0,reducedRequirements:0,mods:modsFromLines([])};
 for(const k of Object.values(flags))r[k]=stale?null:false;
 if(stale)r.limits.push(mismatch?'天赋版本与当前树不匹配，未计树上加成。':'天赋缺失或过期，未计树上加成。');
 if(set==='auto')r.limits.push('武器组未确认，仅取共用天赋，排除两组手持装备。');
 const gear=equipped(list(p.gear).filter(Boolean),set);
 r.campaign=graph.quest.facts(ids,t?.rewards);
 const sources=new Map(ids.filter(id=>!graph.quest.known(id)).map(id=>[id,'tree']));
 r.nodeCount=sources.size;
 for(const item of gear.filter(g=>g.slot==='Amulet')){
  for(const line of list(item.mods).flatMap(raw=>typeof raw==='string'?raw.split(/[\r\n]+/):[])){
   const text=/^(?:\{enchant\}\s*)?(?:配置|Allocates)\s+(.+)$/i.exec(line.trim())?.[1]?.replace(/\s*[(（]enchant[)）]$/i,'').trim();
   if(!text)continue;
   const id=anointId(text,role);
   if(!id){r.limits.push('项链涂油未能对应唯一节点，未计入。');continue}
   const name=graph.lookup(id,role).name;
   if(!r.anoints.includes(name))r.anoints.push(name);
   if(!sources.has(id))sources.set(id,'anoint')
  }
 }
 let treeAura=0,gearAura=0,allies=true;
 r.radius=stale?null:radius.coverage(p,sources);
 if(r.radius&&[...r.radius.notables,...r.radius.small,{id:r.radius.socket}].some(({id})=>
  t.names?.[id]&&!sameName(graph.lookup(id,role),t.names[id])))r.radius=null;
 const ignored=new Set();
 for(const [id,source] of sources){
  const n=graph.lookup(id,role);
  if(!n||(n.ascendancy&&!(n.ascendancy==='骑士'&&['knight','骑士','duelist2'].includes(norm(role))))){r.unknown.push(id);continue}
  const override=source==='tree'?t.names?.[id]:null;
  if(override&&!sameName(n,override)){
   const match=options[id]?.find(pair=>pair.some(name=>norm(name)===norm(override)));
   r.overrides.push({id,name:match?.[0]||(isTalentName(override)?override:'未知选择'),verified:!!match});
   if(!match){r.unknown.push(id);if(flags[id])r[flags[id]]=null}
   // 36189 grants an active skill. 52121 changes the player's conditional
   // damage and defences. Neither grants unconditional companion damage.
   continue
  }
  if(flags[id])r[flags[id]]=true;
  if(n.id===12964)allies=false;
  for(const stat of n.stats){
   const modifier=/^(所有属性提高|装备和技能宝石的属性需求降低)\s*(\d+)%$/.exec(stat);
   if(modifier){
    const key=modifier[1]==='所有属性提高'?'allAttributes':'reducedRequirements',value=radius.scaled(r.radius,id,Number(modifier[2]));
    r[key]+=value;r.contributions.push({id,name:n.name,stat,key,value,source});continue
   }
   const effect=field(stat);
   if(effect){
    const [key,raw]=effect,value=radius.scaled(r.radius,id,raw);
    if(key==='aura')treeAura+=value;
    else if(['presence','extraCold','extraChaos'].includes(key))r[key]+=value;
    else r.mods[key]+=value;
    r.contributions.push({id,name:n.name,stat:value===raw?stat:stat+'（范围修正后 '+value+'%）',key,value,source})
   }else if(/(?:伙伴|友军|召唤生物|Minion|Companion|Allies)/i.test(stat)&&/伤害|攻击|暴击|保留|猛攻|命中|技能速度|Damage|Speed|Crit/i.test(stat)){
    ignored.add(stat)
   }
  }
 }
 for(const g of gear)for(const line of list(g.mods)){
  if(typeof line!=='string'||!/在场范围|光环|Aura/.test(line))continue;
  const effect=field(line.replace(/\s*\((?:rune|implicit|desecrated)\)$/i,''));
  if(effect?.[0]==='aura')gearAura+=effect[1];
  if(effect?.[0]==='presence')r.gearPresence+=effect[1]
 }
 radius.apply(r);
 r.companionStrength=r.sturdyAlly&&Number.isInteger(p.str)&&p.str>=0?p.str:null;
 r.banner=bannerFacts(p,r,gearAura,treeAura,allies);
 r.mods.ignored=[...ignored];
 if(r.unknown.length)r.limits.push(r.unknown.length+' 个已选节点与当前职业、版本或名称不匹配，未计入。');
 if(r.overrides.length)r.limits.push('升华或节点名称覆盖已单列，不再套用原节点效果。主动战旗与本体条件伤害不计入侍从常驻攻击。');
 if(r.sturdyAlly)r.limits.push('顽强的战友传递当前面板力量。未确认侍从独立装备与力量转伤机制，不额外折算增伤。');
 if(r.giganticFollowing)r.limits.push('庞大侍从的体型及召唤生物技能保留效能降低 25% 单列，未推断实际保留与伤害。');
 if(r.extraCold||r.extraChaos)r.limits.push('伙伴额外冰霜和混沌伤害单列，未计入通用伤害提高。');
 if(ignored.size)r.limits.push('条件、特定伤害类型及其他未计入词缀见 ignored。');
 r.limits.push('使用 1.0.0 预览树，仅计可确认的天赋和涂油。珠宝范围改写、元素转换与游戏实际面板需另核对。');
 return r
}
module.exports={passiveFacts,equipped};

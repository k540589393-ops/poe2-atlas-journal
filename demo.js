// A hand-written teaching example. No WeGame profile or login is required.
function exampleBuild(){
 const item=(slot,name,props,...mods)=>({slot,name,kind:props.split(' ')[0],props,base:name,mods,runes:[],req:'示例装备'});
 const skill=(name,level,count,...supports)=>({name,level:String(level),count,supports,req:'演示配置'});
 return {
  hero:'示例驱炎使',role:'Infernalist',league:'瓦尔克拉斯征服者',level:66,life:1200,es:1600,mana:700,spirit:230,str:29,dex:50,int:103,res:[75,75,46,0],def:[6,2,0],
  gear:[
   item('Ring','冰电双抗戒指','戒指','冰霜抗性 +24%','闪电抗性 +29%'),
   item('Ring2','智慧戒指','戒指','+26 智慧','火焰抗性 +24%','闪电抗性 +17%'),
   item('Belt','生命腰带','腰带','冰霜抗性 +22%','+60 生命上限'),
   item('Amulet','召唤项链','项链','所有召唤生物技能等级 +2','+18 智慧'),
   item('Gloves','护盾手套','手套 · 能量护盾 90','火焰抗性 +30%','冰霜抗性 +9%'),
   item('Boots','疾行长靴','鞋子 · 能量护盾 70','移动速度提高 25%','火焰抗性 +21%','冰霜抗性 +20%'),
   item('Helm','召唤头盔','头盔 · 能量护盾 85','所有召唤生物技能等级 +2'),
   item('BodyArmour','精魂长袍','护甲 · 能量护盾 200','+40 精魂'),
   item('Offhand','护盾法器','法器 · 能量护盾 160','+15 智慧'),
   item('Weapon','召唤权杖','权杖 · 精魂 100','所有召唤生物技能等级 +3')],
  skills:[skill('灵体：混沌狂热者',14,4,'穿透 III','海纳百川','狂噬 II','狂野碎片 II'),skill('元素要害',14,2,'开疆'),skill('寒霜爆',14,2,'强力曝露','范围扩大 II'),skill('苦痛奉献',14,2,'持续时间延长 II'),skill('魔侍祭司',14,3,'肉盾 II','终末行军','快速施法 II')]
 }
}
if(typeof module!=='undefined')module.exports=exampleBuild;


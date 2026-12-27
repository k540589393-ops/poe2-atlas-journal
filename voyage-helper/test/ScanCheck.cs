using System;
using System.Linq;

namespace Soundings {
 internal static class ScanCheck {
  static int count;
  static void Check(bool ok,string title) {
   count++;
   if(!ok)throw new InvalidOperationException("Scan check "+count+" failed: "+title);
  }
  static void Empty(SailingScan s,string title){
   Check(s.Matches.Count==0&&s.Possible.Count==0&&s.Prefix==""&&s.Risk=="",title);
  }
  public static void Run(){
   count=0;
   Empty(SailingScan.Parse(null,0),"null");
   Empty(SailingScan.Parse("未知水域\n未知的水域\n未知的\n废墟\n神庙",0),"unknown, fragments");
   Empty(SailingScan.Parse("吞星\n者\n天陨\n荒原\n温暖\n但危险",0),"line boundaries");
   for(int i=0;i<Guide.Islands.Length;i++){
    string[] island=Guide.Islands[i];
    var sample=SailingScan.Parse(island[0]+"\n"+island[1]+"\n"+island[0],0);
    Check(sample.Matches.SequenceEqual(new[]{i})&&sample.Possible.Count==0,"guide row "+i);
   }
   var scan=SailingScan.Parse("未知水域：静 谧 神 庙、流言：未知的废墟\r\n无名之岛　笼葱海岛\n吞星者\n茏葱海岛\n無盡的懸崖",0);
   Check(scan.Matches.SequenceEqual(new[]{11,0,10,8,4}),"text order, aliases and duplicates");
   var rumours=SailingScan.Parse("岛上流言: 未知的废墟……\n岛上流言：近乎天堂。\n岛上流言：未知的废墟……\n岛上流言焦灼小鸟……\n岛上流言：颠沛领城。",0);
   Check(rumours.Matches.SequenceEqual(new[]{0,15}),"official rumour labels, punctuation");
   Check(rumours.Possible.SequenceEqual(new[]{5,14}),"field and unpunctuated fuzzy labels");
   Empty(SailingScan.Parse("对物理伤害\n怪物对火焰伤害\n对闪电伤害提高10%",1),"no immunity modifier");
   Check(SailingScan.Parse("怪物对物理伤害免疫",1).Risk.Contains("主伤"),"explicit immunity");
   var fuzzy=SailingScan.Parse("流言：未知的废虚\n吞星考\n吞星考\n静谧神庙\n死水盆池\n陨落源头",0);
   Check(fuzzy.Matches.SequenceEqual(new[]{11}),"fuzzy never counted");
   Check(fuzzy.Possible.SequenceEqual(new[]{0,2,10}),"later exact wins");
   var repeat=SailingScan.Parse("流言：未知的废虚\n未知的废虚\n未知的废虚",0);
   Check(repeat.Matches.Count==0&&repeat.Possible.SequenceEqual(new[]{0}),"reading twice is not confirmation");
   Empty(SailingScan.Parse("［公会］有人：无名之岛\n[12:01:02] #测试者：吞星者\n玩家甲: 怪物免疫闪电伤害\n@来自 未知的废墟\n交易频道 死亡灵魂\n<公会>甲 有点可疑\n[世界] 流言：死亡 灵魂\n测试账号#0000 最后一个倒下",4),"chat");
   Empty(SailingScan.Parse("用户：手动获取\n电话 123456\n今天的天气寒冷\n免疫系统\n技能介绍说明\n怪物免疫\n闪电伤害",4),"no raw text and no cross-line warning");
   var risk=SailingScan.Parse("账号：私有信息\n怪物兔疫闪电伤害\n怪物免疫闪电伤害\n玩家无法偷取生命\n怪物的攻击穿透20%火焰抗性",4);
   Check(risk.Risk=="主伤受限（闪电） · 回复或偷取受限 · 怪物抗性穿透","fixed deduplicated summary");
   Check(SailingScan.Parse("怪物免疫元素伤害",2).Risk.Contains("主伤"),"elemental main");
   Check(!SailingScan.Parse("怪物免疫元素伤害",5).Risk.Contains("主伤"),"chaos is not elemental");
   Check(!SailingScan.Parse("怪物免疫冰霜伤害\n闪电伤害",4).Risk.Contains("主伤"),"no unrelated damage type");
   Check(SailingScan.Parse("怪物免疫物理伤害",99).Risk=="伤害免疫（物理）","invalid main");
   Check(SailingScan.Parse("怪物免疫物理伤害",1).Risk.Contains("主伤"),"physical");
   for(int i=0;i<Guide.Recipes.Length;i++){
    string recipe=Guide.Recipes[i][2];
    Check(SailingScan.Parse("符文顺序："+recipe,0).Prefix==recipe,"recipe "+i);
   }
   Check(SailingScan.Parse("死亡符文 → 灵魂符文 → 力量符文\n死亡灵魂力量",1).Prefix=="死亡 灵魂 力量","first slots");
   Check(SailingScan.Parse("第1孔：死亡\n第2孔：灵魂\n第2孔：灵魂\n第三孔：力量",0).Prefix=="死亡 灵魂 力量","numbered order");
   Check(SailingScan.Parse("符文：自适应 天界 誓约 力量 丰收 天界",0).Prefix=="自适应 天界 誓约 力量 丰收 天界","repeated socket");
   foreach(string s in new[]{"灵魂 死亡","死亡","死亡\n灵魂","死亡 未知 灵魂","死亡？？灵魂","死亡 灵魂\n力量 丰收","第二孔：力量\n第一孔：死亡","第1孔：死亡\n第3孔：力量","死亡 灵魂 生命","第1孔：死亡\n第1孔：力量","怪物死亡灵魂获得生命"})
    Check(SailingScan.Parse(s,3).Prefix=="","reject ambiguous sequence");
   Console.WriteLine("SailingScan: "+count+" passed");
  }
  public static void Main(){Run();}
 }
}

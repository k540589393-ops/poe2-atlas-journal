using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Soundings {
 public sealed class Voyage {
  public int Target;
  public List<int> Seen = new List<int>();
  public List<Entry> Log = new List<Entry>();
  public bool Pinned;
  public int Threshold=4;
  public int Damage;
  public int Region=1;
  public bool Offline;
  public int Hotkey;
  public string LogPath;
  public LootStore Market=new LootStore();
  public SeaPrefs Seas=new SeaPrefs();
  public int Charges=8;
  public int Reach=180;
  public int BlastRadius=65;
  public bool Overlay;
  public int AddMatches(string raw) {
   var s=Guide.Clean(raw); int n=0;
   if(s.Length==0)return n;
   for(int i=0;i<Guide.Islands.Length;i++){
    var a=Guide.Islands[i];
    if((s.Contains(a[0])||s.Contains(a[1]))&&!Seen.Contains(i)){Seen.Add(i);n++;}
   }
   return n;
  }
  public int Count(int group){return Seen.Count(i=>Guide.Group(i)==group);}
  public string Advice(){
   if(Target>=4){
    var boss=Target-4+10;
    return Seen.Contains(boss)?"已见 "+Guide.Islands[boss][1]+"　·　可省对应传说":"还没见到 "+Guide.Islands[boss][0]+"　·　继续看同一艘船";
   }
   if(Target==3)return Count(1)>0?"已发现首领　·　优先核对目标首领":"继续查找首领流言";
   if(Target==0)return "补日志先找普通岛的符文怪";
   return Count(0)>=Threshold?"达到自定目标　·　可考虑用日志":"再找 "+(Threshold-Count(0))+" 种宏大岛　·　先别急着开";
  }
 }
 public sealed class Entry {
  public DateTime When;
  public string Memo,Label;
  public int Minutes;
  public decimal[] Spent,Got;
  public decimal Net(int i){return Got[i]-Spent[i];}
 }
 public static class Guide {
  // Names from the Chinese Island Rumours index. Hints are conditional
  // play choices, not a forecast of drops or of the player's map.
  public static readonly string[][] Islands=Split(
@"未知的废墟|掘尸遗迹|三处 X 标记优先，清怪后看塔。点塔前检查已激活的传说。
有点可疑|贫瘠环礁|沿箱子密集的一侧走，试着让一个爆点覆盖两箱。
没东西喝|死水盆地|找通货箱和溶剂配方，先比较绕路成本。
荒凉而可怕|褪色浅滩|先选多孔终点，再从起点接继承与增益。
无尽的悬崖|乱石半岛|有稀有度图腾时往前排，让更多后段目标受益。
亚硫酸|焦灼小岛|先处理稀有度石笋，再开后方箱子。
至少很干燥|脱落沟壑|怪物效能目标放前段，量力控制难度。
温暖但危险|牧野荒原|能稳定清怪再考虑把鬼灵接在高孔残片前。
肆意奔走的野性|笼葱海岛|留意怪物合并。清怪吃力时跳过额外难度。
寒冷如冰|凛风悬崖|核对遗物的伤害免疫，冰伤主力尤其要留意。
陨落的源头|无名之岛|欧罗什 · 若取得破损三耀之火，可去维金锻砧修复。
吞星者|静谧神庙|乌崔德 · 留意枯竭魔力符文，后续可找丹宁。
最后一个倒下|恸哭悬崖|沃拉娜 · 首次完成后回君锋镇废墟检查任务。
循环的尽头|蔓生丛林|梅德维德 · 该区域无经验得失。
所有闪闪发光之物|颠沛领域|金币目标。掉落转为金币，别按装备收益算。
近乎天堂|纯净乐园|经验目标。怪物不掉物品。
一个好人|顿悟时刻|寻找无名先知，查看可选物品。
坠落的星辰|天陨荒原|特殊石阵路线，预留炸药接中央残片。
倒映的水面|千裂泽|留意复制的稀有怪，寻找碎裂的魔镜。
疯狂的酋长|青玉群岛|马诺基 · 进场前确认防御，避免死亡丢进度。");
  public static string[] Targets={"普通岛补日志","宏大岛开箱","多孔残片","任意首领","欧罗什","乌崔德","沃拉娜","梅德维德"};
  public static string[] Types={"宏大","首领","特殊"};
  public static string[] DamageTypes={"未确认","物理","火焰","冰霜","闪电","混沌"};
  public static int Group(int i){return i<10?0:i<14?1:2;}
  public static string[] Prep={
   "沙漠  /  普通岛|优先看引路石的怪物稀有度与掉图机会。可带先祖秘藏石板。|先选未继承的有效符文，再沿红色大旗串起符文怪。|目标是续日志。宏大岛的大旗不要按普通岛估产。",
   "水域  /  宏大岛|目标是通货箱。先看水域宝箱专精，省成本可不插石板。|选短线，先让增益覆盖后段，再串通货箱、保险箱。|检查孤注一掷是否适合归零，生存吃紧优先冲击。为一个箱子绕远通常不划算。",
   "沙漠  /  宏大岛|先走一圈选终点，优先比较七孔以上的残片与前两孔符文。|看皇冠继承，再接图腾或石笋。留足炸药给末段目标。|遇到相同的继承效果，优先已有路线。配方本身的重复孔仍要保留。",
   "森林  /  首领岛|先看本船流言，缺指定目标再考虑激活对应传说，随后用日志。|核对岛名与首领。若已发现目标，可省下额外传说。|想刷血脉宝石时检查森林专精。具体奖励以游戏为准。"
  };
  // Literal ordered sockets verified against Runeshape Combinations.
  public static readonly string[][] Recipes=Split(
@"神圣石 ×10|70+|死亡 灵魂 力量 生命 幻象 天界 剧毒 棱镜 潮汐
神圣石 ×3|70+|死亡 灵魂 力量 生命 幻象 天界
神圣石 ×2|70+|死亡 灵魂 力量 生命 幻象
神圣石 ×1|65–74|死亡 灵魂 力量 生命
卡兰德的魔镜|70+|力量 丰收 时间 誓约 死亡 灵魂 团结 大地 磐石
完美崇高石 ×3|70+|自适应 生命 灵魂 磐石 团结 誓约 力量 死亡 剧毒
完美混沌石 ×3|70+|自适应 天空 誓约 怒火 大地 力量 风暴 生命 火山
完美崇高石|70+|自适应 生命 大地 力量 丰收 誓约
完美混沌石|70+|自适应 天界 誓约 力量 丰收 天界
完美溶剂|70+|智慧 丰收 誓约 生命 力量 时间 天界 雷霆
冰寒溶剂|70+|冰霜 旋风 棱镜 死亡 潮汐 暗月
炽焰溶剂|70+|烈焰 大地 棱镜 灵魂 怒火 重生
雷霆溶剂|70+|雷霆 天界 棱镜 触电 誓约 风暴
虚空溶剂|70+|剧毒 时间 自适应 灵魂 力量 死亡
符文之父的合金|70+|结界 重生 时间 冰霜 力量 棱镜 暗月 智慧");
  static string[][] Split(string raw){return raw.Trim().Replace("\r","").Split('\n').Select(s=>s.Split('|')).ToArray();}
  // Only localised recipe names, level requirements and ordered slots.
  // Derived from poe2db.tw/cn/Runeshape_Combinations, 2026-12-27 snapshot.
  public static readonly string[][] AllRecipes=LoadBook();
  static string[][] LoadBook(){
   using(var stream=typeof(Guide).Assembly.GetManifestResourceStream("Runes.txt")){
    if(stream==null)return Recipes;
    using(var reader=new System.IO.StreamReader(stream,Encoding.UTF8))return Split(reader.ReadToEnd());
   }
  }
  public static readonly string[] Symbols=AllRecipes.SelectMany(a=>a[2].Split(' ')).Distinct().OrderBy(s=>s).ToArray();
  public static bool Fits(string text,int level){
   if(level<=0)return true;
   var parts=text.TrimEnd('+').Split('–','-');
   return level>=Int32.Parse(parts[0])&&(parts.Length<2||level<=Int32.Parse(parts[1]));
  }
  public static string Clean(string text){
   return Regex.Replace((text??"").Normalize(NormalizationForm.FormKC),@"[^\u3400-\u9fff0-9A-Za-z]","").Replace("茏葱海岛","笼葱海岛");
  }
  public static int Prefix(string[] row,string seq){
   string test=Clean(seq).Replace("符文","");
   string[] names=row[2].Split(' ');
   if(test=="")return 0;
   string prefix="";
   for(int i=0;i<names.Length;i++){prefix+=names[i];if(test==prefix)return i+1;}
   return -1;
  }
  public static string CheckMods(string text,int main) {
   string s=Clean(text).Replace("火焰","火").Replace("闪电","电").Replace("冰霜","冰");
   string[] keywords={"","物理","火","冰","电","混沌"};
   bool immunity=Regex.IsMatch(s,"免疫|不受.{0,8}伤害|无法受到|无法被.{0,6}伤害|伤害无效");
   if(immunity){
    if(main>0&&main<keywords.Length&&(s.Contains(keywords[main])||(main>=2&&main<=4&&s.Contains("元素"))))
      return "先停一下　·　同时出现免疫类描述和主伤类型，请核对原词缀再连线。";
    return "发现免疫或伤害限制描述。先看影响的是角色、侍从还是怪物。";
   }
   if(Regex.IsMatch(s,"无法偷取|无法回复|无法恢复|无法再生|禁止回复|穿透|额外暴击|格挡几率|无法造成暴击|无法被暴击"))
    return "有续航、防御或暴击相关词缀，请按实际技能检查。";
   return "没有命中内置风险词。仍需逐条确认遗物和地图词缀。";
  }
  public static bool Money(string s,out decimal n){
   n=0; if(String.IsNullOrWhiteSpace(s))return true;
   return Regex.IsMatch(s.Trim(),@"^\d{1,8}(?:\.\d{1,3})?$")&&Decimal.TryParse(s,NumberStyles.Number,CultureInfo.InvariantCulture,out n);
  }
 }
}

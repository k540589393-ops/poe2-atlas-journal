using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Soundings {
 internal sealed class SailingScan {
  // Only indices and fixed vocabulary leave the parser. The caller owns
  // per-voyage history; a second reading cannot confirm a fuzzy match.
  public readonly List<int> Matches=new List<int>();
  public readonly List<int> Possible=new List<int>();
  public string Risk="";
  public string Prefix="";
  public readonly List<string> Rewards=new List<string>();
  public readonly List<string> FoundRunes=new List<string>();
  static readonly HashSet<string> RewardsByName=new HashSet<string>(
   Guide.AllRecipes.Select(r=>Regex.Replace(r[0],@"\s*×\d+$","")).Select(s=>s.Normalize(NormalizationForm.FormKC).Replace(" ","")));
  void Choices(string text){
   var s=Regex.Replace(text,@"^(?:奖励|可获得|产物|继承|符形组合|已选择):?","").Trim('·','-','。','•');
   if(s.EndsWith("符文")){
    var name=s.Substring(0,s.Length-2);
    if(Guide.Symbols.Contains(name)&&!FoundRunes.Contains(name))FoundRunes.Add(name);
   }
   if(Rewards.Count>=12)return;
   var line=Regex.Match(s,@"^(?:(\d{1,4})[×xX])?(.+?)(?:[×xX](\d{1,4}))?$");
   if(!line.Success||line.Groups[1].Success&&line.Groups[3].Success)return;
   var key=line.Groups[2].Value;
   if(!RewardsByName.Contains(key))return;
   int n=1;string c=line.Groups[1].Value+line.Groups[3].Value;
   if(c.Length>0)n=int.Parse(c);
   if(n<1)return;
   var label=key+(n>1?" ×"+n:"");
   if(!Rewards.Contains(label))Rewards.Add(label);
  }

  static readonly string[] Runes=Guide.AllRecipes.SelectMany(r=>r[2].Split(' '))
    .Distinct().OrderByDescending(n=>n.Length).ToArray();
  static readonly Regex Stamp=new Regex(@"^\s*[\[【(]?\d{1,2}:\d{2}(?::\d{2})?[\]】)]?\s*");
  static readonly Regex Chat=new Regex(@"^(?:[#@$%&!+<>]|[\[【(]?(?:世界|区域|公会|交易|组队|队伍|队聊|全区|综合|本地|私聊|密语|悄悄话|好友|私信|来自|发给|发送给|Global|Trade|Guild|Party|Whisper))|[#@]\s*\d{3,}|https?://",RegexOptions.IgnoreCase);
  const string IslandLabel=@"(?:岛上流言|岛屿流言|海区流言|已发现(?:的)?流言|流言|岛名|岛屿|海岛|未知(?:的)?水域)";
  static readonly Regex Field=new Regex(@"^(?:"+IslandLabel+@"|危险词缀|词缀|遗物|符文(?:顺序|序列|配方|前缀)?|插槽|残片|第?[1-9一二三四五六七八九](?:孔|个符文)?|(?:孔位|插槽|符文)[1-9])$");
  static readonly Regex Breaks=new Regex(@"[\r\n\u0085\u2028\u2029]+");
  static readonly Regex Parts=new Regex(@"[,，、;；/|。:【】「」《》\[\]·•]+");
  static readonly Regex Numbered=new Regex(@"^(?:第|孔位|插槽|符文)?([1-9一二三四五六七八九])(?:孔|个符文)?[.:、)]*(.+)$");
  static readonly Regex RuneLabel=new Regex(@"^(?:符文(?:顺序|序列|配方|前缀)?|插槽|残片):?");
  const string Element=@"(物理|火焰|火焰?系|冰霜|冰冷|闪电|混沌|元素|所有|全类型|火|冰|电)";
  static readonly Regex Immunity=new Regex(@"^(?:(?:所有|魔法|稀有|普通|附近的|区域内的)?(?:怪物|敌人|怪兽|首领|符文怪物|敌方单位))?(?:(?:免疫|不受|无法受到|无法被|不会受到)" + Element + @"(?:类型的|的)?伤害(?:影响)?|免疫" + Element + @"|(?:对)?"+Element+@"伤害(?:无效|免疫))$");
  static readonly Regex Sustain=new Regex(@"^(?:玩家|角色|你|怪物|敌人|召唤生物)?(?:无法|不能|禁止)(?:从怪物身上|从敌人身上|从怪物|从敌人)?(?:偷取|回复|恢复|再生|吸取|充能)(?:生命|魔力|能量护盾)(?:(?:和|或|与|以及)?(?:生命|魔力|能量护盾))*$");
  static readonly Regex Critical=new Regex(@"^(?:玩家|角色|你|怪物|敌人|召唤生物)(?:(?:无法|不能)(?:造成|被|受到)暴击|(?:拥有|有|获得)?\d+%?(?:的)?(?:额外暴击|格挡(?:攻击|法术)?(?:几率|的几率)?|暴击率))$");
  static readonly Regex Pierce=new Regex(@"^(?:怪物|敌人|首领)(?:的(?:攻击|击中|伤害))?穿透\d+%?(?:的)?(?:火焰|冰霜|闪电|混沌|元素|所有元素)抗性$");

  static string Normalize(string line) {
   try { line=line.Normalize(NormalizationForm.FormKC); }
   catch(ArgumentException){return "";}
   const string trad="廢遺跡貧瘠環沒東滄淺灘無盡懸亂島亞燥溝溫險籠蘢蔥凜風隕頭靜謐廟後個慟環叢閃顛領純淨樂園頓時墜澤瘋酋長遊戲區頻會組隊話來發給語傷電敵擊護靈誓約適應豐鏡觸順綴";
   const string simple="废遗迹贫瘠环没东沧浅滩无尽悬乱岛亚燥沟温险笼茏葱凛风陨头静谧庙后个恸环丛闪颠领纯净乐园顿时坠泽疯酋长游戏区频会组队话来发给语伤电敌击护灵誓约适应丰镜触顺缀";
   var chars=Regex.Replace(line,@"[\s\p{Cf}]","").ToCharArray();
   for(int i=0;i<chars.Length;i++){
    int pos=trad.IndexOf(chars[i]);if(pos>=0)chars[i]=simple[pos];
   }
   return Stamp.Replace(new string(chars),"");
  }
  static bool IsChat(string line) {
   if(Chat.IsMatch(line))return true;
   int colon=line.IndexOf(':');
   // Arbitrary names before a colon can be player names. Only accept
   // explicit game labels. Check for embedded chat after a game label.
   if(colon>=0&&(!Field.IsMatch(Guide.Clean(line.Substring(0,colon)))||Chat.IsMatch(line.Substring(colon+1))))return true;
   return false;
  }
  static bool OneOff(string a,string b){
   if(a.Length<3||Math.Abs(a.Length-b.Length)>1)return false;
   if(a.Length>b.Length){string s=a;a=b;b=s;}
   int i=0;
   while(i<a.Length&&a[i]==b[i])i++;
   if(i==a.Length)return a.Length!=b.Length;
   return String.Equals(a.Substring(i+(a.Length==b.Length?1:0)),b.Substring(i+1),StringComparison.Ordinal);
  }
  void Island(string part){
   string s=Regex.Replace(Guide.Clean(part),@"^(?:"+IslandLabel+@"|\d+)","");
   if(s.Length<3)return;
   var hits=new List<KeyValuePair<int,int>>();
   for(int i=0;i<Guide.Islands.Length;i++){
    for(int j=0;j<2;j++){
     int at=s.IndexOf(Guide.Islands[i][j],StringComparison.Ordinal);
     if(at>=0)hits.Add(new KeyValuePair<int,int>(at,i));
    }
   }
   foreach(var hit in hits.OrderBy(x=>x.Key))if(!Matches.Contains(hit.Value))Matches.Add(hit.Value);
   if(hits.Count!=0)return;
   if(s.Length>10)return;
   for(int i=0;i<Guide.Islands.Length;i++)
    if(!Possible.Contains(i)&&(OneOff(s,Guide.Islands[i][0])||OneOff(s,Guide.Islands[i][1])))Possible.Add(i);
  }
  static void RiskLine(string line,int damage,List<string> warnings){
   string s=Regex.Replace(line,@"^(?:[·•*-]|(?:遗物|词缀|危险词缀):)","").TrimEnd('。','.');
   s=s.Replace("兔疫","免疫").Replace("免役","免疫").Replace("伤書","伤害");
   string label=null;
   var found=Immunity.Match(s);
   if(found.Success){
    string kind=found.Groups.Cast<Group>().Skip(1).First(g=>g.Success).Value;
    if(kind.StartsWith("火"))kind="火焰";
    if(kind.StartsWith("冰"))kind="冰霜";
    if(kind=="电")kind="闪电";
    bool main=damage>0&&damage<Guide.DamageTypes.Length&&(Guide.DamageTypes[damage]==kind||
     kind=="元素"&&damage>=2&&damage<=4||kind=="所有"||kind=="全类型");
    label=(main?"主伤受限":"伤害免疫")+"（"+kind+"）";
    if(main&&!warnings.Contains(label)){warnings.Insert(0,label);return;}
   }else if(Sustain.IsMatch(s))label="回复或偷取受限";
   else if(Critical.IsMatch(s))label="暴击或格挡词缀";
   else if(Pierce.IsMatch(s))label="怪物抗性穿透";
   if(label!=null&&!warnings.Contains(label))warnings.Add(label);
  }
  static string Sequence(string s,bool explicitLabel){
   // Consume the whole line. An unknown middle slot must never be skipped.
   if(s.Length>100)return "";
   string rest=Regex.Replace(s,@"[→➡＞>·,、|/\-]","").Replace("符文","");
   var names=new List<string>();
   while(rest.Length>0&&names.Count<9){
    string n=Runes.FirstOrDefault(x=>rest.StartsWith(x,StringComparison.Ordinal));
    if(n==null)return "";
    names.Add(n);rest=rest.Substring(n.Length);
   }
   if(rest.Length>0||names.Count==0||names.Count==1&&!explicitLabel)return "";
   return String.Join(" ",names);
  }
  public static SailingScan Parse(string raw,int damage){
   var result=new SailingScan();
   if(String.IsNullOrWhiteSpace(raw))return result;
   var warnings=new List<string>();
   var prefixes=new HashSet<string>(StringComparer.Ordinal);
   var ordered=new List<string>();
   bool uncertain=false;
   foreach(string source in Breaks.Split(raw)){
    if(source.Length>2048)continue;
    string s=Normalize(source);
    if(s.Length==0||IsChat(s))continue;
    result.Choices(s);
    foreach(string part in Parts.Split(s))result.Island(part);
    RiskLine(s,damage,warnings);
    var numbered=Numbered.Match(s);
    if(numbered.Success){
     string digit=numbered.Groups[1].Value;
     int n="123456789一二三四五六七八九".IndexOf(digit,StringComparison.Ordinal)%9+1;
     string name=Sequence(numbered.Groups[2].Value,true);
     if(name!=""&&!name.Contains(" ")){
      if(n==ordered.Count+1)ordered.Add(name);
      else if(n>ordered.Count||ordered[n-1]!=name)uncertain=true;
     }else if(s.Contains("孔")||s.Contains("符文"))uncertain=true;
     continue;
    }
    string trimmed=RuneLabel.Replace(s,"");
    string seq=Sequence(trimmed,s.Contains("符文")||trimmed!=s);
    if(seq!="")prefixes.Add(seq);
   }
   if(ordered.Count>0)prefixes.Add(String.Join(" ",ordered));
   if(!uncertain&&prefixes.Count==1&&Guide.AllRecipes.Any(r=>Guide.Prefix(r,prefixes.First())>0))
    result.Prefix=prefixes.First();
   result.Possible.RemoveAll(result.Matches.Contains);
   result.Risk=String.Join(" · ",warnings);
   return result;
  }
 }
}

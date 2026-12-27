using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;

namespace Soundings {
 internal sealed partial class Desk {
  string warningInput="",recipeQuery="",prefix="";
  readonly HashSet<string> picked = new HashSet<string>();
  readonly HashSet<string> checkedSteps = new HashSet<string>();
  int lastPlan=-1;
  void Blast(){
   var live=new StackPanel();
   var text=Box(warningInput,"粘贴遗物或地图词缀，或点击右侧按钮识别截图");
   var danger=T("",13);var details=new StackPanel();
   var read=Small("读截图",null,73,Navy,White);
   Action draw=null,check=null;
   var damage=Pick(Guide.DamageTypes,v.Damage,k=>{v.Damage=k;ForgetScan();Save();check();});
   damage.Width=102;damage.ToolTip="选择你的主要输出伤害类型";
   var target=Pick(Guide.Targets,v.Target,i=>{v.Target=i;Save();draw();});
   var mode=T("本趟刷法",14,Grey,true);mode.Width=65;
   Put(Row(mode,target,Small("重置步骤",()=>{checkedSteps.Clear();warningInput=text.Text="";picked.Clear();InheritanceChanged();draw();},88)));
   Put(Btn("在地图上标记目标，计算每颗炸药放在哪里  ›",()=>SetTab(4),Teal,White));
   Put(live);
   var clear=Small("清空",()=>{text.Text="";ForgetScan();},52,White,Grey);
   text.AcceptsReturn=true;text.Height=57;text.TextWrapping=TextWrapping.Wrap;text.VerticalScrollBarVisibility=ScrollBarVisibility.Auto;
   var risk=Stack(Row(T("免疫与危险词检查",15,Ink,true),T("主伤",13,Grey),damage),Gap(Row(text,read,clear)),Gap(danger,7));
   Put(Paper(risk));
   Put(details);
   check=()=>{
    warningInput=text.Text;
    if(String.IsNullOrWhiteSpace(text.Text)){danger.Text="先选主伤，再粘贴词缀或读截图。只检查文字，不判断能否击杀。";danger.Foreground=B(Grey);}
    else{danger.Text=Guide.CheckMods(text.Text,v.Damage);danger.Foreground=B(danger.Text.StartsWith("没有")?Grey:Orange);}
   };
   read.Click+=(s,e)=>ReadImage(read,snap=>{text.Text=snap;Say("请核对截图文字。没有识别到风险不代表安全。");});
   text.TextChanged+=(s,e)=>check();
   draw=()=>{
    Clear(live);Clear(details);
    int t=Math.Min(v.Target,3);
    if(lastPlan!=v.Target){checkedSteps.Clear();lastPlan=v.Target;}
    var prep=Guide.Prep[t].Split('|');
    var top=Stack(T(prep[0],18,"#F4D599",true),Gap(T(prep[1],14,"#E5EFEA"),6),Gap(T(prep[3],13,"#ABD5CF"),7));
    live.Children.Add(Paper(top,Navy,15));
    string[] steps;
    if(t==3){
     string boss=v.Target==3?"按已发现的首领选择目的地":Guide.Islands[v.Target+6][1]+"  /  "+Guide.Targets[v.Target];
     steps=new[]{v.Advice(),boss,prep[2],"进图前再次核对区域词缀与复活条件。"};
    }else{
     string[] main={ "看金色残片，先锁定未取得的继承效果。","先找通货箱密集区，选一条短路线。","看高孔残片的配方，倒推终点与可用炸药。"};
     steps=new[]{main[t],"核对遗物的免疫、穿透与回复限制。",prep[2],t==2?"多孔目标放到最后，检查前段是否有重复绕路。":"核对炸药数量，删掉收益低的岔路再引爆。"};
    }
    var list=Stack(T("布线检查    "+checkedSteps.Count+" / "+steps.Length,15,Teal,true));
    int n=0;
    foreach(string item in steps){
     var key=(++n).ToString();bool done=checkedSteps.Contains(key);
     var b=Btn("",()=>{if(!checkedSteps.Remove(key))checkedSteps.Add(key);draw();},done?Light:"#F4F3EE");
     var no=T(done?"✓":"0"+key,13,Teal,true);no.Width=23;
     b.Content=Row(no,T(item,13,done?Grey:Ink));b.HorizontalContentAlignment=HorizontalAlignment.Stretch;
     list.Children.Add(Gap(b,6));
    }
    live.Children.Add(Gap(Paper(list),10));
    if(t!=3)details.Children.Add(Paper(Stack(T("引爆前再看一眼",14,Teal,true),Gap(T("维金残片影响同一爆点及后续的怪物和宝箱。要保证两个目标的先后关系，就分开爆点。助手不读取实际地图位置。",13,Grey),6))));
    if(v.Seen.Count>0){
     details.Children.Add(Gap(T("本船提示",14,Teal,true),10));
     foreach(int i in v.Seen.OrderByDescending(i=>Guide.Group(i)==(t==3?1:0))){
      string[] a=Guide.Islands[i];details.Children.Add(Gap(T(a[1]+"　"+a[2],13),7));
     }
    }
   };
   draw();check();
  }
  bool fullRecipeBook;
  void Recipes(){
   var q=Box(recipeQuery,"奖励名、符文名或孔数，如 神圣 或 6");
   var sequence=Box(prefix,"按照游戏里的孔序输入，如 死亡 灵魂");
   q.MaxLength=100;sequence.MaxLength=150;
   var list=new StackPanel();var marks=new WrapPanel();
   var number=T("",13,Teal,true);
   const int batch=12;
   int start=0,level=0;
   Action results=null,drawMarks=null;
   Action first=()=>{start=0;results();};
   var source=Pick(new[]{"常用 "+Guide.Recipes.Length+" 组","完整 "+Guide.AllRecipes.Length+" 组"},fullRecipeBook?1:0,k=>{
    fullRecipeBook=k==1;first();
   });
   var area=Pick(Enumerable.Range(0,101).Select(n=>n==0?"区域等级不限":"区域 "+n+" 级").ToArray(),0,k=>{
    level=k;first();
   });
   area.ToolTip="按区域等级筛选，区间包含两端。切页后恢复不限。";
   var use=Small("用当前区",()=>{
    if(v.Offline||zone==null||!zone.Connected||zone.Entered==DateTime.MinValue||String.IsNullOrWhiteSpace(zone.Area)||
       zone.Level<1||zone.Level>100||(zone.Status??"").StartsWith("正在载入")){
     Say("日志还没有确认区域等级，可手动选择。");return;
    }
    area.SelectedIndex=zone.Level;
    Say("已采用最近确认的 "+zone.Area+" "+level+" 级。换区后请重新取值。");
   },81);
   Put(Row(source,area,use));
   var heading=T("奖励或孔数",13,Grey);heading.Width=82;
   var second=T("已知前几孔",13,Grey);second.Width=82;
   Put(Row(heading,q,Small("清除筛选",()=>{sequence.Text=q.Text="";area.SelectedIndex=0;first();},88)),7);
   Put(Row(second,sequence),7);
   Put(T("奖励栏可搜符文或填孔数。第二栏从第 1 孔起按顺序输入，空格或箭头均可。",12,Grey),5);
   var inherited=new Expander{Foreground=B(Teal),FontSize=13,VerticalAlignment=VerticalAlignment.Center};
   inherited.Content=Stack(Gap(marks,4),Gap(T("按实际继承效果点选。标记不替代配方用料，重复的孔也要保留。",12,Grey),6));
   Action changed=()=>{InheritanceChanged();drawMarks();results();};
   var resetMarks=Small("重置",()=>{if(picked.Count>0){picked.Clear();changed();}},53,White,Grey);
   resetMarks.VerticalAlignment=VerticalAlignment.Top;
   Put(Paper(Row(inherited,resetMarks),White,8),8);
   var prior=Small("上一页",()=>{start-=batch;results();viewport.ScrollToTop();},62);
   var more=Small("下一页",()=>{start+=batch;results();viewport.ScrollToTop();},62);
   Put(Row(number,prior,more),7);Put(list,1);
   drawMarks=()=>{
    Clear(marks);
    var selected=Guide.Symbols.Where(k=>picked.Contains(k)).ToArray();
    var caption=T("继承效果 "+selected.Length+" / "+Guide.Symbols.Length+"   "+
     (selected.Length==0?"点开标记符文":String.Join("、",selected.Take(5))+(selected.Length>5?"…":"")),13,Teal,true);
    if(selected.Length>0)caption.ToolTip=String.Join("、",selected);
    resetMarks.IsEnabled=picked.Count>0;
    inherited.Header=caption;
    foreach(var name in Guide.Symbols){
     string k=name;bool on=picked.Contains(k);
     var b=Btn((on?"✓ ":"")+k,()=>{if(!picked.Remove(k))picked.Add(k);changed();},on?Teal:"#F0F1EB",on?White:Navy);
     b.Padding=new Thickness(6,4,6,4);b.FontSize=12;marks.Children.Add(Gap(b,3,0,4));
    }
   };
   results=()=>{
    recipeQuery=q.Text;prefix=sequence.Text;Clear(list);
    string key=Guide.Clean(recipeQuery),symbol=key.Replace("符文",""),holes=key.TrimEnd('孔');
    bool numeric=holes.Length>0&&holes.All(Char.IsDigit);
    var book=fullRecipeBook?Guide.AllRecipes:Guide.Recipes;
    var rows=book.Where(a=>Guide.Fits(a[1],level)&&
     (key==""||(numeric?a[2].Split(' ').Length.ToString()==holes:
       Guide.Clean(a[0]).IndexOf(key,StringComparison.OrdinalIgnoreCase)>=0||
       symbol.Length>0&&Guide.Clean(a[2]).IndexOf(symbol,StringComparison.OrdinalIgnoreCase)>=0))&&
     Guide.Prefix(a,prefix)>=0).ToArray();
    if(start<0||start>=rows.Length)start=0;
    prior.IsEnabled=start>0;more.IsEnabled=start+batch<rows.Length;
    number.Text=rows.Length+" / "+book.Length+" 组"+(fullRecipeBook?"完整":"常用")+"配方"+
     (rows.Length>batch?"　·　第 "+(start/batch+1)+" / "+((rows.Length+batch-1)/batch)+" 页":"");
    if(rows.Length==0){
     list.Children.Add(Gap(T("没有匹配。请检查孔序和区域等级。",14,Orange)));
     if(!fullRecipeBook)list.Children.Add(Gap(Btn("保留条件查完整配方",()=>source.SelectedIndex=1)));
    }
    foreach(var a in rows.Skip(start).Take(batch)){
     string[] slots=a[2].Split(' ');
     int matched=Guide.Prefix(a,prefix);
     string info=slots.Length+" 孔     /    区域 "+a[1];
     var tag=T(info,12,Grey);tag.Width=135;tag.TextAlignment=TextAlignment.Right;
     var runes=new WrapPanel();
     for(int i=0;i<slots.Length;i++){
      string rune=slots[i];bool known=i<matched,had=picked.Contains(rune);
      var label=T((i+1)+"  "+rune+(had?" ✓":""),13,known?White:had?Teal:Ink,known);
      label.ToolTip=had?"已标记继承，该孔仍须满足":"第 "+(i+1)+" 孔";
      var badge=Paper(label,known?Teal:had?Light:"#F1F1EA",5);badge.CornerRadius=new CornerRadius(4);
      runes.Children.Add(Gap(badge,5,0,5));
     }
     var panel=Stack(Row(T(a[0],15,Navy,true),tag),Gap(runes,2));
     if(matched>0)panel.Children.Add(Gap(T(matched==slots.Length?"已匹配完整孔序，仍须核对区域等级":"下一孔  ·  "+slots[matched],13,Teal,true),6));
     if(picked.Count>0){
      int next=Array.FindIndex(slots,n=>!picked.Contains(n));
      panel.Children.Add(Gap(T(next<0?"所列效果均已标记继承":"首个未标记效果  ·  第 "+(next+1)+" 孔  "+slots[next],12,Gold),5));
     }
     string price=LootHint(v.Market,a[0]);
     var offer=Small("加入估价",()=>OfferLoot(a[0],1),82);
     offer.ToolTip="加入候选，按奖励名中的数量计入。尚未记账。";
     panel.Children.Add(Gap(Row(T(price==""?"需手动核对奖励":price,12,Grey),offer),7));
     list.Children.Add(Gap(Paper(panel,White,10),7));
    }
    if(more.IsEnabled)list.Children.Add(Gap(Btn("下一页  ›",()=>{start+=batch;results();viewport.ScrollToTop();})));
   };
   q.TextChanged+=(s,e)=>first();sequence.TextChanged+=(s,e)=>first();drawMarks();results();
  }
 }
}

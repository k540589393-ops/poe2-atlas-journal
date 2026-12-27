using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;

namespace Soundings {
 internal sealed partial class Desk {
  string seaQuery="";
  int last=-1;
  void Sea(){
   SeaRank.Normalize(v);
   bool replace=false;
   var query=Box(seaQuery,"流言、岛名、首领，或粘贴多条流言");
   var found=new StackPanel();
   var summary=new StackPanel();
   var details=new StackPanel();
   var reset=Small("新海区",null,70,"#E8E7DE",Grey);
   var undo=Small("撤回",null,53,"#E8E7DE",Grey);
   var record=Small("记下",null,58,Teal,White);
   var read=Small("读截图",null,76,Navy,White);
   var host=new Grid();host.Children.Add(query);
   var hint=Gap(T("搜索流言、岛名或首领",13,"#718C89"),0,12);
   hint.IsHitTestVisible=false;host.Children.Add(hint);
   var title=T("本船目标",14,Grey,true);title.Width=64;
   Action update=null,filter=null;
   var choice=Pick(Guide.Targets,v.Target,k=>{v.Target=k;last=-1;replace=false;Save();update();filter();});
   var threshold=Pick(Enumerable.Range(1,10).Select(i=>i+" 种").ToArray(),v.Threshold-1,k=>{v.Threshold=k+1;Save();update();});
   threshold.Width=75;threshold.ToolTip="自定宏大岛种类目标，4 种仅作参考";
   Put(Row(title,choice,threshold,reset,undo));
   Put(summary,7);
   var prefs=new Expander{Header="偏好分设置　·　达标优先，分数只用于比较已见线索",Foreground=B(Grey),FontSize=12};
   int edited=0;
   bool changing=false;
   var weight=Pick(new[]{"0 分 · 忽略","1 分 · 普通","2 分 · 偏爱","3 分 · 重点"},v.Seas.Weight[edited],k=>{
    if(changing)return;
    v.Seas.Weight[edited]=k;Save();update();filter();
   });
   weight.Width=119;
   var names=Pick(Guide.Islands.Select(a=>a[1]+" · "+a[0]).ToArray(),edited,k=>{
    edited=k;changing=true;weight.SelectedIndex=v.Seas.Weight[k];changing=false;
   });
   var defaults=Small("恢复默认",()=>{
    for(int i=0;i<v.Seas.Weight.Length;i++)v.Seas.Weight[i]=1;
    changing=true;weight.SelectedIndex=1;changing=false;Save();update();filter();
   },73);
   prefs.Content=Paper(Stack(Row(names,weight,defaults),Gap(T("每种流言只计一次。开箱优先贫瘠环礁、死水盆地，多孔优先褪色浅滩、牧野荒原、天陨荒原，补日志优先查看掘尸遗迹。以上重点及目标首领按偏好分 ×3，开箱或多孔的其他宏大岛 ×2，其余 ×1。零分仍计种类，指定首领始终优先。",12,Grey),6)),White,9);
   Put(prefs,5);
   Put(Row(host,record,read),8);
   Put(T("同船可多次读图，流言去重。换船先切到对应船位或点「新海区」。",12,Grey),5);
   Put(details,8);Put(found,7);
   Action changedBoat=()=>{
    ForgetScan();ClearChart();
    checkedSteps.Clear();picked.Clear();warningInput=prefix=recipeQuery="";
    replace=false;last=-1;query.Text="";
    Save();update();filter();
    Say("已切至 "+SeaRank.Label(v.Seas.Active)+"，只记录这艘船的新线索。可撤回。");
   };
   update=()=>{
    Clear(summary);Clear(details);
    threshold.IsEnabled=v.Target==1||v.Target==2;
    int current=v.Seas.Active,best=SeaRank.Best(v);
    undo.IsEnabled=v.Seas.Previous>=0;reset.IsEnabled=v.Seen.Count!=0;
    var boats=new UniformGrid{Columns=SeaRank.Capacity};
    for(int i=0;i<SeaRank.Capacity;i++){
     int id=i;
     bool active=id==current;
     var ids=SeaRank.Seen(v,id);
     var b=Btn("",()=>{if(SeaRank.Switch(v,id))changedBoat();},active?Teal:White);
     b.Padding=new Thickness(3,5,3,5);
     b.Margin=new Thickness(id==0?0:2,0,id==SeaRank.Capacity-1?0:2,0);
     b.BorderBrush=B(active?Teal:SeaRank.Match(v,id)?"#7CB696":"#D8E1DA");
     var titleLine=T((active?"● ":"")+SeaRank.Label(id)+"  "+(ids.Length==0?"空":SeaRank.Score(v,id)+" 分"),13,active?White:Navy,true);
     titleLine.TextAlignment=TextAlignment.Center;
     var tally=T(ids.Length==0?"待记录":String.Join("  ",Enumerable.Range(0,3).Select(j=>new[]{"宏","首","特"}[j]+ids.Count(k=>Guide.Group(k)==j))),12,active?"#DDF6EC":Grey);
     tally.TextAlignment=TextAlignment.Center;
     b.Content=Stack(titleLine,tally);
     b.ToolTip=(active?"正在记录":"切换到")+SeaRank.Label(id)+"　"+SeaRank.Status(v,id)+"\n"+
      String.Join("、",SeaRank.Ordered(v,ids).Select(k=>Guide.Islands[k][1]));
     boats.Children.Add(b);
    }
    summary.Children.Add(boats);
    if(replace){
     var confirm=Small("确认替换",()=>{if(SeaRank.New(v,true))changedBoat();},76,Orange,White);
     var cancel=Small("取消",()=>{replace=false;update();},48);
     summary.Children.Add(Gap(Paper(Row(T("四艘船都有记录。替换 "+SeaRank.Label(current)+"？仅保留一份上次记录。",13,Orange),confirm,cancel),White,8),5));
    }
    var total=T(SeaRank.Hint(v),15,"#FFF7DA",true);
    var next=Small("看路线  ›",()=>SetTab(1),78,"#31565B","#E3FFF2");
    var stat=Stack(Row(total,next));
    var leaders=SeaRank.Ordered(v,v.Seen).Take(3).Select(k=>Guide.Islands[k][1]+" "+SeaRank.Points(v,k));
    string note=v.Seen.Count==0?"宏大 / 首领 / 特殊按种类统计，实际岛数可能更多。":"重点　"+String.Join("　",leaders)+"　·　仅按偏好打分";
    if(best!=current)note="可对照 "+SeaRank.Label(best)+"　"+SeaRank.Status(v,best)+"　·　"+SeaRank.Score(v,best)+" 分";
    else if(v.Target>=4&&SeaRank.Match(v,current))note="已找到指定首领流言，可省对应传说。";
    stat.Children.Add(Gap(T(note,12,"#C4DAD6"),4));
    if(threshold.IsEnabled)stat.Children.Add(Gap(new ProgressBar{Height=4,Minimum=0,Maximum=v.Threshold,Value=v.Count(0),BorderThickness=new Thickness(0),Background=B("#386165"),Foreground=B("#8CD9BD")},7));
    summary.Children.Add(Gap(Paper(stat,Navy,10),6));
    if(v.Seas.Boats[current].Backup!=null){
     var restore=Btn("切回 "+SeaRank.Label(current)+" 上一次替换的记录",()=>{if(SeaRank.Undo(v,true))changedBoat();});
     restore.FontSize=12;restore.Padding=new Thickness(4,3,4,3);summary.Children.Add(Gap(restore,4));
    }
    if(v.Seen.Count>0){
     var ordered=SeaRank.Ordered(v,v.Seen).ToArray();
     int focus=v.Seen.Contains(last)?last:ordered[0];
     var a=Guide.Islands[focus];var r=new WrapPanel();
     foreach(int item in ordered){
      int k=item;
      var chip=Btn(Guide.Islands[k][1]+" "+SeaRank.Points(v,k),()=>{last=k;names.SelectedIndex=k;update();},k==focus?Teal:Light,k==focus?White:Teal);
      chip.FontSize=12;chip.Padding=new Thickness(7,3,7,3);
      chip.ToolTip=Guide.Islands[k][0]+"　偏好 "+v.Seas.Weight[k]+" 分 × "+SeaRank.Multiplier(v.Target,k);r.Children.Add(Gap(chip,1,0,4));
     }
     var remove=Small("移除",()=>{replace=false;v.Seen.Remove(focus);Save();update();filter();},52,White,Orange);
     details.Children.Add(Paper(Stack(r,Gap(Row(T(a[1]+"　"+a[2],13,Ink),remove),6)),White,9));
    }
   };
   Action<int> mark=k=>{
    last=k;replace=false;
    if(v.Seen.Contains(k))v.Seen.Remove(k);else v.Seen.Add(k);
    Save();query.Text="";update();filter();Say("本船已记 "+v.Seen.Count+" 条不同流言。再点同一条可取消。");
   };
   filter=()=>{
    Clear(found);seaQuery=query.Text;hint.Visibility=seaQuery.Length==0?Visibility.Visible:Visibility.Collapsed;
    string key=Guide.Clean(seaQuery);
    var ordered=SeaRank.Ordered(v,Enumerable.Range(0,Guide.Islands.Length)).ToArray();
    foreach(int group in (v.Target>=3?new[]{1,0,2}:new[]{0,1,2})){
     var grid=new UniformGrid{Columns=2};int count=0;
     foreach(int i in ordered){
      int k=i;
      string[] a=Guide.Islands[i];if(Guide.Group(k)!=group)continue;
      string extra=group==1?Guide.Targets[4+i-10]:"";
      if(key!=""&&!(a[0]+a[1]+extra).Contains(key)&&!key.Contains(a[0])&&!key.Contains(a[1]))continue;
      bool on=v.Seen.Contains(i);
      var button=Btn("",()=>mark(k),on?"#D5F0E4":White);
      button.HorizontalContentAlignment=HorizontalAlignment.Stretch;
      button.Margin=new Thickness(count%2==0?0:4,3,count%2==0?4:0,3);
      button.BorderBrush=B(on?"#77B69D":"#DAE2DA");button.Padding=new Thickness(8,8,8,8);
      var sign=T(on?"✓":"＋",15,on?Teal:"#78938C",true);sign.Width=16;
      var rumor=T(a[0],13,on?Teal:Ink,true);rumor.TextTrimming=TextTrimming.CharacterEllipsis;rumor.TextWrapping=TextWrapping.NoWrap;
      var island=T(a[1],12,group==1?Gold:Grey);island.Width=54;island.TextAlignment=TextAlignment.Right;
      button.Content=Row(sign,rumor,island);button.ToolTip=a[0]+"  →  "+a[1]+"　"+SeaRank.Points(v,k)+" 分\n"+a[2];
      grid.Children.Add(button);count++;
     }
     if(count>0){
      found.Children.Add(Gap(T(new[]{"宏大岛","首领岛","特殊岛"}[group]+"   /   "+count,13,group==1?Gold:Teal,true),group==0?0:10));
      found.Children.Add(Gap(grid,3));
     }
    }
    if(found.Children.Count==0)found.Children.Add(T("没有匹配。试试输入流言的前两个字，或清空后手选。",13,Orange));
   };
   Action<string> accept=text=>{
    int before=v.Seen.Count;replace=false;
    int num=v.AddMatches(text);
    if(num==0){
     if(new Voyage().AddMatches(text)>0){query.Text="";Say("已在这艘船记过，没有重复计数。");}
     else{query.Text=text.Substring(0,Math.Min(text.Length,220));query.SelectAll();Say("未识别完整流言。请检查文字，或清空筛选后手选。");}
    }else{
     var fresh=v.Seen.Skip(before).Select(i=>Guide.Islands[i][1]);
     last=-1;query.Text="";Save();update();filter();
     Say("新增 "+num+" 条　"+String.Join("、",fresh.Take(4))+"。请核对，点已选项可撤销。");
    }
   };
   query.TextChanged+=(s,e)=>filter();
   query.KeyDown+=(s,e)=>{if(e.Key==Key.Enter){accept(query.Text);e.Handled=true;}else if(e.Key==Key.Escape)query.Text="";};
   record.Click+=(s,e)=>accept(query.Text);
   read.Click+=(s,e)=>{
    var region=v.Region;
    ReadImage(read,snap=>{if(region==v.Region)accept(snap);else Say("已换海区，忽略上一张截图。");});
   };
   reset.Click+=(s,e)=>{if(SeaRank.New(v))changedBoat();else if(v.Seen.Count>0){replace=true;update();}};
   undo.Click+=(s,e)=>{if(SeaRank.Undo(v))changedBoat();};
   refreshSea=()=>{last=-1;replace=false;update();filter();};
   update();filter();
  }
 }
}

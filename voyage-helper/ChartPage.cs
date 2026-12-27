using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 internal sealed partial class Desk {
  AtlasSheet sheet=new AtlasSheet();
  readonly List<AtlasSheet> history=new List<AtlasSheet>();
  Action refreshChart;
  int tool,editRevision;
  Point? ruler;
  int ChartReach {get{return sheet.Nav!=null?sheet.Nav.Reach:sheet.Demo?sampleReach:v.Reach;}}
  int ChartRadius {get{return sheet.Nav!=null?sheet.Nav.Radius:sheet.Demo?sampleRadius:v.BlastRadius;}}
  int ChartCharges {get{return sheet.Nav!=null?sheet.Nav.Count:sheet.Demo?sampleCount:v.Charges;}}
  int sampleReach=180,sampleRadius=65,sampleCount=8;
  readonly string[] tools={"起点","目标","增益","终点","禁炸","测连距","测半径"};
  bool computing;
  bool fullRoute;
  bool NextOnly {get{return !fullRoute&&sheet.Nav!=null&&sheet.Ready&&sheet.Placed<sheet.Plan.Steps.Count;}}
  void DetachFrame(){
   EndFollow("区域或连接已变化，已停止跟随。");
   StopScout();
   if((sheet.Nav!=null||sheet.Preview)&&sheet.Frame!=null){ClearChart();return;}
   if(sheet.Frame==null)return;
   sheet.Frame=null;sheet.Source="旧区域截图";editRevision++;history.Clear();sheet.DropPlan();ChartUpdate();
  }
  void ClearChart(){
   EndFollow("已清空路线，停止跟随。");
   sheet=new AtlasSheet();history.Clear();ruler=null;tool=0;editRevision++;StopScout();
   if(page==4)SetTab(4);
  }
  void InheritanceChanged(){EndFollow("继承有变，已停止跟随。");sheet.DropPlan();history.Clear();editRevision++;CancelMarkers();ChartUpdate();}
  void Backup(){
   EndFollow("已进入手动编辑，停止跟随。");
   if(history.Count>=32)history.RemoveAt(0);
   history.Add(sheet.Copy());editRevision++;CancelMarkers();
   if(sheet.Nav!=null)sheet.Nav.Edited=true;
   sheet.PreviewScan=null;
  }
  void ChartUpdate(){
   if(page==4&&refreshChart!=null)refreshChart();
   MiniUpdate();
  }
  void ChartBack(){
   if(history.Count==0)return;
   EndFollow("已撤销编辑，停止跟随。");
   sheet=history.Last();history.RemoveAt(history.Count-1);ruler=null;editRevision++;CancelMarkers();
   sheet.DropPlan();tool=sheet.Origin.HasValue?1:0;ChartUpdate();
  }
  void MapClick(Board board,Point pos,bool right){
   if(NextOnly){Say("当前显示最新读图。点「看全程」可编辑初始图。");return;}
   var pt=board.Local(pos);if(!pt.HasValue||computing)return;
   var p=pt.Value;
   if(tool>=5&&!right){
    if(!ruler.HasValue){ruler=p;ChartUpdate();Say("再点一次，标出量尺的另一端。");return;}
    int length=(int)Math.Round((ruler.Value-p).Length);ruler=null;
    if(length<1||length>8192){Say("请重新标记有效长度。");return;}
    SetGeometry(ChartCharges,tool==5?length:ChartReach,tool==6?length:ChartRadius);
    tool=sheet.Origin.HasValue?1:0;SetTab(4);Say("已校准 "+length+" 像素。请确认截图比例一致。");return;
   }
   int near=-1;double d=14;
   for(int i=0;i<sheet.Pins.Count;i++){
    var a=sheet.Pins[i];double dist=(board.Canvas(a.X,a.Y)-pos).Length;
    if(dist<d){near=i;d=dist;}
   }
   if(right){
    if(near>=0){Backup();sheet.Remove(near);ChartUpdate();}
    else if(ruler.HasValue){ruler=null;ChartUpdate();}
    return;
   }
   if(tool==0){
    Backup();sheet.Origin=p;sheet.Selected=-1;sheet.DropPlan();tool=1;ChartUpdate();return;
   }
   if(near>=0){sheet.Selected=near;ChartUpdate();board.MovePin(near,p);return;}
   if(sheet.Origin.HasValue&&(sheet.Origin.Value-p).Length*board.Scale<12){
    sheet.Selected=-1;ChartUpdate();board.MovePin(-1,p);return;
   }
   if(sheet.Pins.Count>=24){Say("已达 24 个目标，右键可删除标记。");return;}
   Backup();var kind=tool;
   sheet.Add(new PinPoint{X=p.X,Y=p.Y,Value=kind==2?5:kind==3?30:10,Boost=kind==2?4:0,Avoid=kind==4,Finish=kind==3},tools[kind]);
   if(kind==3)tool=1;
   ChartUpdate();
  }
  void SetGeometry(int count,int reach,int radius){
   if(count==ChartCharges&&reach==ChartReach&&radius==ChartRadius)return;
   EndFollow("参数已修改，请重新计算。");
   CancelMarkers();sheet.DropPlan();editRevision++;
   if(sheet.Nav!=null){
    var nav=sheet.Nav;
    nav.Edited=true;
    if(nav.Reach!=reach||nav.Radius!=radius)nav.Estimated=false;
    if(nav.Count!=count)nav.Initial=0;
    nav.Reach=reach;nav.Radius=radius;nav.Count=count;
   }
   else if(sheet.Demo){sampleReach=reach;sampleRadius=radius;sampleCount=count;}
   else{v.Charges=count;v.Reach=reach;v.BlastRadius=radius;Save();}
  }
  void ReplaceChart(AtlasSheet fresh,bool retainFollow=false){
   if(!retainFollow)EndFollow("已切换地图，停止跟随。");
   StopScout();sheet=fresh;fullRoute=false;editRevision++;history.Clear();tool=sheet.Origin.HasValue?1:0;ruler=null;
   SetTab(4);
  }
  bool CanReplace(){
   return testing||sheet.Demo||(sheet.Pins.Count==0&&sheet.Photo==null&&sheet.Origin==null)||
    MessageBox.Show(w,"替换当前底图和标点？本船流言与账本会保留。","更换布点图",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)==MessageBoxResult.Yes;
  }
  void PasteChart(){
   if(!CanReplace())return;
   try{
    var src=Clipboard.GetImage();
    if(src==null){Say("请先用 Win + Shift + S 截取地图。");return;}
    AttachChart(src,"剪贴板截图",null);
   }catch{Say("剪贴板暂不可用，请重新复制截图。");}
  }
  void ImportChart(){
   var dialog=new Microsoft.Win32.OpenFileDialog{Title="选择地图截图",Filter="截图文件|*.jpg;*.jpeg;*.png;*.bmp",CheckFileExists=true};
   if(dialog.ShowDialog(w)!=true||!CanReplace())return;
   try{
    using(var stream=System.IO.File.OpenRead(dialog.FileName)){
     var src=BitmapDecoder.Create(stream,BitmapCreateOptions.IgnoreColorProfile,BitmapCacheOption.OnLoad).Frames[0];
     AttachChart(src,"本机图片",null);
    }
   }catch{Say("图片打不开，请换一张 JPG 或 PNG 截图。");}
  }
  void AttachChart(BitmapSource src,string name,ViewRect rect){
   int width=src.PixelWidth,height=src.PixelHeight;
   if(width<100||height<100||width>8192||height>8192||(long)width*height>21000000){
    Say("请选用边长 100 至 8192 像素、总计不超过 2100 万像素的地图。");return;
   }
   var image=new FormatConvertedBitmap(src,PixelFormats.Bgr32,null,0);image.Freeze();
   ReplaceChart(new AtlasSheet{Photo=image,W=width,H=height,Source=name,Frame=rect});
   Say("点击起点，再点目标。连距和半径需按这张底图的像素校准。");
   ReadMarkers();
  }
  async void ReadMarkers(){
   var local=sheet;var photo=local.Photo;if(photo==null)return;
   int rev=editRevision;
   try{
    var result=await Task.Run(async()=>{
     var suggestions=new AtlasSheet{W=photo.PixelWidth,H=photo.PixelHeight};
     int width=photo.PixelWidth,height=photo.PixelHeight;
     using(var bmp=new System.Drawing.Bitmap(width,height,System.Drawing.Imaging.PixelFormat.Format32bppArgb)){
      var data=bmp.LockBits(new System.Drawing.Rectangle(0,0,width,height),System.Drawing.Imaging.ImageLockMode.WriteOnly,System.Drawing.Imaging.PixelFormat.Format32bppArgb);
      try{photo.CopyPixels(Int32Rect.Empty,data.Scan0,data.Stride*height,data.Stride);}finally{bmp.UnlockBits(data);}
      await LocalOcr.Read(bmp,suggestions.Locate);
     }
     return suggestions;
    });
    if(closed||local!=sheet||rev!=editRevision)return;
    local.Labels=result.Labels;local.Suspects=result.Suspects;ChartUpdate();
    if(page==4)Say(result.Labels.Count>0?"找到 "+result.Labels.Count+" 处文字。点选确认，拖动到实际目标中心。":"未发现明确的目标文字。请在地图上手动标点，图标不会自动参与计算。");
   }catch{if(!closed&&local==sheet&&page==4)Say("地图文字识别不可用，请手动标点。");}
  }
  async void SolveChart(){
   if(computing)return;
   EndFollow("正在重新计算，已停止跟随。");
   if(!sheet.Origin.HasValue){Say("先用「起点」标出炸药链的起始位置。");return;}
   CancelMarkers();computing=true;int rev=editRevision;
   var local=sheet.Copy();int reach=ChartReach,radius=ChartRadius,count=ChartCharges;
   var known=picked.ToArray();var pt=local.Origin.Value;
   try{
    sheet.DropPlan();ChartUpdate();
    var answer=await Task.Run(()=>Chain.Solve(pt.X,pt.Y,local.Pins,count,reach,radius,local.W,local.H,known,
     local.Nav==null?0:local.Nav.FirstReach));
    if(!closed&&rev==editRevision){
     sheet.Plan=answer;sheet.Placed=0;
     if(page==4)Say(answer.Success?"数字为放置顺序，按实际地形检查每一爆。":answer.Note);
    }
   }catch{if(page==4)Say("未能完成计算。请检查标点与距离。");}
   finally{computing=false;if(!closed)ChartUpdate();}
  }
  void Advance(int amount){
   if(!sheet.Ready)return;
   if(Following){CorrectFollow(amount);return;}
   sheet.Placed=Math.Max(0,Math.Min(sheet.Plan.Steps.Count,sheet.Placed+amount));ChartUpdate();
   if(sheet.Placed>=sheet.Plan.Steps.Count)CancelMarkers();else UpdateMarkers();
  }
  void DrawStepPanel(StackPanel panel){
   Clear(panel);
   var s=sheet;
   if(!s.Ready){
    string tip=computing?"计算路线中…":s.Plan!=null?s.Plan.Note:!s.Origin.HasValue?"自动模式不需要标点。手动模式下可自行设置起点和目标。":"点选或拖动字母可调目标，右键删除。黄色虚线为首爆可达范围。";
    panel.Children.Add(T(tip,13,s.Plan!=null?Orange:Grey,true));return;
   }
   var hits=new HashSet<int>(s.Plan.Steps.SelectMany(x=>x.Hits));
   var missed=Enumerable.Range(0,s.Pins.Count).Where(i=>!hits.Contains(i)&&!s.Pins[i].Avoid).Select(AtlasSheet.Id).ToArray();
   string summary=Following&&s.Nav!=null?"已放 "+s.Placed+" 颗  ·  "+(s.Nav.Last.Left>0?"余量 "+s.Nav.Last.Left+" 颗":"余量待确认")+"  ·  路线覆盖 "+hits.Count+" 处":
    "命中 "+hits.Count+" 处  ·  需 "+s.Plan.Steps.Count+" 颗，计划外剩 "+(ChartCharges-s.Plan.Steps.Count)+" 颗  ·  参考 "+s.Plan.Score.ToString("0.#")+" 分";
   var title=T(summary,14,"#F7D99E",true);
   var prev=Small("上一步",()=>Advance(-1),64,"#31565B",White);prev.IsEnabled=s.Placed>0;
   var next=Small("已放这颗",()=>Advance(1),81,"#A8E7CC",Navy);next.IsEnabled=s.Placed<s.Plan.Steps.Count;
   var guide=Stack(title,Gap(Row(T(s.Next(),15,White,true),prev,next),5));
   if(s.Placed<s.Plan.Steps.Count)guide.Children.Add(Gap(T(Placement.Explain(s,s.Placed,ChartReach,ChartRadius),13,"#CBECE2"),6));
   if(missed.Length>0)guide.Children.Add(Gap(T("本次跳过　"+String.Join("、",missed),12,"#FFCA9E"),4));
   panel.Children.Add(Paper(guide,Navy,12));
   if(s.Nav!=null)panel.Children.Add(Gap(T(ScoutInfo()+(NextOnly?"。显示最近对齐的地图。":"。全程使用初始地图。")+(s.Frame==null?"导入截图仅可预览。":Following?"自动对齐中。":"保持地图居中，移动后再按 F7。"),12,Teal,true),6));
   else if(s.Frame!=null)panel.Children.Add(Gap(T("游戏里按住 Ctrl + Alt，再按 G 显示准星，← / → 退回或前进。视角平移后，鼠标对准"+(s.Placed==0?"起点":"上一颗炸药中心")+"按 Ctrl + Alt + J 重新对齐。",12,Teal,true),6));
   else panel.Children.Add(Gap(T(s.Demo?"演示数据仅供练习。实际使用时请换成当次截图。":"剪裁图片无法定位游戏窗口，按图中位置手动放置。",12,Grey),5));
   var all=new StackPanel();
   for(int i=0;i<s.Plan.Steps.Count;i++){
    int k=i;var c=s.Plan.Steps[i];var dup=s.Passed(i,picked);
    var line=Stack(T(s.StepTitle(i),13,Navy,true),Gap(T(Placement.Explain(s,i,ChartReach,ChartRadius)+"   ("+Math.Round(c.X)+", "+Math.Round(c.Y)+")",12,Grey),3));
    if(dup!="")line.Children.Add(Gap(T(dup+" 已继承，后续加分不叠加。",12,Gold),3));
    var button=Btn("",()=>{if(Following){CorrectFollow(k-s.Placed);return;}s.Placed=k;ChartUpdate();UpdateMarkers();},i==s.Placed?Light:White);
    button.Content=line;button.HorizontalContentAlignment=HorizontalAlignment.Stretch;all.Children.Add(Gap(button,3));
   }
   all.Children.Add(Gap(T(s.Plan.Note,12,Grey),4));
   panel.Children.Add(Gap(new Expander{Header="逐颗查看位置与覆盖目标",Content=all,Foreground=B(Teal)},7));
  }
  static bool InRange(TextBox input,int low,int high,out int n){
   bool valid=int.TryParse(input.Text,out n)&&n>=low&&n<=high;
   input.BorderBrush=B(valid?"#C9D6D1":Orange);return valid;
  }
  void PinEditor(StackPanel root){
   Clear(root);var s=sheet;int ix=s.Selected;
   if(ix<0||ix>=s.Pins.Count)return;
   var pin=s.Pins[ix];
   var kind=Pick(new[]{"目标","增益","终点","禁炸"},pin.Avoid?3:pin.Finish?2:pin.Boost>0?1:0,t=>{});
   var weight=Box(pin.Value.ToString(),"命中一次所得的相对分数");weight.Width=62;
   var bonus=Box(pin.Boost.ToString(),"每个后续目标增加的相对分数");bonus.Width=58;
   var names=new[]{"无继承名"}.Concat(Guide.Symbols).ToArray();
   var rune=Pick(names,Math.Max(0,Array.IndexOf(names,pin.Rune)),t=>{});
   var commit=Small("保存标点",()=>{
    int a,b;
    if(!InRange(weight,1,1000,out a)||!InRange(bonus,0,100,out b)){Say("目标分 1 至 1000，后续加分 0 至 100。");return;}
    Backup();s.DropPlan();
    int k=kind.SelectedIndex;
    if(k==2)foreach(var p in s.Pins)p.Finish=false;
    pin.Finish=k==2;pin.Avoid=k==3;pin.Value=a;pin.Boost=pin.Avoid?0:b;
    pin.Rune=rune.SelectedIndex>0&&pin.Boost>0?names[rune.SelectedIndex]:null;
    s.Tags[ix]=pin.Avoid?"禁炸":pin.Finish?"终点":pin.Boost>0?"增益":"目标";
    ChartUpdate();Say("标点已保存，请重新计算。");
   },78,Teal,White);
   var heading=T("编辑 "+AtlasSheet.Id(ix),14,Teal,true);heading.Width=55;
   var remove=Small("删除",()=>{Backup();s.Remove(ix);ChartUpdate();},48,White,Orange);
   kind.SelectionChanged+=(o,e)=>{if(kind.SelectedIndex==1&&bonus.Text=="0")bonus.Text="4";if(kind.SelectedIndex!=1)bonus.Text="0";};
   root.Children.Add(Paper(Stack(Row(heading,kind,rune,commit,remove),Gap(Row(T("目标分",12,Grey),weight,T("每个后续目标加分",12,Grey),bonus),5)),White,9));
  }
  void ChartPage(){
   var sourceLabel=T("",13,Teal,true);
   var sample=Small("演示",()=>{if(CanReplace()){sampleCount=8;sampleRadius=65;sampleReach=180;ReplaceChart(AtlasSheet.Sample());SolveChart();}},52);
   var paste=Small("粘贴地图",PasteChart,79,Navy,White);
   var imp=Small("选图",ImportChart,51);
   var clear=Small("清空",()=>{if(CanReplace()){ReplaceChart(new AtlasSheet());ScoutStatus("地图已清空。回到游戏按 F7 即可。");}},50,White,Grey);
   Put(ScanCard());
   var sourceRow=Row(sourceLabel,paste,imp,sample,clear);
   Put(sourceRow,6);
   var shortcuts=new WrapPanel();
   if(sheet.PreviewScan!=null&&sheet.PreviewScan.HasLayout(true)){
    var use=Small("按站位估算",UsePosition,102,"#F6CD8D",Navy);
    use.ToolTip="仅限截图时站在引爆器旁、Tab 地图居中且还没放第一颗。使用当前图中央估算，无需标点。";
    shortcuts.Children.Add(use);
   }
   if(sheet.Photo!=null&&sheet.Nav==null)shortcuts.Children.Add(Small("识别截图",ScoutStored,80,Light,Teal));
   if(savedMap!=null)shortcuts.Children.Add(Small("恢复手动图",RestoreDraft,90));
   if(shortcuts.Children.Count>0)Put(shortcuts,4);
   var helper=T(sheet.PreviewScan!=null&&sheet.PreviewScan.HasLayout(true)?
    "青圈是候选目标。仅在截图时贴近引爆器、Tab 地图居中且未放第一颗时使用站位估算。":
    "绿点对应 Tab 地图。下方为手动工具，自动布点无需点击。",12,Grey);
   var toggle=Small("看全程",()=>{fullRoute=!fullRoute;ruler=null;ChartUpdate();},85,Navy,White);
   var rangeButton=Small(showRange?"隐藏范围":"显示范围",()=>{showRange=!showRange;renderToken=null;ChartUpdate();},78);
   rangeButton.ToolTip="黄虚线为上颗可连距离。蓝区同时考虑目标覆盖、后续连线及禁炸点。绿圈为预计爆炸范围。";
   Put(Row(helper,rangeButton,toggle),4);
   var palette=new UniformGrid{Columns=tools.Length};var buttons=new Button[tools.Length];
   for(int i=0;i<tools.Length;i++){
    int k=i;var b=Small(tools[i],()=>{tool=k;ruler=null;ChartUpdate();},60);
    b.Width=double.NaN;b.Margin=new Thickness(2,0,2,0);b.Padding=new Thickness(2,6,2,6);palette.Children.Add(b);buttons[i]=b;
   }
   Put(palette,7);
   var board=new Board(this);
   var scroll=new ScrollViewer{Content=board,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,HorizontalScrollBarVisibility=ScrollBarVisibility.Auto,Background=B(Navy)};
   var zoom=new Slider{Minimum=1,Maximum=3.5,Value=1,Width=89,VerticalAlignment=VerticalAlignment.Center};
   Action size=()=>{
    var bars=zoom.Value<=1?ScrollBarVisibility.Disabled:ScrollBarVisibility.Auto;
    scroll.VerticalScrollBarVisibility=scroll.HorizontalScrollBarVisibility=bars;
    var width=Math.Max(260,Math.Floor(scroll.ActualWidth)-2);
    double height=Math.Floor(Math.Min(Math.Max(220,width*sheet.H/(double)sheet.W),Math.Max(235,w.ActualHeight*.41)));
    scroll.Height=height;board.Width=Math.Floor(width*zoom.Value);board.Height=Math.Floor((height-2)*zoom.Value);
   };
   scroll.SizeChanged+=(o,e)=>size();zoom.ValueChanged+=(o,e)=>size();size();
   Put(scroll,6);
   var statusLine=T("",12,Grey);var back=Small("撤销",ChartBack,52);
   Put(Row(statusLine,zoom,back),4);
   var row=new WrapPanel();Put(row,2);
   var count=Box(ChartCharges.ToString(),"可用炸药 1 至 30 颗");count.Width=51;
   var reach=Box(ChartReach.ToString(),"前后两颗炸药最大间距，截图像素");reach.Width=64;
   var radius=Box(ChartRadius.ToString(),"炸药爆炸半径，截图像素");radius.Width=64;
   var run=Small("计算落点",SolveChart,86,Teal,White);
   Put(Row(T("炸药",13),count,T("连距",13),reach,T("半径",13),radius,run),4);
   var steps=new StackPanel();Put(steps,7);
   var edit=new StackPanel();Put(edit,6);
   bool valid=true;
   Action validate=()=>{
    int c=0,d=0,r=0;
    valid=InRange(count,1,30,out c)&InRange(reach,1,8192,out d)&InRange(radius,1,8192,out r);
    if(valid)SetGeometry(c,d,r);else{sheet.DropPlan();CancelMarkers();editRevision++;}
    ChartUpdate();
   };
   foreach(var input in new[]{count,reach,radius})input.TextChanged+=(o,e)=>validate();
   refreshPose=()=>{
    var s=sheet;
    if(NextOnly){
     bool lost=Following&&follow.Lost;
     string hint=lost?"等待重新对齐。恢复居中的 Tab 地图即可自动跟随。":
      showRange?"黄虚线为连距上限，蓝区为建议落点，绿圈为爆炸范围。":
      Following?"绿色准星是下一颗的地图位置，放置后按余量自动前进。":"绿色准星是下一颗在 Tab 地图上的位置。走动后按 F7 更新。";
     if(helper.Text!=hint)helper.Text=hint;
     if(valid){
      string value=lost?"暂时隐藏落点，路线和进度保留":"第 "+(s.Placed+1)+" 颗  ·  "+DirectionTo(s.Nav.Current(s))+"  ·  以游戏可放置高亮为准";
      if(statusLine.Text!=value)statusLine.Text=value;
     }
     board.InvalidateVisual();
    }
   };
   refreshChart=()=>{
    var s=sheet;sourceLabel.Text=s.Source+"  ·  "+s.W+"×"+s.H;
    rangeButton.Content=showRange?"隐藏范围":"显示范围";
    toggle.Visibility=s.Nav!=null&&s.Ready&&s.Placed<s.Plan.Steps.Count?Visibility.Visible:Visibility.Collapsed;
    toggle.Content=NextOnly?"看全程":"只看下颗";
    palette.Visibility=NextOnly?Visibility.Collapsed:Visibility.Visible;
    if(s.Nav!=null)helper.Text=NextOnly?"绿色准星是下一颗在 Tab 地图上的位置。走动后按 F7 更新。":"全程显示初始地图。需要调整路线时，可在下方编辑。";
    for(int i=0;i<tools.Length;i++){buttons[i].Background=B(i==tool?Teal:White);buttons[i].Foreground=B(i==tool?White:Teal);}
    statusLine.Text=!valid?"数量 1–30，连距和半径 1–8192 px。":tool>=5?(ruler.HasValue?"再点另一端，右键取消。":"依次点击两端，单位为截图像素。"):
     s.Pins.Count+" / 24   字母是目标，按数字顺序对准绿点，红圈禁炸。";
    if(NextOnly)refreshPose();
    Clear(row);run.IsEnabled=!computing&&valid;back.IsEnabled=history.Count>0;
    for(int i=0;i<s.Suspects.Count;i++){
     int k=i;var b=Btn("?"+(i+1)+" "+s.Labels[i],()=>{Backup();s.Confirm(k);if(s.Origin.HasValue&&tool==0)tool=1;ChartUpdate();},White,Gold);
     b.Padding=new Thickness(7,4,7,4);b.FontSize=12;row.Children.Add(Gap(b,3,0,4));
    }
    if(s.Labels.Count>0)row.Children.Add(Small("忽略其余",()=>{Backup();s.Suspects.Clear();s.Labels.Clear();ChartUpdate();},77,White,Grey));
    DrawStepPanel(steps);PinEditor(edit);board.InvalidateVisual();
   };
   refreshChart();
   Put(T("连距与爆炸半径的初值只供示意。路线按直线和圆形覆盖近似搜索，不识别墙体、高差或落点是否合法。分数代表优先级。",12,Grey),8);
  }
 }
}

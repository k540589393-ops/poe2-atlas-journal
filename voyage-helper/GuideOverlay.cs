using System;
using System.Linq;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Controls;
using System.Windows.Shapes;
using System.Runtime.InteropServices;
using System.Windows.Threading;

namespace Soundings {
 internal sealed partial class Desk {
  [DllImport("user32.dll",EntryPoint="GetWindowLongW")] static extern int Style(IntPtr h,int index);
  [DllImport("user32.dll",EntryPoint="SetWindowLongW")] static extern int SetStyle(IntPtr h,int index,int value);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int width,int height,uint flags);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr dpi);
  [DllImport("dwmapi.dll")] static extern int DwmFlush();
  const int MapHot=0x630,MarkHot=0x631,BackHot=0x632,NextHot=0x633,AlignHot=0x634;
  readonly HashSet<int> registered=new HashSet<int>();
  bool triedBind,marks;
  string briefScan="",renderToken;
  Window miniWindow;
  Button miniButton;
  DateTime showUntil;
  Point shift;
  readonly string[] extraNames={"Ctrl + Alt + M","Ctrl + Alt + G","Ctrl + Alt + ←","Ctrl + Alt + →","Ctrl + Alt + J","F7",AlternativeKey};
  static readonly uint[] extraKeys={0x4D,0x47,0x25,0x27,0x4A,0x76,0x37};
  void SetUpMini(StackPanel box){
   miniButton=Small("悬浮",()=>{
    v.Overlay=!v.Overlay;MiniStyle();Save();MiniUpdate();
    Say(v.Overlay?"切回游戏查看悬浮提示。按 Ctrl + Alt + M 可抓取一张布点底图。":"常驻悬浮提示已关，落点仍可单独唤出。");
   },61);
   miniButton.ToolTip="在游戏窗口左上显示只读提示，不会拦截点击";
   MiniStyle();box.Children.Insert(0,Gap(miniButton,0,0,4));
  }
  void MiniStyle(){
   miniButton.Content=v.Overlay?"已悬浮":"悬浮";miniButton.Background=B(v.Overlay?"#9EE2C8":"#214752");miniButton.Foreground=B(v.Overlay?Ink:White);
  }
  void BindExtras(){
   bool first=!triedBind;
   if(!first&&(registered.Count==extraKeys.Length||DateTime.UtcNow<tryAgain))return;
   triedBind=true;
   tryAgain=DateTime.UtcNow.AddSeconds(2);
   for(int i=0;i<extraKeys.Length;i++){
    int key=MapHot+i;
    if(registered.Contains(key))continue;
    if(RegisterHotKey(source.Handle,key,key==ScoutHot?0x4000u:0x4003u,extraKeys[i])){
     registered.Add(key);if(key==ScoutHot)f7Error=0;
    }else if(key==ScoutHot)f7Error=Marshal.GetLastWin32Error();
   }
   if(first&&registered.Count!=extraKeys.Length){
    Say("快捷键冲突　"+String.Join("、",extraNames.Where((x,i)=>!registered.Contains(MapHot+i)))+"。可用「3 秒扫岛」。");
   }
  }
  void ReleaseExtras(){
   if(!triedBind)return;
   if(source!=null&&!source.IsDisposed)foreach(var id in registered)UnregisterHotKey(source.Handle,id);
   triedBind=false;registered.Clear();noticeEnd=DateTime.MinValue;CancelMarkers();
  }
  void HideMini(){
   if(miniWindow!=null&&miniWindow.IsVisible)miniWindow.Hide();
   renderToken=null;
  }
  void HideForPhoto(){
   if(miniWindow==null||!miniWindow.IsVisible)return;
   HideMini();try{DwmFlush();}catch{}
  }
  void CloseMini(){if(miniWindow!=null){miniWindow.Close();miniWindow=null;}}
  void CancelMarkers(){marks=false;shift=new Point();HideMini();}
  bool ExtraKey(int key){
   if(!registered.Contains(key))return false;
   bool step=(key==NextHot||key==BackHot)&&sheet.Nav!=null;
   if(key==ScoutHot||key==AlternateHot||step){
    string name=extraNames[key-MapHot];
    int action=step?(key==NextHot?1:-1):0;
    int session=generation,region=scoutGeneration;
    var current=follow;
    if(waiting)CancelIslandDelay();
    w.Dispatcher.BeginInvoke(DispatcherPriority.Input,new Action(()=>{
     if(closed||v.Offline||session!=generation||current!=follow)return;
     if(current!=null||region==scoutGeneration)BeginScout(action,name);
    }));
    return true;
   }
   IntPtr h;
   if(!GameView.Front(out h))return true;
   if(Following){
    if(key==MarkHot)EndFollow("已隐藏标记并停止跟随。");
    return true;
   }
   if(key==MapHot){TakeMap();return true;}
   if(sheet.Nav!=null){
    if(key==MarkHot&&marks){CancelMarkers();return true;}
    Hint("自动布点时请按 F7 重新识别与对齐。");
    return true;
   }
   if(!sheet.Ready||sheet.Frame==null){
    if(key==MarkHot||key==AlignHot)Say("先用 Ctrl + Alt + M 获取一张游戏底图，再标点计算路线。");
    return true;
   }
   var frame=GameView.Active();
   if(!sheet.Frame.Compatible(frame)){CancelMarkers();Say("游戏窗口或尺寸已变，需重新截取地图。");return true;}
   if(key==MarkHot&&marks){marks=false;HideMini();return true;}
   if(key==AlignHot){
    if(frame.Mouse.X<0||frame.Mouse.Y<0||frame.Mouse.X>=frame.Bounds.Width||frame.Mouse.Y>=frame.Bounds.Height)return true;
    var origin=sheet.Origin.Value;
    if(sheet.Placed>0){
     var prior=sheet.Plan.Steps[sheet.Placed-1];origin=new Point(prior.X,prior.Y);
    }
    shift=new Point(frame.Mouse.X-origin.X,frame.Mouse.Y-origin.Y);
   }
   if(key==NextHot||key==BackHot)Advance(key==NextHot?1:-1);
   if(sheet.Placed>=sheet.Plan.Steps.Count)return true;
   marks=true;showUntil=DateTime.UtcNow.AddSeconds(15);UpdateMarkers();return true;
  }
  void TakeMap(){
   if(scanning||matching||computing||closed||v.Offline)return;
   if(sheet.Photo!=null||sheet.Pins.Count>0||sheet.Origin.HasValue){
    if(!sheet.Demo){
     Say("已有布点图。先在「布点地图」点「清空」，再回游戏截新图。");
     briefScan="清空旧布点图后再截取，避免误删。";MiniUpdate();return;
    }
   }
   try{
    HideForPhoto();
    ViewRect frame;var image=GameShot(out frame);
    AttachChart(image,"游戏底图",frame);
    briefScan="已读一次游戏底图。到副屏标起点和目标。";
   }catch(InvalidOperationException e){Notice(e.Message,Orange);}
    catch{Notice("游戏底图不可用，请尝试无边框窗口或粘贴截图。",Orange);}
   MiniUpdate();
  }
  void UpdateMarkers(){renderToken=null;MiniUpdate();}
  void MiniUpdate(){
   if(testing||closed||v.Offline){HideMini();return;}
   if(marks&&(DateTime.UtcNow>showUntil||!sheet.Ready||sheet.Placed>=sheet.Plan.Steps.Count))marks=false;
   bool tip=DateTime.UtcNow<noticeEnd;
   if(!marks&&!tip&&(!v.Overlay||!triedBind)){HideMini();return;}
   var frame=GameView.Active();
   if(frame==null){CancelMarkers();return;}
   if(marks&&(sheet.Frame==null||!sheet.Frame.Compatible(frame))){CancelMarkers();return;}
   string top=place.Text+"   /   "+SeaRank.Hint(v);
   string line=sheet.Nav==null&&sheet.Ready&&sheet.Frame!=null?sheet.Next():context.Text;
   string extra=briefScan;
   if(tip&&!marks){line=scoutNote;extra=Following?"跟随中 · 自动尝试恢复 · F7 停止":"F7  识图并对齐　·　每次按键仅读取一帧";}
   if(marks&&sheet.Nav!=null){
    top="Tab 地图建议   /   "+ScoutInfo();
    line=sheet.Next()+"   ·   "+DirectionTo(CurrentGuide())+"   ·   绿点不代表地面点击处";
    extra="F7 更新　·　未自动前进时按 Ctrl + Alt + → 确认已放，← 回退";
    if(sheet.Nav.ByPosition&&sheet.Placed==0)extra="按站位估算，首段已缩短。请看游戏高亮，移动后按 F7。";
    if(Following){
     top="跟随中  /  "+ScoutInfo();
     extra=follow.MissingCount>=5?"未读清余量，保持进度 · Ctrl + Alt + → 确认已放 · F7 停止":
      "放置后按余量自动前进 · Ctrl + Alt + ← / → 校正 · F7 停止";
    }
   }
   else if(marks){
    line=sheet.Next()+"   "+Placement.Short(sheet,sheet.Placed,ChartReach,ChartRadius);
    extra="按住 Ctrl + Alt　→ 下一颗　← 回退　J 对齐"+(sheet.Placed==0?"起点":"上一爆")+"　G 隐藏";
    var now=sheet.Plan.Steps[sheet.Placed];
    if(now.X+shift.X<0||now.Y+shift.Y<0||now.X+shift.X>=frame.Bounds.Width||now.Y+shift.Y>=frame.Bounds.Height)line="落点在画面外。请平移视角后按 Ctrl + Alt + J 对齐。";
   }
   var r=frame.Bounds;
   string token=top+line+extra+r.ToString()+marks+shift.ToString();
   if(marks){
    token+="|"+showRange+"|"+ChartReach+"|"+ChartRadius+"|"+sheet.Placed;
    if(sheet.Nav!=null&&sheet.Nav.Last.Rx>0){
     var n=sheet.Nav;var s=n.Last;
     token+="|"+n.Evidence+"|"+n.Ratio+"|"+s.Cx+"|"+s.Cy+"|"+s.Rx+"|"+s.Ry;
    }
   }
   if(renderToken==token)return;
   try{
    if(miniWindow==null){
     miniWindow=new Window{WindowStyle=WindowStyle.None,AllowsTransparency=true,ShowInTaskbar=false,
      Background=Brushes.Transparent,ShowActivated=false,Topmost=true,ResizeMode=ResizeMode.NoResize,Focusable=false,
      IsHitTestVisible=false,FontFamily=w.FontFamily,Title="航海炸坟 · 位置提示",Width=350,Height=112};
     var win=new WindowInteropHelper(miniWindow).EnsureHandle();
     SetStyle(win,-20,Style(win,-20)|0x08000000|0x80|0x20);
    }
    int left=marks?0:16,up=marks?0:22;
    int width=marks?r.Width:Math.Min(520,r.Width-32),height=marks?r.Height:135;
    var layer=new Canvas{Width=width,Height=height,ClipToBounds=true,IsHitTestVisible=false};
    if(marks)DrawMarkers(layer);
    var lines=Stack(T(top,13,"#ABDFCF",true),Gap(T(line,15,White,true),4));
    if(marks&&showRange)lines.Children.Add(Gap(RangeLegend(),5));
    if(!String.IsNullOrEmpty(extra))lines.Children.Add(Gap(T(extra,12,"#FFDB97"),4));
    var card=Paper(lines,"#E5102D35",11);card.Width=Math.Min(505,width-25);
    Canvas.SetLeft(card,marks?16:1);Canvas.SetTop(card,marks?22:1);layer.Children.Add(card);
    if(marks){
     var point=sheet.Plan.Steps[sheet.Placed];
     if(point.Y+shift.Y<170+ChartRadius&&point.X+shift.X<560+ChartRadius)Canvas.SetTop(card,Math.Max(10,height-166));
    }
    miniWindow.Content=new Viewbox{Child=layer,Stretch=Stretch.Fill};
    if(!miniWindow.IsVisible)miniWindow.Show();
    IntPtr prior=IntPtr.Zero;
    try{
     try{prior=SetThreadDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){}
     if(!SetWindowPos(new WindowInteropHelper(miniWindow).Handle,new IntPtr(-1),r.Left+left,r.Top+up,width,height,0x10))throw new InvalidOperationException();
    }finally{if(prior!=IntPtr.Zero)SetThreadDpiAwarenessContext(prior);}
    renderToken=token;
   }catch{CancelMarkers();Say("悬浮显示不可用，仍可在副屏查看坐标。");}
  }
  static void Dot(Canvas c,double x,double y,double radius,string fill,string color,double border){
   var circle=new Ellipse{Width=radius*2,Height=radius*2,Fill=B(fill),Stroke=B(color),StrokeThickness=border};
   Canvas.SetLeft(circle,x-radius);Canvas.SetTop(circle,y-radius);c.Children.Add(circle);
  }
  static void Segment(Canvas c,Point p,Point q,string color,double size){
   c.Children.Add(new Line{X1=p.X,Y1=p.Y,X2=q.X,Y2=q.Y,Stroke=B(color),StrokeThickness=size});
  }
  void DrawMarkers(Canvas c){
   var a=sheet.Origin.Value;
   if(sheet.Placed>0){var z=sheet.Plan.Steps[sheet.Placed-1];a=new Point(z.X,z.Y);}
   a.Offset(shift.X,shift.Y);
   DrawRange(c,a);
   Dot(c,a.X,a.Y,7,"#80142E32","#F5C879",2);
   for(int i=sheet.Placed;i<Math.Min(sheet.Plan.Steps.Count,sheet.Placed+(showRange?1:3));i++){
    var z=sheet.Plan.Steps[i];var b=new Point(z.X+shift.X,z.Y+shift.Y);
    bool next=i==sheet.Placed;
    string color=next?"#82FFB4":"#B9FFDA9B";
    Segment(c,a,b,"#B0202929",4);Segment(c,a,b,color,1.7);
    if(next){
     Dot(c,b.X,b.Y,ChartRadius,"#0882FFB4","#CA0A2923",4.1);
     Dot(c,b.X,b.Y,ChartRadius,"#00000000",color,2.2);
     Segment(c,new Point(b.X-15,b.Y),new Point(b.X+15,b.Y),color,3);
     Segment(c,new Point(b.X,b.Y-15),new Point(b.X,b.Y+15),color,3);
    }
    Dot(c,b.X,b.Y,6,"#69173840",color,2);
    if(showRange&&sheet.Nav!=null)continue;
    double x=b.X+(b.X+36<c.Width?21:-21),y=b.Y+(b.Y>30?-19:19);
    Dot(c,x,y,13,"#E2072029",color,1.6);
    var label=T((i+1).ToString(),14,color,true);label.Width=26;label.TextAlignment=TextAlignment.Center;
    Canvas.SetLeft(label,x-13);Canvas.SetTop(label,y-10);c.Children.Add(label);a=b;
   }
   if(sheet.Nav!=null)MapCue(c);
  }
  void ShowChoices(SailingScan s){
   if(!String.IsNullOrWhiteSpace(s.Risk))briefScan=s.Risk;
   else if(s.Matches.Count>0)briefScan="识别到　"+String.Join("、",s.Matches.Select(i=>Guide.Islands[i][1]).Take(3));
   else if(s.Rewards.Count>0)briefScan=s.Rewards[0]+"  ·  "+LootHint(v.Market,s.Rewards[0]);
   else if(s.Prefix!="")briefScan="符文序列　"+s.Prefix;
   if(s.FoundRunes.Count+s.Rewards.Count==0)return;
   var area=new WrapPanel();
   Action<string,Action,string> option=(name,handler,hint)=>{
    var b=Btn(name,handler,White,Teal);b.ToolTip=hint;b.Padding=new Thickness(8,4,8,4);b.FontSize=12;area.Children.Add(Gap(b,2,0,4));
   };
   foreach(var r in s.FoundRunes){
    string x=r;option((picked.Contains(x)?"已继承 ":"记继承 ")+x,()=>{
     if(picked.Add(x)){InheritanceChanged();if(page==2)SetTab(2);Say(x+" 已标记，路线需要重新验算。");}
     else Say("已记录该继承，同名不重复加分。");
     Clear(scanSummary);ApplyChoicesAgain(s);
    },"只在确认获得后标记。");
   }
   foreach(string name in s.Rewards){
    string x=name;option("估价 "+x,()=>OfferLoot(x,1),LootHint(v.Market,x));
   }
   scanSummary.Children.Add(Gap(new ScrollViewer{Content=area,MaxHeight=68,VerticalScrollBarVisibility=ScrollBarVisibility.Auto},4));
  }
  void ApplyChoicesAgain(SailingScan s){if(s.Risk!="")scanSummary.Children.Add(T(s.Risk,13,Orange,true));ShowChoices(s);}
 }
}

using System;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Runtime.InteropServices;

namespace Soundings {
 internal sealed partial class Desk {
  const int ScoutHot=0x635;
  bool matching;
  int scoutGeneration;
  string scoutNote="";
  DateTime noticeEnd;
  void Hint(string message){
   scoutNote=message;noticeEnd=DateTime.UtcNow.AddSeconds(6);
   ScoutStatus(message);renderToken=null;MiniUpdate();
  }
  void StopScout(){
   scoutGeneration++;noticeEnd=DateTime.MinValue;
   if(waiting){CancelIslandDelay();ScoutStatus("已取消倒计时，未读取画面。");}
   else if(matching&&!closed)ScoutStatus("画面已更换，取消上一次识别。");
   scoutNote="";CancelMarkers();
  }
  static BitmapSource GameShot(out ViewRect frame,IntPtr owner=default(IntPtr),IntPtr overlay=default(IntPtr)){
   using(var b=GameView.Once(true,out frame,owner,overlay)){
    var rect=new System.Drawing.Rectangle(0,0,b.Width,b.Height);
    var pixels=b.LockBits(rect,System.Drawing.Imaging.ImageLockMode.ReadOnly,System.Drawing.Imaging.PixelFormat.Format32bppArgb);
    try{
     var data=BitmapSource.Create(b.Width,b.Height,96,96,PixelFormats.Bgr32,null,pixels.Scan0,pixels.Stride*b.Height,pixels.Stride);
     data.Freeze();return data;
    }finally{b.UnlockBits(pixels);}
   }
  }
  // The original single-scan path stays separate from continuous follow.
  void ScoutGame(int action){
   try{
    marks=false;HideForPhoto();
    ViewRect rect;var pic=GameShot(out rect);
    if(sheet.Nav!=null&&sheet.Frame!=null&&!sheet.Frame.Compatible(rect)){Hint("窗口尺寸发生变化。请清空旧地图重新读图。");return;}
    Scout(pic,rect,action);
   }catch(InvalidOperationException e){Hint(e.Message);}
    catch{Hint("本次无法读取游戏窗口，请使用无边框或窗口模式。");}
  }
  void ScoutStored(){
   if(computing||matching||waiting){Say("请等上次读图结束。");return;}
   requestName="识别截图";
   if(sheet.Photo==null){Say("游戏里按 F7，或先粘贴一张展开 Tab 地图的截图。");return;}
   if((sheet.Pins.Count!=0||sheet.Origin.HasValue)&&!CanReplace())return;
   Scout(sheet.Photo,sheet.Preview?sheet.Frame:null,0);
  }
  void UsePosition(){
   if(matching||waiting||computing||scanning||sheet.PreviewScan==null)return;
   if((sheet.Pins.Count!=0||sheet.Origin.HasValue)&&!CanReplace())return;
   requestName="按站位估算";
   Scout(sheet.Photo,sheet.Frame,0,sheet.PreviewScan);
  }
  async void Scout(BitmapSource src,ViewRect rect,int action,IslandScan confirmed=null){
   if(matching)return;
   bool live=rect!=null;
   var previous=live&&sheet.Frame!=null&&confirmed==null?sheet.Nav:null;
   int placed=sheet.Placed;
   int ticket=++scoutGeneration,rev=++editRevision;
   var prior=sheet;
   matching=true;CancelMarkers();
   ScoutStatus("已读 "+src.PixelWidth+" × "+src.PixelHeight+(previous==null?"，正在找图标和引爆器…":"，正在比对图标和地形…"));
   try{
    string issue="";
    AtlasSheet fresh=null;ScoutState next=null;
    var found=await Task.Run(()=>{
     var read=confirmed??IslandScan.Inspect(src);
     if(previous==null)fresh=read.Start(rect,15,0,0,out issue,confirmed!=null);
     else if(read.Icons.Count<4)issue="未看清 Tab 地图，已隐藏标记。保持原缩放，按 F7 重试。";
     else{
      next=previous.Follow(read,out issue);
      if(previous.CanRefine(next,placed,action)){
       string why;
       var refined=read.Start(rect,previous.Count,0,0,out why);
       if(refined!=null&&refined.Ready){
        fresh=refined;
        if(fresh.Nav.Initial==0)fresh.Nav.Initial=previous.Initial;
       }
      }
     }
     return read;
    });
    if(closed||ticket!=scoutGeneration)return;
    if(rev!=editRevision||prior!=sheet||placed!=sheet.Placed){ScoutStatus("布点已改动，没有覆盖新内容。");return;}
    bool showInGame=live&&rect.Compatible(GameView.Active());
    if(issue!=""){
     if(!live&&found.Rx>0&&found.Targets<3)issue="识别到绿色预览圈，半轴约 "+Math.Round(found.Rx)+" × "+Math.Round(found.Ry)+" px。布点请使用 Tab 地图。";
     // A failed first plan is a preview only. It must not lock the next F7 into Follow.
     if(previous==null){
      if(live)KeepPreview(src,rect,found);
      else{sheet.PreviewScan=found;SetTab(4);}
     }
     string msg="已读 "+src.PixelWidth+"×"+src.PixelHeight+"。"+issue;
     if(showInGame)Hint(msg);else ScoutStatus(msg);
     return;
    }
    if(fresh!=null){
     if(live)RememberDraft();
     ReplaceChart(fresh,Following&&confirmed!=null);
     if(Following){
      follow.ResetAlignment();follow.Progress=new AutoProgress(fresh.Nav.Initial,fresh.Placed);
     }
    }else{
     sheet.Nav=next;
     if(!sheet.Ready){Hint("图标已对齐。修改参数后，请先点「计算落点」。");return;}
     sheet.Placed=next.Progress(sheet.Placed,sheet.Plan.Steps.Count,action);
     if(next.Initial==0&&found.Left>0&&found.Left+sheet.Placed<=30)
      next.Initial=found.Left+sheet.Placed;
     history.Clear();
     ChartUpdate();
    }
    var nav=sheet.Nav;
    shift=new Point(nav.Pan.X,nav.Pan.Y);
    if(!showInGame){
     string cue=sheet.Placed<sheet.Plan.Steps.Count?DirectionTo(CurrentGuide())+" · "+sheet.Next():sheet.Next();
     ScoutStatus(nav.OriginLabel+" · "+cue+(Following?"。切回游戏自动对齐。":live?"。切回游戏按 F7 对齐。":"。仅供副屏预览。"));return;
    }
    if(sheet.Placed>=sheet.Plan.Steps.Count){Hint("本条路线已完成。请在游戏内检查遗物词缀。");return;}
    if(found.Left>0&&nav.Initial>0&&nav.Initial-found.Left!=sheet.Placed){
     Hint("读到剩余 "+found.Left+" 颗，与计划不符。核实后按 Ctrl + Alt + 方向键调整。");return;
    }
    var target=CurrentGuide();
    if(target.X<10||target.Y<10||target.X>=sheet.W-10||target.Y>=sheet.H-10){
     Hint("目标在画面外。朝"+DirectionTo(target)+"移动后按 F7。");return;
    }
    marks=true;showUntil=DateTime.UtcNow.AddSeconds(9);
    noticeEnd=DateTime.MinValue;
    ScoutStatus(nav.OriginLabel+" · "+DirectionTo(target)+" · "+sheet.Next()+
     (nav.ByPosition&&sheet.Placed==0?"。首段已缩短，请核对游戏高亮。":"。移动后按 F7。"));
    UpdateMarkers();
   }catch{if(!closed&&ticket==scoutGeneration)Hint("没有可靠结果。请打开 Tab 地图，保持相同缩放重试。");}
   finally{matching=false;RefreshKeys();}
  }
  Point CurrentGuide(){
   var item=sheet.Plan.Steps[sheet.Placed];return new Point(item.X+shift.X,item.Y+shift.Y);
  }
  string DirectionTo(Point pos){
   Vector d=pos-new Point(sheet.W*.5,sheet.H*.5);
   if(d.Length<9)return "角色附近";
   int n=(int)Math.Round(Math.Atan2(d.Y,d.X)*4/Math.PI);
   return new[]{"右","右下","下","左下","左","左上","上","右上"}[(n+8)%8]+"方";
  }
  string ScoutInfo(){
   var s=sheet.Nav;
   if(s==null)return "";
   int total=s.First.Targets;
   return s.OriginLabel+" · "+total+" 个目标"+(total>24?"，优选 24 个":"")+"　·　"+
    (s.Last.Left>0?"余 "+s.Last.Left+" 颗":"按 "+s.Count+" 颗估算")+"　·　"+(s.Estimated?"距离为估计值":"已设定距离")+
    (s.Last.Rx>0?"　·　已见预览圈":"");
  }
  void MapCue(Canvas layer){
   var p=CurrentGuide();var s=sheet.Nav;
   var center=new Point(sheet.W*.5,sheet.H*.5);
   Vector d=p-center;
   if(d.Length>48){
    d.Normalize();var side=new Vector(-d.Y,d.X);
    Point end=center+d*38;
    Segment(layer,center+d*13,end,"#FFE5AA",3);
    Segment(layer,end,end-d*9+side*6,"#FFE5AA",3);
    Segment(layer,end,end-d*9-side*6,"#FFE5AA",3);
   }
   var label=Paper(T((s.ByPosition?"估算":"地图")+" · "+(sheet.Placed+1),13,"#93FDDB",true),"#DA0C2934",4);
   Canvas.SetLeft(label,Math.Min(layer.Width-95,Math.Max(3,p.X-33)));
   var space=showRange?Math.Max(32,ChartRadius+8):34;
   Canvas.SetTop(label,Math.Max(3,Math.Min(layer.Height-34,p.Y<space+34?p.Y+space:p.Y-space-29)));
   layer.Children.Add(label);
   Point aim;
   if(!s.Ground(p,out aim))return;
   // The Tab overlay and 3D terrain have different scales. Require two
   // agreeing motion samples and a visible preview ring before projecting.
   var scan=s.Last;var ring=new Point(scan.Cx,scan.Cy);
   var hint=DrawGroundRange(layer,aim,ring);
   var delta=aim-ring;
   if(delta.Length>12)Segment(layer,ring,aim,"#DAC6A6FF",2);
   Dot(layer,aim.X,aim.Y,12,"#32132B41","#E4B8FF",2);
   var tag=Paper(T(hint,12,"#FFE3FF",true),"#E524183E",5);
   Canvas.SetLeft(tag,Math.Max(3,Math.Min(layer.Width-167,aim.X+16)));
   Canvas.SetTop(tag,Math.Min(layer.Height-36,aim.Y+18));layer.Children.Add(tag);
  }
 }
}

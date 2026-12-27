using System;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media.Imaging;

namespace Soundings {
 // Run on the captured immutable image. This class never touches a window.
 internal sealed class FollowSample {
  internal IslandScan Scan;
  internal ScoutState Aligned;
  internal AtlasSheet Plan;
  internal string Issue="";
  internal bool Full;

  internal static FollowSample Read(BitmapSource image,ViewRect frame,ScoutState previous,
      int placed,ChargeReader digits,bool full){
   var sample=new FollowSample();
   IslandScan read=null;
   if(previous!=null&&!full&&MotionTrack.Try(previous.Last,image,out read)){
    read.Left=digits.Read(image);
    LocateRing(read);
    sample.Aligned=previous.Follow(read,out sample.Issue);
    if(sample.Aligned!=null){sample.Scan=read;return sample;}
   }
   sample.Full=true;
   sample.Issue="";
   read=new IslandScan{Image=image,Icons=MapVision.Find(image)};
   sample.Scan=read;
   read.Left=digits.Read(image);
   if(read.Icons.Count>=3)LocateRing(read);
   if(previous==null){
    sample.Plan=read.Start(frame,15,0,0,out sample.Issue);
    return sample;
   }
   sample.Aligned=previous.Follow(read,out sample.Issue);
   if(sample.Aligned==null){
    sample.Issue="等待 Tab 地图对齐，保持原缩放。已隐藏旧落点。";
   }else if(previous.CanRefine(sample.Aligned,placed,0)&&
            previous.Initial>0&&read.Left==previous.Initial){
    string reason;
    var better=read.Start(frame,previous.Count,0,0,out reason);
    if(better!=null&&better.Ready)sample.Plan=better;
   }
   return sample;
  }
  static void LocateRing(IslandScan scan){
   if(!BlastRing.Try(scan.Image,out scan.Cx,out scan.Cy,out scan.Rx,out scan.Ry))scan.Rx=scan.Ry=0;
  }
 }

 internal sealed class FollowRun {
  internal readonly ViewRect Frame;
  internal readonly ChargeReader Reader=new ChargeReader();
  internal AutoProgress Progress;
  internal DateTime Next,Rescan;
  internal volatile int Epoch;
  internal int MissingCount;
  internal bool Paused,Lost;
  internal string LastNote="";
  internal FollowRun(ViewRect frame){Frame=frame;}
  internal void ResetAlignment(){
   Epoch++;Next=Rescan=DateTime.MinValue;
   if(Progress!=null)Progress.Observe(0,30);
  }
 }

 internal sealed partial class Desk {
  // Opt-in is deliberately session-local. Launching the program, switching
  // tabs, and merely bringing the game to the front cannot start a session.
  bool followMode,followBusy;
  volatile FollowRun follow;
  Button modeButton;
  TextBlock modeWarning;
  Action refreshPose;
  bool Following {get{return follow!=null;}}
  void ToggleFollowMode(){
   if(Following)EndFollow("跟随已停止。");
   followMode=!followMode;
   if(waiting)CancelIslandDelay();
   requestName="布点";
   ScoutStatus(followMode?"已选跟随模式，尚未读屏。游戏里按 F7 开始，再按停止。":"已选单次模式，每次操作只读一帧。");
   RefreshKeys();
  }
  void EndFollow(string reason){
   if(!Following)return;
   follow.ResetAlignment();follow=null;noticeEnd=DateTime.MinValue;scoutNote="";
   CancelMarkers();
   if(!closed){
    requestName="跟随";
    ScoutStatus(reason);RefreshKeys();
    if(page==4&&refreshPose!=null)refreshPose();
   }
  }
  void StartFollow(){
   var frame=GameView.Active();
   if(frame==null){ScoutStatus("请切回游戏再开启。");return;}
   if(sheet.Frame!=null&&sheet.Nav!=null&&!sheet.Frame.Compatible(frame)){
    ScoutStatus("游戏窗口已变化，清空上张地图后再开始。");return;
   }
   if(sheet.Nav!=null&&sheet.Frame!=null&&!sheet.Ready){ScoutStatus("请先计算修改后的路线或清空再扫。");return;}
   if(sheet.Frame!=null&&sheet.Nav!=null&&sheet.Ready&&sheet.Placed>=sheet.Plan.Steps.Count){
    ScoutStatus("路线已结束。请清空后再扫，或回退一颗。");return;
   }
   follow=new FollowRun(frame);
   if(sheet.Nav!=null&&sheet.Frame!=null)
    follow.Progress=new AutoProgress(sheet.Nav.Initial,sheet.Placed);
   requestName="镜头跟随";
   HideForPhoto();CancelMarkers();
   ScoutStatus("已开启。请保持 Tab 地图展开，F7 停止。");
   if(!testing)FollowTick();
  }
  void FollowNote(FollowRun run,string note,bool hide){
   if(run!=follow)return;
   if(hide){
    marks=false;run.Lost=true;
    if(run.Progress!=null&&!run.Progress.Mismatch)run.Progress.Observe(0,30);
    if(!run.Paused){scoutNote=note;noticeEnd=DateTime.UtcNow.AddSeconds(3);}
   }
   if(run.LastNote!=note){
    run.LastNote=note;requestName="镜头跟随";ScoutStatus(note);
    if(page==4&&refreshPose!=null)refreshPose();
   }
   if(hide)MiniUpdate();
  }
  void PauseFollow(FollowRun run){
   if(run!=follow||run.Paused)return;
   run.Paused=true;run.ResetAlignment();
   noticeEnd=DateTime.MinValue;CancelMarkers();
   FollowNote(run,"已暂停读屏。切回原游戏窗口后自动对齐。",true);
  }
  // Called from the existing foreground observer. One in-flight frame at
  // most. No queued captures. Stop, refocus, edits and zone changes invalidate work.
  async void FollowTick(){
   var run=follow;
   if(run==null||closed||v.Offline||testing)return;
   var active=GameView.Active();
   if(active==null){PauseFollow(run);return;}
   if(!run.Frame.Compatible(active)){EndFollow("窗口或分辨率已改变，跟随已停止。请清空后重新扫岛。");return;}
   if(run.Paused){run.Paused=false;run.ResetAlignment();RefreshKeys();}
   if(followBusy||scanning||matching||computing||waiting||DateTime.UtcNow<run.Next)return;
   int epoch=run.Epoch,rev=editRevision,placed=sheet.Placed;
   var prior=sheet;
   var previous=sheet.Frame!=null?sheet.Nav:null;
   if(previous!=null&&!sheet.Ready){EndFollow("路线有修改，请先重新计算。");return;}
   bool full=DateTime.UtcNow>=run.Rescan||run.Lost;
   var overlay=miniWindow==null?IntPtr.Zero:new WindowInteropHelper(miniWindow).Handle;
   followBusy=true;
   try{
    var result=await Task.Run(()=>{
     if(run!=follow||run.Epoch!=epoch)return null;
     ViewRect frame;
     var pic=GameShot(out frame,run.Frame.Handle,overlay);
     if(run!=follow||run.Epoch!=epoch||!run.Frame.Compatible(frame))return null;
     return FollowSample.Read(pic,frame,previous,placed,run.Reader,full);
    });
    if(closed||follow!=run||epoch!=run.Epoch||v.Offline||prior!=sheet||rev!=editRevision||
       placed!=sheet.Placed||scanning||result==null)return;
    if(!run.Frame.Compatible(GameView.Active())){PauseFollow(run);return;}
    if(result.Full)run.Rescan=DateTime.UtcNow.AddMilliseconds(1450);
    ApplyFollow(run,result);
   }catch(InvalidOperationException ex){
    if(follow==run&&epoch==run.Epoch)WaitForMap(run,ex.Message.Length<96?ex.Message:"暂时无法读图，正在重试。");
   }catch{
    if(follow==run&&epoch==run.Epoch)WaitForMap(run,"暂时无法对齐，保持 Tab 地图展开，正在重试。");
   }finally{followBusy=false;}
  }
  void WaitForMap(FollowRun run,string issue){
   run.Next=DateTime.UtcNow.AddMilliseconds(540);
   FollowNote(run,issue,true);
  }
  void ApplyFollow(FollowRun run,FollowSample item){
   if(run!=follow||closed||v.Offline)return;
   var scan=item.Scan;
   if(item.Issue!=""||item.Plan==null&&item.Aligned==null){
    if(sheet.Nav==null||sheet.Frame==null){
     if(!sheet.Preview||sheet.PreviewScan==null||
        (!sheet.PreviewScan.HasLayout(true)&&scan.HasLayout(true))){
      KeepPreview(scan.Image,run.Frame,scan,true);
     }
    }
    WaitForMap(run,item.Issue!=""?item.Issue:"等待居中的 Tab 地图。");return;
   }
   bool first=item.Plan!=null;
   int before=sheet.Placed;
   bool countChanged=sheet.Nav==null||sheet.Nav.Last.Left!=scan.Left;
   if(first){
    RememberDraft();ReplaceChart(item.Plan,true);
    run.Progress=new AutoProgress(sheet.Nav.Initial,sheet.Placed);
    run.MissingCount=0;
   }else{
    sheet.Nav=item.Aligned;
    if(run.Progress==null)run.Progress=new AutoProgress(sheet.Nav.Initial,sheet.Placed);
    if(run.Progress.Placed!=sheet.Placed)run.Progress.Confirm(sheet.Placed);
    sheet.Placed=run.Progress.Observe(scan.Left,sheet.Plan.Steps.Count);
    sheet.Nav.Initial=run.Progress.Initial;
   }
   run.MissingCount=scan.Left>0?0:Math.Min(100,run.MissingCount+1);
   bool wasLost=run.Lost;
   run.Lost=false;
   var nav=sheet.Nav;shift=new Point(nav.Pan.X,nav.Pan.Y);
   if(sheet.Placed>=sheet.Plan.Steps.Count){
    EndFollow("路线已完成，已停止跟随。请核实游戏内遗物词缀。");ChartUpdate();return;
   }
   if(run.Progress.Mismatch){
    FollowNote(run,"炸药数与进度不符，已隐藏落点。用 Ctrl + Alt + ← / → 校正。",true);
    run.Next=DateTime.UtcNow.AddMilliseconds(280);return;
   }
   var target=CurrentGuide();
   string direction=DirectionTo(target);
   if(target.X<10||target.Y<10||target.X>=sheet.W-10||target.Y>=sheet.H-10){
    marks=false;scoutNote="下一颗在"+direction+"画面外。继续移动，自动对齐。";
    noticeEnd=DateTime.UtcNow.AddSeconds(3);FollowNote(run,scoutNote,false);
   }else{
    noticeEnd=DateTime.MinValue;marks=true;showUntil=DateTime.UtcNow.AddMilliseconds(950);
    FollowNote(run,nav.OriginLabel+" · "+direction+" · "+sheet.Next()+
     (run.MissingCount>=5?"。炸药数不可见，进度待确认。":"。"),false);
   }
   if(first||before!=sheet.Placed||wasLost||countChanged)ChartUpdate();
   else{
    if(page==4&&refreshPose!=null)refreshPose();
    MiniUpdate();
   }
  }
  void CorrectFollow(int delta){
   if(!Following||sheet.Nav==null||!sheet.Ready)return;
   var run=follow;run.ResetAlignment();
   sheet.Placed=Math.Max(0,Math.Min(sheet.Plan.Steps.Count,sheet.Placed+delta));
   if(run.Progress==null)run.Progress=new AutoProgress(sheet.Nav.Initial,sheet.Placed);
   run.Progress.Confirm(sheet.Placed);
   CancelMarkers();
   if(sheet.Placed>=sheet.Plan.Steps.Count)EndFollow("已确认最后一颗，跟随已停止。");
   else FollowNote(run,"已校正到第 "+(sheet.Placed+1)+" 颗，等待重新对齐。",true);
   ChartUpdate();
  }
 }
}

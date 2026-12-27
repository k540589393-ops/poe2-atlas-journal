using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using System.Threading.Tasks;

namespace Soundings {
 internal sealed partial class Desk {
  const int AlternateHot=ScoutHot+1;
  const string AlternativeKey="Ctrl + Alt + 7";
  TextBlock bindingText,resultText;
  Button delayedButton;
  AtlasSheet savedMap;
  string receipt="",requestName="扫岛";
  int f7Error,waitingGeneration;
  bool waiting;
  DateTime tryAgain;
  DispatcherTimer focusWatch;
  Border ScanCard(){
   bindingText=T("",14,"#A8E7CC",true);
   resultText=T("",13,White);resultText.MinHeight=21;
   delayedButton=Small("3 秒扫岛",StartIslandDelay,89,"#A8E7CC",Navy);
   delayedButton.ToolTip="倒计时后按所选模式读图。点击取消或停止跟随。";
   modeButton=Small("切到跟随",ToggleFollowMode,84,"#31565B",White);
   modeButton.ToolTip="切换单次读图和镜头跟随。选择后需按 F7 或点击倒计时才能启动。";
   modeWarning=T("",12,"#FFDA94",true);
   RefreshKeys();
   return Paper(Stack(Row(bindingText,modeButton,delayedButton),Gap(modeWarning,4),Gap(resultText,4)),Navy,11);
  }
  string BindingSummary(){
   if(v.Offline)return "已暂停　·　点上方「开启」";
   if(Following)return follow.Paused?"已暂停 · 切回游戏恢复":(follow.Lost?"寻找地图":"跟随中")+(registered.Contains(ScoutHot)?" · F7 停止":" · 右侧停止");
   if(followMode)return v.Hotkey==3?"跟随待启动 · 点右侧按钮":triedBind&&!registered.Contains(ScoutHot)?"跟随待启动 · 点右侧按钮":"跟随待启动 · F7 开始";
   if(v.Hotkey==3)return "仅用按钮　·　请点右侧扫岛";
   if(!triedBind)return "切回游戏后启用 F7　·　Tab 地图";
   bool first=registered.Contains(ScoutHot),second=registered.Contains(AlternateHot);
   if(first)return second?"F7 已就绪　·　备用 "+AlternativeKey:"F7 已就绪　·　自动布点";
   return "F7 未注册 ("+f7Error+")　"+(second?"请用 "+AlternativeKey:"请用右侧按钮");
  }
  void RefreshKeys(){
   if(page!=4||bindingText==null)return;
   string line=BindingSummary();
   if(bindingText.Text!=line)bindingText.Text=line;
   string note=receipt.Length==0?"首颗前贴近引爆器，展开居中的 Tab 地图，按 F7。图标被挡时会按站位估算。":receipt;
   if(resultText.Text!=note)resultText.Text=note;
   string mode=followMode?"切回单次":"切到跟随";
   if(modeButton.Content as string!=mode){
    modeButton.Content=mode;modeButton.Background=B(followMode?"#FFDA94":"#31565B");modeButton.Foreground=B(followMode?Navy:White);
   }
   modeButton.IsEnabled=!v.Offline&&!scanning&&!matching;
   string warning=followMode?"连续读取前台游戏画面，有账号风险。GGG 要求每次手动按键仅读一帧。":"单次读图 · 可切到跟随模式，连续读屏有账号风险。";
   if(modeWarning.Text!=warning)modeWarning.Text=warning;
   string caption=Following?"停止跟随":waiting?"取消扫岛":followMode?"3 秒开始":"3 秒扫岛";
   if(delayedButton.Content as string!=caption)delayedButton.Content=caption;
   delayedButton.IsEnabled=Following||!v.Offline&&!scanning&&!matching&&!computing;
  }
  void ScoutStatus(string message){
   receipt=DateTime.Now.ToString("HH:mm:ss")+"　"+requestName+"　"+message;
   RefreshKeys();Say(receipt);
  }
  // No frame is requested unless the user has started a follow session.
  void CheckFocus(){
   if(testing||closed||source==null||v.Offline)return;
   IntPtr h;
   if(v.Hotkey!=3&&GameView.Front(out h)){
    BindExtras();
    if(!bound){
     bound=RegisterHotKey(source.Handle,ScanId,v.Hotkey==2?0x4002u:0x4000u,v.Hotkey==1?0x78u:0x77u);
     conflict=!bound;
    }
   }else if(triedBind||bound)Unbind();
   if(Following)FollowTick();
   RefreshKeys();
  }
  void CancelIslandDelay(){
   waitingGeneration++;waiting=false;RefreshKeys();
  }
  async void StartIslandDelay(){
   if(Following){EndFollow("已停止跟随，路线保留。");return;}
   if(waiting){CancelIslandDelay();ScoutStatus("已取消，未读取画面。");return;}
   if(matching||scanning||computing){ScoutStatus("上一项仍在处理，请稍等。");return;}
   if(v.Offline){ScoutStatus("已暂停，请先开启。");return;}
   int id=++waitingGeneration;
   waiting=true;requestName="延时扫岛";
   if(page!=4)SetTab(4);
   for(int i=3;i>0;i--){
    ScoutStatus(i+" 秒后扫岛，请切回游戏并展开 Tab 地图。");
    await Task.Delay(1000);
    if(id!=waitingGeneration||closed||v.Offline)return;
   }
   waiting=false;RefreshKeys();
   BeginScout(0,"延时扫岛");
  }
  void BeginScout(int action,string label){
   if(closed)return;
   if(Following){
    if(action==0)EndFollow("已停止跟随，路线保留。");
    else CorrectFollow(action);
    return;
   }
   if(waiting)CancelIslandDelay();
   if(scanning||matching||computing){ScoutStatus("正在处理上次请求，请稍候。");return;}
   requestName=label;
   if(v.Offline){ScoutStatus("已暂停。");return;}
   IntPtr h;
   if(!GameView.Front(out h)){
    ScoutStatus("游戏不在前台，未读图。切回游戏后再试。");
    return;
   }
   if(followMode&&action==0){StartFollow();return;}
   ScoutStatus("收到请求，正在读取游戏窗口…");
   ScoutGame(action);
  }
  void RememberDraft(){
   if(sheet.Demo||sheet.Nav!=null&&sheet.Frame!=null||sheet.Preview)return;
   if(sheet.Photo==null&&!sheet.Origin.HasValue&&sheet.Pins.Count==0)return;
   savedMap=sheet.Copy();savedMap.Frame=null;
  }
  void RestoreDraft(){
   if(savedMap==null||!CanReplace())return;
   var draft=savedMap;savedMap=null;ReplaceChart(draft);
   ScoutStatus("已恢复副屏草图。游戏定位需重新读图。");
  }
  // Separate a failed scan from an actual plan. This preview is replaced by
  // the next request and must never be used as a stale in-game anchor.
  void KeepPreview(System.Windows.Media.Imaging.BitmapSource src,ViewRect rect,IslandScan scan=null,bool retainFollow=false){
   if(sheet.Nav!=null&&sheet.Frame!=null)return;
   RememberDraft();
   ReplaceChart(new AtlasSheet{W=src.PixelWidth,H=src.PixelHeight,Photo=src,Preview=true,Frame=rect,Source="本次读图",PreviewScan=scan},retainFollow);
  }
 }
}

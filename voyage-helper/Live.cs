using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Threading;

namespace Soundings {
 internal sealed partial class Desk {
  [DllImport("user32.dll",SetLastError=true)] static extern bool RegisterHotKey(IntPtr hwnd,int id,uint mods,uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hwnd,int id);
  const int ScanId=0x61D, HotMessage=0x0312;
  static readonly string[] KeyNames={"F8","F9","Ctrl + F8","仅用按钮"};
  DispatcherTimer pulse;
  HwndSource source;
  GameLog log;
  LogState zone;
  bool reading,scanning,bound,closed,conflict;
  DateTime nextPoll,notBefore;
  DateTime finishedStart,finishedEnd;
  string finishedName;
  int generation,scanNumber;
  Action refreshSea,refreshBook;
  TextBlock linkMark,place,elapsed,context;
  StackPanel scanSummary;
  Button switchLive,scanOnce;
  void SetUpLive(){
   if(v.Hotkey<0||v.Hotkey>=KeyNames.Length)v.Hotkey=0;
   var host=(StackPanel)w.FindName("Live");
   linkMark=T("",12,Teal,true);linkMark.Width=75;
   place=T("",15,Navy,true);place.TextWrapping=TextWrapping.NoWrap;place.TextTrimming=TextTrimming.CharacterEllipsis;
   elapsed=T("",14,Teal,true);elapsed.Width=68;
   switchLive=Small("",ToggleLive,53,"#CFE4D9",Teal);
   scanOnce=Small("读流言",()=>Capture(true),83,Teal,White);
   scanOnce.ToolTip="点一次后，3 秒内切回游戏悬停。只读取鼠标附近一次。";
   var setup=Small("设置",()=>SetTab(6),45,"#E4F0EA",Grey);
   host.Children.Add(Row(linkMark,place,elapsed,switchLive,scanOnce,setup));
   context=T("",12,Grey);host.Children.Add(Gap(context,3));
   scanSummary=new StackPanel();host.Children.Add(scanSummary);
   pulse=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(480)};
   pulse.Tick+=(s,e)=>Tick();
   RenderLive();
   if(testing)return;
   focusWatch=new DispatcherTimer(DispatcherPriority.Input){Interval=TimeSpan.FromMilliseconds(150)};
   focusWatch.Tick+=(s,e)=>CheckFocus();
   w.SourceInitialized+=(s,e)=>{
    source=HwndSource.FromHwnd(new WindowInteropHelper(w).Handle);source.AddHook(OnKey);
    focusWatch.Start();CheckFocus();pulse.Start();Tick();
   };
  }
  void ToggleLive(){
   v.Offline=!v.Offline;ResetConnection();Save();
   if(page==6)SetTab(6);
   Say(v.Offline?"日志、跟随与快捷键已暂停。":"已开启本机区域日志。镜头跟随需手动启动。");
  }
  void ResetConnection(){
   generation++;Unbind();ForgetScan();DetachFrame();zone=null;log=null;finishedName=null;conflict=false;
   nextPoll=DateTime.MinValue;RenderLive();
   if(page==3&&refreshBook!=null)refreshBook();
   Tick();
  }
  void StopLive(){
   closed=true;EndFollow("");generation++;scanNumber++;pulse.Stop();if(focusWatch!=null)focusWatch.Stop();Unbind();
   if(source!=null&&!source.IsDisposed)source.RemoveHook(OnKey);
  }
  void Unbind(){
   ReleaseExtras();
   if(bound&&source!=null&&!source.IsDisposed)UnregisterHotKey(source.Handle,ScanId);
   bound=false;
  }
  IntPtr OnKey(IntPtr hwnd,int msg,IntPtr wParam,IntPtr lParam,ref bool handled){
   if(msg==HotMessage&&!v.Offline&&ExtraKey(wParam.ToInt32())){handled=true;return IntPtr.Zero;}
   if(msg==HotMessage&&wParam.ToInt32()==ScanId&&bound&&!v.Offline){
    handled=true;
    if(DateTime.UtcNow>=notBefore)Capture(false);
   }
   return IntPtr.Zero;
  }
  void Tick(){
   if(testing||closed||v.Offline)return;
   MiniUpdate();
   if(!reading&&DateTime.UtcNow>=nextPoll)Poll();
   RenderLive();
  }
  async void Poll(){
   reading=true;int token=generation;
   try{
    string path=v.LogPath;var reader=log;
    var result=await Task.Run(()=>{
     if(reader==null||String.IsNullOrEmpty(reader.FilePath))reader=new GameLog(path);
     return reader.Poll();
    });
    if(closed||token!=generation)return;
    log=reader;
    SetZone(result);
   }catch{
    if(!closed&&token==generation){log=null;SetZone(new LogState{Status="日志暂时不可读，可在设置中重新选择。"});}
   }finally{
    reading=false;
    if(token==generation)nextPoll=DateTime.UtcNow.AddSeconds(zone!=null&&zone.Connected?2:6);
   }
  }
  int ZoneIndex(){
   if(zone==null||String.IsNullOrEmpty(zone.Area))return -1;
   string area=Guide.Clean(zone.Area);
   return Array.FindIndex(Guide.Islands,row=>row[1]==area);
  }
  void SetZone(LogState next){
   if(Following&&next.Status!=null&&next.Status.StartsWith("正在载入"))DetachFrame();
   bool changed=zone!=null&&(next.IsNew||zone.Entered!=DateTime.MinValue)&&next.Entered!=DateTime.MinValue&&(next.Entered!=zone.Entered||next.Area!=zone.Area);
   if(changed){
    ForgetScan();DetachFrame();
    if(next.Expedition){picked.Clear();checkedSteps.Clear();InheritanceChanged();if(page==2||page==1)SetTab(page);}
   }
   var visit=next.Visits.LastOrDefault(x=>x.NextLoad>x.Entered);
   finishedName=visit==null?null:visit.Area;
   if(visit!=null){finishedStart=visit.Entered;finishedEnd=visit.NextLoad;}
   zone=next;RenderLive();
   if(page==3&&refreshBook!=null)refreshBook();
  }
  static string TimerText(TimeSpan span){
   if(span.TotalSeconds<0||span.TotalHours>6)return "—";
   return span.ToString(span.TotalHours>=1?@"h\:mm\:ss":@"mm\:ss");
  }
  void RenderLive(){
   bool ready=!v.Offline&&zone!=null&&zone.Connected;
   bool located=ready&&!String.IsNullOrEmpty(zone.Area)&&zone.Entered!=DateTime.MinValue;
   linkMark.Text=v.Offline?"○  已暂停":ready?"●  国服日志":"○  区域日志";
   linkMark.Foreground=B(ready?Teal:Grey);
   switchLive.Content=v.Offline?"开启":"暂停";
   scanOnce.IsEnabled=!v.Offline&&!scanning&&!matching&&!waiting;
   if(!scanning)scanOnce.Content="3 秒读词";
   RefreshKeys();
   place.Text=v.Offline?"手动模式":located?zone.Area+(zone.Level>0?"  ·  Lv. "+zone.Level:""):ready?"等待进图":"等待连接";
   place.ToolTip=located?"日志最近一次载入完成　"+zone.Entered.ToString("HH:mm:ss"):"取自国服 Client.txt，不判断是否已通关。";
   elapsed.Text=located?TimerText(DateTime.Now-zone.Entered):"";
   elapsed.ToolTip="最近一次载入后经过的时间，包括挂机与离线。";
   if(v.Offline){context.Text="已停止区域跟踪与游戏读图。原有记录保留。";return;}
   if(Following){context.Text=follow.Paused?"镜头跟随暂停 · 切回游戏后恢复":"镜头跟随已开启 · F7 或布点页停止 · 保持 Tab 地图居中";return;}
   if(!ready&&zone!=null){context.Text=(zone.Status??"未找到国服日志。")+"  读图可单独使用。";return;}
   int index=ZoneIndex();
   string mapKey=v.Hotkey==3?"3 秒扫岛":triedBind&&!registered.Contains(ScoutHot)?(registered.Contains(AlternateHot)?AlternativeKey:"3 秒扫岛"):"F7";
   string key=v.Hotkey==3?"点「3 秒扫岛」后切回游戏":conflict?"快捷键被占用，请在设置中改键":mapKey+" 识别 Tab 地图　·　"+KeyNames[v.Hotkey]+" 读流言或遗物";
   var lastIsland=ready?zone.Visits.LastOrDefault():null;
   var trail=lastIsland==null||lastIsland.Entered==zone.Entered?"":"上一站海岛  "+lastIsland.Area+"  ·  ";
   if(ready&&zone.Status.StartsWith("正在载入"))trail="正在换区，等待载入完成  ·  ";
   context.Text=index>=0?Guide.Islands[index][2]+"  ·  "+mapKey+" 布点":
    (ready&&zone.Expedition?Guide.Prep[Math.Min(3,v.Target)].Split('|')[2]+"  ·  ":trail)+key;
  }
  void ForgetScan(){
   scanNumber++;scanSummary.Children.Clear();briefScan="";
  }
  void Notice(string message,string tone=Teal){
   briefScan=message;MiniUpdate();
   Clear(scanSummary);scanSummary.Children.Add(Gap(T(message,13,tone,true),5));
  }
  async void Capture(bool countdown){
   if(v.Offline||closed||scanning||matching||waiting)return;
   int ticket=++scanNumber,region=v.Region,damage=v.Damage;
   scanning=true;scanOnce.IsEnabled=false;
   try{
    if(countdown){
     for(int i=3;i>0;i--){
      scanOnce.Content=i+" 秒";Notice("请切回游戏，鼠标停在小船的流言或遗物上。");
      await Task.Delay(1000);
      if(closed||ticket!=scanNumber)return;
     }
    }
    scanOnce.Content="识别中";Notice("正在本机识别鼠标附近的游戏文字…");
    // Capture synchronously at the key event, before a hover tooltip can change.
    HideForPhoto();
    using(var picture=GameView.Once()){
     var result=await Task.Run(()=>GameView.Interpret(picture,damage));
     if(!closed&&ticket==scanNumber&&region==v.Region&&damage==v.Damage)ApplyScan(result);
    }
   }catch(InvalidOperationException e){
    if(!closed&&ticket==scanNumber)Notice(e.Message.Length<95?e.Message:"识别未完成。请检查中文 OCR 或改用截图。",Orange);
   }catch{
    if(!closed&&ticket==scanNumber)Notice("读图失败。请尝试窗口化，或用 Win + Shift + S 框选后点「读截图」。",Orange);
   }finally{
    scanning=false;notBefore=DateTime.UtcNow.AddMilliseconds(160);
    if(!closed)RenderLive();
   }
  }
  void RedrawMatches(){
   Save();
   if(page==0&&refreshSea!=null)refreshSea();
   else if(page==1)SetTab(1);
  }
  void ApplyScan(SailingScan result){
   Clear(scanSummary);
   briefScan=result.Risk;
   var added=result.Matches.Distinct().Where(i=>!v.Seen.Contains(i)).ToList();
   var maybe=result.Possible.Distinct().Where(i=>!v.Seen.Contains(i)&&!added.Contains(i)).ToList();
   if(added.Count>3){maybe.InsertRange(0,added);added.Clear();}
   if(!String.IsNullOrWhiteSpace(result.Risk))
    scanSummary.Children.Add(Gap(T(result.Risk,13,Orange,true),6));
   if(added.Count>0){
    v.Seen.AddRange(added);last=added.Last();RedrawMatches();
    var undo=Small("撤销本次",()=>{
     foreach(int k in added)v.Seen.Remove(k);
     RedrawMatches();ForgetScan();Say("本次新增流言已移除。已存在的记录保持不变。");
    },70,White,Grey);
    string names=String.Join("、",added.Select(i=>Guide.Islands[i][1]));
    scanSummary.Children.Add(Gap(Row(T("新增 "+added.Count+"　"+names,14,Teal,true),undo),4));
   }else if(result.Matches.Count>0&&maybe.Count==0)
    scanSummary.Children.Add(Gap(T("已收录　"+String.Join("、",result.Matches.Select(i=>Guide.Islands[i][1]).Take(3))+"  ·  没有重复计数",13,Teal),4));
   if(maybe.Count>0){
    var confirm=new WrapPanel();confirm.Children.Add(Gap(T("待核对，点选才记入",12,Gold),6,0,5));
    foreach(int i in maybe.Take(4)){
     int k=i;var add=Small("＋"+Guide.Islands[k][1],null,78,White,Gold);
     add.ToolTip=Guide.Islands[k][0];
     add.Click+=(s,e)=>{if(!v.Seen.Contains(k)){v.Seen.Add(k);last=k;RedrawMatches();}add.Content="已记下";add.IsEnabled=false;};
     confirm.Children.Add(Gap(add,0,0,4));
    }
    scanSummary.Children.Add(Gap(confirm,4));
   }
   if(!String.IsNullOrWhiteSpace(result.Prefix)){
    var show=Small("查配方",()=>{prefix=result.Prefix;recipeQuery="";fullRecipeBook=true;SetTab(2);},70,White,Teal);
    scanSummary.Children.Add(Gap(Row(T("可核对的前缀　"+result.Prefix,13,Teal),show),4));
   }
   ShowChoices(result);
   if(scanSummary.Children.Count==0)Notice("没有读清流言、危险词或符文序列。请等提示框稳定再读，或框选文字。",Gold);
   else Say("只识别本次画面。请核对新增项，未提示风险也请复查词缀。");
  }
  Border VisitPanel(TextBox[] fields){
   var summary=T("",13,Grey);
   var stops=new StackPanel();
   var history=new Expander{Header="查看靠岸时间与路线",Content=stops,Foreground=B(Teal),FontSize=13};
   var title=T("",14,Navy,true);
   var use=Small("填入耗时",()=>{
    if(finishedName==null)return;
    if(!String.IsNullOrWhiteSpace(fields[6].Text)){Say("已填耗时，清空后再导入。");return;}
    fields[6].Text=Math.Max(1,(int)Math.Ceiling((finishedEnd-finishedStart).TotalMinutes)).ToString();
    if(fields[7].Text=="")fields[7].Text=finishedName+"  "+finishedStart.ToString("HH:mm")+" – "+finishedEnd.ToString("HH:mm");
    Say("已按两次载入间隔向上取整到分钟，包含离开和加载时间。请核对再记账。");
   },79);
   string recentKey=null;
   refreshBook=()=>{
    var visits=zone==null?new List<IslandVisit>():zone.Visits;
    string key=String.Join(",",visits.Select(x=>x.Entered.Ticks+"/"+x.NextLoad.Ticks+"/"+x.Area+"/"+x.Level));
    if(key==recentKey)return;
    recentKey=key;
    var names=zone!=null&&zone.Recent!=null?zone.Recent:new List<string>();
    title.Text=finishedName==null?"近期海岛  /  载入记录":"上次停留　"+finishedName+"  ·  "+TimerText(finishedEnd-finishedStart);
    use.IsEnabled=finishedName!=null;
    summary.Text=names.Count==0?"本机跟踪到离岛后，可填入刚才的停留时间。":
     "近 6 小时显示 "+names.Count+" 次海岛载入（含重进，最多 12 次）。耗时按到下次载入的间隔估算。";
    history.Visibility=names.Count==0?Visibility.Collapsed:Visibility.Visible;
    Clear(stops);
    foreach(var x in visits.AsEnumerable().Reverse()){
     var heading=T(x.Entered.ToString("HH:mm:ss")+"     "+x.Area+(x.Level>0?"   Lv. "+x.Level:""),13,Ink,true);
     var duration=T(x.NextLoad>x.Entered?TimerText(x.NextLoad-x.Entered):"未计时",13,Teal);duration.Width=73;
     var stop=Stack(Row(heading,duration));int idx=Array.FindIndex(Guide.Islands,it=>it[1]==Guide.Clean(x.Area));
     if(idx>=0)stop.Children.Add(Gap(T(Guide.Islands[idx][2],12,Grey),2));
     stops.Children.Add(Gap(Paper(stop,White,7),4));
    }
   };
   refreshBook();
   return Paper(Stack(Row(title,use),Gap(summary,4),Gap(history,6)),"#E4F0EA",10);
  }
  void LiveOptions(){
   Put(T("读取设置",20,Navy,true));
   var pickKey=Pick(KeyNames,v.Hotkey,i=>{v.Hotkey=i;Unbind();conflict=false;RenderLive();Save();});
   var txt=T("游戏内读图键",14,Navy,true);txt.Width=112;
   var choose=Small("选日志",()=>{
    var d=new Microsoft.Win32.OpenFileDialog{Title="选择国服游戏 logs 下的 Client.txt",Filter="游戏日志|Client.txt",CheckFileExists=true};
    if(d.ShowDialog(w)!=true)return;
    if(!String.Equals(Path.GetFileName(d.FileName),"Client.txt",StringComparison.OrdinalIgnoreCase)||d.FileName.StartsWith(@"\\")){
     Say("请选择本机游戏 logs 目录下的 Client.txt。");return;}
    v.LogPath=d.FileName;v.Offline=false;ResetConnection();Save();SetTab(6);
   },76);
   var auto=Small("自动找",()=>{v.LogPath=null;v.Offline=false;ResetConnection();Save();SetTab(6);},74);
   Put(Paper(Stack(Row(txt,pickKey,choose,auto),
    Gap(T((v.Offline?"已暂停  ·  ":"日志源  ·  ")+(v.LogPath??(log==null?null:log.FilePath)??"自动查找 WeGame 国服"),12,Grey)),
    Gap(T("只从 Client.txt 提取区域载入与等级。顶部计时从最近载入开始，含挂机时间。进岛和流言分开，重进不代表又开了一本日志。",13)),
    Gap(T("切回游戏，等鼠标附近显示流言或遗物后按一次。也可点「3 秒读词」再切回。识别完成前不要切换海区。暂停会同时解除快捷键和日志读取。",13)),
    Gap(T("按键只在游戏前台注册。只处理一次可见画面，不保存图片或原文，不上传。误识别可撤销。爆破路线页可指定主伤。",13)))));
  }
 }
}

using System;
using System.Threading;
using System.Windows;
using System.Windows.Markup;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Xml.Serialization;
using System.Windows.Interop;
using System.Runtime.InteropServices;
using System.Threading.Tasks;

namespace Soundings {
 internal sealed partial class Desk {
  const string Navy="#123B42",Teal="#0E7067",White="#FFFEFA",Grey="#596F70",Gold="#996021",Ink="#153438",Light="#E0EFE8",Orange="#9C422F";
  readonly Window w;
  readonly StackPanel body;
  readonly ScrollViewer viewport;
  readonly TextBlock status;
  readonly Button[] tabs=new Button[6];
  Voyage v=new Voyage{Target=1};
  int page;
  string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VoyageDesk");
  string file;
  bool testing,readonlyMode;
  static Brush B(string hex){var b=(SolidColorBrush)new BrushConverter().ConvertFromString(hex);b.Freeze();return b;}
  static TextBlock T(string text,double size=14,string fg=Ink,bool bold=false){
   return new TextBlock{Text=text,FontSize=size,Foreground=B(fg),TextWrapping=TextWrapping.Wrap,VerticalAlignment=VerticalAlignment.Center,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal};
  }
  static Button Btn(string text,Action click,string color=Light,string ink=Teal){
   var b=new Button{Content=text,Background=B(color),Foreground=B(ink),HorizontalContentAlignment=HorizontalAlignment.Center};
   if(click!=null)b.Click+=(s,e)=>click();
   return b;
  }
  static TextBox Box(string value="",string hint=""){
   return new TextBox{Text=value,ToolTip=hint,MinHeight=36,MaxLength=3000};
  }
  static ComboBox Pick(string[] labels,int index,Action<int> change){
   var c=new ComboBox{ItemsSource=labels,SelectedIndex=index,Height=36};
   c.SelectionChanged+=(s,e)=>{if(c.SelectedIndex>=0)change(c.SelectedIndex);};
   return c;
  }
  static StackPanel Stack(params UIElement[] items){
   var p=new StackPanel();foreach(var x in items)p.Children.Add(x);return p;
  }
  static TItem Gap<TItem>(TItem t,double top=9,double left=0,double right=0) where TItem:FrameworkElement{
   t.Margin=new Thickness(left,top,right,0);return t;
  }
  static Grid Row(params UIElement[] cells){
   var g=new Grid();
   for(int i=0;i<cells.Length;i++){
    var c=(FrameworkElement)cells[i];
    g.ColumnDefinitions.Add(new ColumnDefinition{Width=double.IsNaN(c.Width)?new GridLength(1,GridUnitType.Star):GridLength.Auto});
    if(i>0)c.Margin=new Thickness(c.Margin.Left+7,c.Margin.Top,c.Margin.Right,c.Margin.Bottom);
    Grid.SetColumn(c,i);g.Children.Add(c);
   }
   return g;
  }
  static Border Paper(UIElement child,string bg=White,int pad=13){
   return new Border{Child=child,CornerRadius=new CornerRadius(9),Background=B(bg),Padding=new Thickness(pad),BorderBrush=B(bg==White?"#D9E1DA":bg),BorderThickness=new Thickness(1)};
  }
  static void Clear(Panel a){a.Children.Clear();}
  static Button Small(string label,Action action,int width,string bg=Light,string fg=Teal){
   var b=Btn(label,action,bg,fg);b.Width=width;b.Padding=new Thickness(5,6,5,6);b.FontSize=13;return b;
  }
  void Put(UIElement x,int gap=11){body.Children.Add(Gap((FrameworkElement)x,body.Children.Count==0?0:gap));}
  void Say(string msg){status.Text=msg;}
  void Save(){
   if(testing||readonlyMode)return;
   try{
    Directory.CreateDirectory(root);string tmp=file+".new";
    using(var s=File.Create(tmp))new XmlSerializer(typeof(Voyage)).Serialize(s,v);
    if(File.Exists(file))File.Replace(tmp,file,file+".bak");else File.Move(tmp,file);
   }catch{Say("存档失败，请检查本机目录权限。");}
  }
  void Load(){
   if(testing||!File.Exists(file))return;
   try{
    using(var s=File.OpenRead(file))v=(Voyage)new XmlSerializer(typeof(Voyage)).Deserialize(s);
    v.Seen=v.Seen.Where(i=>i>=0&&i<20).Distinct().ToList();
    v.Log.RemoveAll(x=>x==null||x.Spent==null||x.Got==null||x.Got.Length!=3||x.Spent.Length!=3||x.Minutes<0||x.Minutes>1440);
    if(v.Target<0||v.Target>=Guide.Targets.Length)v.Target=1;
    if(v.Damage<0||v.Damage>5)v.Damage=0;
    if(v.Threshold<1||v.Threshold>10)v.Threshold=4;
    if(v.Reach<1||v.Reach>8192)v.Reach=180;
    if(v.BlastRadius<1||v.BlastRadius>8192)v.BlastRadius=65;
    if(v.Charges<1||v.Charges>30)v.Charges=8;
    if(v.Market==null)v.Market=new LootStore();
    if(v.Seas==null)v.Seas=new SeaPrefs();
    SeaRank.Normalize(v);
   }catch{readonlyMode=true;v=new Voyage();}
  }
  void SetTab(int i){
   page=i;Clear(body);viewport.ScrollToTop();
   viewport.VerticalScrollBarVisibility=i==4?ScrollBarVisibility.Visible:ScrollBarVisibility.Auto;
   refreshSea=null;refreshBook=null;refreshChart=null;refreshPose=null;
   for(int j=0;j<tabs.Length;j++){
    tabs[j].Foreground=B(j==i?White:Grey);tabs[j].Background=B(j==i?Teal:White);
   }
   Say("仅在本机处理　·　不向游戏发送按键");
   if(i==0)Sea();else if(i==1)Blast();else if(i==2)Recipes();else if(i==3)Book();else if(i==4)ChartPage();else if(i==5)LootPage();else Info();
   if(readonlyMode)Say("无法读取旧档，本次不覆盖存档。请检查本机 XML 或备份。");
  }
  Button Pin;
  void PinStyle(){
   w.Topmost=v.Pinned;
   Pin.Content=v.Pinned?"已置顶":"置顶";
   Pin.Foreground=B(v.Pinned?Ink:"#E0EEE9");Pin.Background=B(v.Pinned?"#F4CB8C":"#214752");
  }
  public Desk(bool test){
   testing=test;file=Path.Combine(root,"航海存档.xml");Load();
   using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Shell.xaml"))w=(Window)XamlReader.Load(stream);
   body=(StackPanel)w.FindName("Body");viewport=(ScrollViewer)w.FindName("Viewport");status=(TextBlock)w.FindName("Status");
   var mast=(Grid)w.FindName("Mast");var actions=(StackPanel)w.FindName("Actions");
   mast.MouseLeftButtonDown+=(s,e)=>{if(e.ClickCount==2){w.WindowState=w.WindowState==WindowState.Maximized?WindowState.Normal:WindowState.Maximized;}
     else if(e.ButtonState==MouseButtonState.Pressed)w.DragMove();};
   Pin=Small("置顶",()=>{v.Pinned=!v.Pinned;PinStyle();Save();},66);PinStyle();actions.Children.Add(Pin);
   var mini=Small("−",()=>w.WindowState=WindowState.Minimized,36,"#112F39","#D3EAE3");mini.FontSize=19;mini.ToolTip="最小化";
   var close=Small("×",()=>w.Close(),36,"#112F39","#D3EAE3");close.FontSize=19;close.ToolTip="关闭";
   actions.Children.Add(Gap(mini,0,4));actions.Children.Add(close);
   var bar=(UniformGrid)w.FindName("Tabs");string[] names={"海区流言","爆破准备","符文配方","航次账本","布点地图","奖励估价"};
   foreach(int index in new[]{0,1,4,2,5,3}){int k=index;tabs[k]=Btn(names[k],()=>SetTab(k));tabs[k].Padding=new Thickness(2,6,2,6);tabs[k].FontSize=13;tabs[k].Margin=new Thickness(2,8,2,8);tabs[k].FontWeight=FontWeights.SemiBold;bar.Children.Add(tabs[k]);}
   ((Button)w.FindName("Info")).Click+=(s,e)=>SetTab(6);
   w.PreviewKeyDown+=(s,e)=>{
    if(Keyboard.Modifiers==ModifierKeys.None&&e.Key==Key.F7&&v.Hotkey!=3){
     e.Handled=true;if(!e.IsRepeat)StartIslandDelay();return;
    }
    if(Keyboard.Modifiers==ModifierKeys.Control&&e.Key>=Key.D1&&e.Key<=Key.D6){SetTab(e.Key-Key.D1);e.Handled=true;}
    if(page==4&&Keyboard.Modifiers==ModifierKeys.Control&&e.Key==Key.V&&!(Keyboard.FocusedElement is TextBox)){PasteChart();e.Handled=true;}
   };
   var area=System.Windows.Forms.Screen.AllScreens.OrderBy(x=>x.Primary).First().WorkingArea;

   using(var graphics=System.Drawing.Graphics.FromHwnd(IntPtr.Zero)){
    double scale=graphics.DpiX/96.0;
    w.Height=Math.Min(w.Height,area.Height/scale-68);
    w.Width=Math.Min(w.Width,area.Width/scale-32);
    w.Left=area.Left/scale+Math.Max(10,(area.Width/scale-w.Width)/2);
    w.Top=area.Top/scale+Math.Max(10,Math.Min(96,(area.Height/scale-w.Height)/2));
   }
   SetUpLive();SetUpMini(actions);
   w.Closed+=(s,e)=>{StopLive();CloseMini();Save();};SetTab(0);
  }
  void Info(){
   LiveOptions();
   Put(Paper(Stack(T("落点范围  ·  默认显示",15,Teal,true),
    Gap(T("黄虚线是本颗的连距上限，蓝色区是建议放置爆心的位置，绿圈是推荐位置的爆炸范围。蓝区会兼顾当前目标、下一段连线和已标出的禁炸点。",13)),
    Gap(T("连距从引爆器或上一颗的计划位置起算。紫色虚线仅在地面对齐可信时出现，表示投影估计。游戏地形与实际放置位置会影响结果，请核对游戏高亮。",13)))));
   Put(Paper(Stack(T("镜头跟随  ·  默认关闭",15,Teal,true),
    Gap(T("连续读屏存在账号风险。GGG 的工具规则只允许每次手动按键读取一帧，国服未确认许可。建议使用单次模式。",13,Orange,true)),
    Gap(T("在「布点地图」选择「切到跟随」后，F7 启动或停止。切出游戏自动暂停，返回原窗口恢复。启用期间请保持 Tab 地图展开、居中且缩放不变。切图或程序退出会停止跟随。",13)),
    Gap(T("连读两次确认余量少一颗才自动前进。数字被挡时保持原进度，Ctrl + Alt + → 确认已放，← 回退。只显示建议，需要自己放置。",13)))));
   Put(Paper(Stack(T("F7   单次识别远征图标",15,Teal,true),
    Gap(T("备用键 Ctrl + Alt + 7。也可点「布点地图」里的「3 秒扫岛」再切回游戏。顶部的「3 秒读词」仅识别流言和遗物。每次结果显示在布点页上方。",13)),
    Gap(T("在引爆器旁，从第一颗开始。展开居中的 Tab 地图，按 F7 读取一帧并计算。保持地图缩放，移动后再按 F7。每次显示 9 秒，Ctrl + Alt + G 提前隐藏。",13)),
    Gap(T("引爆器被挡时，助手会根据角色站位估算，首段连距缩短 25%。若只显示了青圈，请确认截图时角色紧挨引爆器，再点「按站位估算」。",13)),
    Gap(T("绿点在地图上，黄箭头指方向。连续两段平移比例一致并识别到绿色爆炸圈时，附近才显示紫色地面估计。请对照游戏高亮。",13)),
    Gap(T("放好后按 F7。读到余数减 1 会前进，未读到可按 Ctrl + Alt + → 确认，← 回退。地图范围为估算，默认余数未知时按 15 颗规划，可修改。",13)),
    Gap(T("只处理明确按键请求的可见画面。新区域清除自动路线，无法对齐就停止提示。",12,Grey)))));
   Put(Paper(Stack(T("手动布点",15,Teal,true),
    Gap(T("1　保持游戏画面不动，Ctrl + Alt + M 截取一次游戏窗口。游戏窗口需完整可见。旧底图不会自动覆盖。",13)),
    Gap(T("2　副屏点起点、残片和宝箱，拖动字母修正位置。先按游戏实际连距和半径校准，再点「计算落点」。",13)),
    Gap(T("3　切回游戏，Ctrl + Alt + G 显示 15 秒。绿色准星为当前落点，圆圈是估算范围。Ctrl + Alt + → 前进，← 回退。",13)),
    Gap(T("4　视角平移后把鼠标放在起点或上一颗炸药中心，按 Ctrl + Alt + J 重新对齐。若缩放、切图或地形不符请重新截图。快捷键不代替游戏动作。",13)),
    Gap(T("地图图片只在内存里处理。启用悬浮可看文字，数字落点需按键开启。仅按钮模式不注册快捷键。",12,Grey)))));
   Put(T("使用与来源",20,Navy,true));
   Put(Paper(Stack(T("先选刷法，再记录同一艘船的流言",15,Teal,true),
    Gap(T("按 Win + Shift + S 框选游戏里的流言，回到这里点「读截图」。只在点击后读取一次剪贴板图片，调用 Windows 本地中文 OCR。只匹配完整流言或岛名，识别不准时用手选补齐。",14)),
    Gap(T("四艘船分别记录流言和偏好分。Ctrl + 1 至 4 依次是流言、准备、配方、账本，Ctrl + 5 是地图，Ctrl + 6 是估价。",14)),
    Gap(T("本机存档  ·  "+file,12,Grey)))));
   Put(T("资料核对  /  点击在浏览器中打开",14,Grey,true));
   string[][] links={new[]{"GGG · 开发者工具与覆盖层规则","https://www.pathofexile.com/developer/docs"},
    new[]{"国服 · 20 条岛上流言","https://poe2db.tw/cn/Island_Rumours"},
    new[]{"国服 · 先祖秘藏机制","https://poe2db.tw/cn/Expedition"},
    new[]{"国服 · 符文组合与等级","https://poe2db.tw/cn/Runeshape_Combinations"},
    new[]{"海岛刷法 · 叛逃的黑武僧 / 游民星空","https://www.gamersky.com/handbook/202612/2278227.shtml"},
    new[]{"玩家实测 · 小船与流言","https://poe.gnejs.app/poe2/expedition"}};
   foreach(var a in links){string u=a[1];Put(Btn(a[0]+"   ↗",()=>{try{Process.Start(u);}catch{Say("无法打开，网址为 "+u);}},White,Teal),6);}
   Put(T("v1.4.1  ·  非官方工具，与 Grinding Gear Games 及腾讯无隶属关系，不代表官方授权。只读区域日志与游戏窗口，跟随模式会持续读取前台画面。不读游戏内存，不代按键。",12,Grey));
  }
  async void ReadImage(Button btn,Action<string> handler){
   int original=page;btn.IsEnabled=false;Say("正在用 Windows 识别剪贴板里的截图…");
   try{
    string raw=await Task.Run(()=> {
     var start=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe"),
      "-NoProfile -NoLogo -NonInteractive -STA -ExecutionPolicy RemoteSigned -Command \"[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='Stop'; try { . .\\Ocr.ps1; Write-Output (Read-VoyageImageText) } catch { Write-Output ('ERROR '+$_.Exception.Message); exit 1 }\""){
       CreateNoWindow=true,UseShellExecute=false,WorkingDirectory=AppDomain.CurrentDomain.BaseDirectory,RedirectStandardOutput=true,StandardOutputEncoding=Encoding.UTF8};
     using(var p=Process.Start(start)){
      var output=p.StandardOutput.ReadToEndAsync();
      if(!p.WaitForExit(20000)){p.Kill();throw new Exception("识别超时，请只截取流言文字区域。");}
      string result=output.Result.Trim().TrimStart('\uFEFF');
      if(p.ExitCode!=0||result.Length==0)throw new Exception(result.StartsWith("ERROR ")?result.Substring(6):"本机识别未能启动，可手动点选。");
      return result;
     }
    });
    if(page==original&&btn.IsLoaded)handler(raw);
   }catch(Exception e){if(page==original)Say(e.Message.Length>85?"识别失败，请检查中文语言包或改用手选。":e.Message);}
   finally{btn.IsEnabled=true;}
  }
  void Render(string dir){
   var surface=(FrameworkElement)w.Content;surface.Resources=w.Resources;surface.DataContext=w.DataContext;
   surface.SetValue(TextElement.FontFamilyProperty,w.FontFamily);surface.SetValue(TextElement.FontSizeProperty,w.FontSize);w.Content=null;
   for(int pageIndex=0;pageIndex<=6;pageIndex++){
    if(pageIndex==4){
     sheet=AtlasSheet.Sample();tool=1;
     var a=sheet.Origin.Value;
     sheet.Plan=Chain.Solve(a.X,a.Y,sheet.Pins,ChartCharges,ChartReach,ChartRadius,sheet.W,sheet.H,new string[0]);
    }
    SetTab(pageIndex);
    var size=new Size(640,1020);surface.Measure(size);surface.Arrange(new Rect(size));surface.UpdateLayout();
    var b=new RenderTargetBitmap(640,1020,96,96,PixelFormats.Pbgra32);b.Render(surface);
    var enc=new PngBitmapEncoder();enc.Frames.Add(BitmapFrame.Create(b));
    using(var f=File.Create(Path.Combine(dir,"voyage-"+pageIndex+".png")))enc.Save(f);
   }
  }
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd,int cmd);
  [STAThread] public static int Main(string[] args){
   bool test=args.Length>1&&args[0]=="--preview";
   try{
    bool first;
    using(var mutex=new Mutex(true,test?"Local\\VoyageDeskTest":"Local\\VoyageDesk_Cn1",out first)){
     if(!first&&!test){
      var other=Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName).FirstOrDefault(x=>x.Id!=Process.GetCurrentProcess().Id&&x.MainWindowHandle!=IntPtr.Zero);
      if(other!=null){
       bool different=false;
       try{different=!String.Equals(other.MainModule.FileName,Assembly.GetExecutingAssembly().Location,StringComparison.OrdinalIgnoreCase);}catch{}
       ShowWindowAsync(other.MainWindowHandle,9);SetForegroundWindow(other.MainWindowHandle);
       if(different)MessageBox.Show("另一个目录的助手还在运行。请先保存账本、关闭原窗口，再双击桌面快捷方式打开新版。","航海炸坟助手 · 更新");
      }
      return 0;
     }
     var app=new Application();var d=new Desk(test);
     if(test){d.Render(args[1]);return 0;}
     if(args.Length==1&&args[0]=="--demo"){
      d.w.Loaded+=(s,e)=>{d.ReplaceChart(AtlasSheet.Sample());d.SolveChart();};
     }
     if(args.Length==1&&args[0]=="--map"){
      d.SetTab(4);
      IntPtr game;
      if(GameView.Front(out game))d.w.ShowActivated=false;
     }
     app.Run(d.w);
    }
    return 0;
   }catch(Exception ex){
    if(test)File.WriteAllText(Path.Combine(args[1],"voyage-error.log"),ex.ToString());
    else MessageBox.Show("启动失败，请保留同目录的程序文件。\n"+ex.GetBaseException().Message,"航海炸坟助手");
    return 1;
   }
  }
 }
}

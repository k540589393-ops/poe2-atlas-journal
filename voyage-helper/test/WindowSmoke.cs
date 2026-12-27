using System;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Collections.Generic;
using System.IO;
namespace Soundings {
 internal sealed partial class Desk {
  static IEnumerable<T> Walk<T>(DependencyObject root) where T:DependencyObject {
   if(root is T)yield return (T)root;
   foreach(var next in LogicalTreeHelper.GetChildren(root).OfType<DependencyObject>())
    foreach(var x in Walk<T>(next))yield return x;
  }
  void Click(string label) {
   Walk<Button>(body).Single(x=>x.Content as string==label).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
  }
  void Assert(bool ok,string label){if(!ok)throw new Exception(label);Console.WriteLine("ok "+label);}
  [STAThread] public static int RunTest(){
   var app=new Application();var d=new Desk(true);d.TestLoot();d.TestUi();d.ChartTests();d.ScoutChecks();d.FollowChecks();d.ZoneChecks();return 0;
  }
  void TestUi(){
   TestLive();
   var q=Walk<TextBox>(body).First();q.Text="岛上流言：未知的废墟……\n有点可疑！\n有 点 可 疑";Click("记下");
   Assert(v.Seen.Count==2&&v.Count(0)==2,"multiple lines");
   Click("新海区");Assert(v.Seen.Count==0,"new ship");Click("撤回");Assert(v.Seen.Count==2,"recover ship");
   Click("看路线  ›");Assert(page==1,"route");
   Walk<ComboBox>(body).Last().SelectedIndex=4;Walk<TextBox>(body).First().Text="怪物免疫闪电伤害";
   Assert(Walk<TextBlock>(body).Any(x=>x.Text.Contains("先停一下")),"risk");
   SetTab(2);Walk<TextBox>(body).Last().Text="死亡 灵魂 力量 生命 幻象";
   Assert(Walk<TextBlock>(body).Any(x=>x.Text.StartsWith("3 / 15")),"ordered filter");
   SetTab(3);var fields=Walk<TextBox>(body).ToArray();fields[0].Text="0.3";fields[1].Text="1.55";fields[6].Text="12";Click("记录本趟");
   Assert(v.Log.Single().Net(0)==1.25m,"independent accounting");
   Assert(Walk<TextBlock>(body).Any(x=>x.Text.Contains("6.25")),"timed earnings");
   string temp=Path.Combine(Path.GetTempPath(),"Soundings-"+Guid.NewGuid().ToString("N"));
   root=temp;file=Path.Combine(root,"test.xml");testing=false;
   try{Save();Save();v=new Voyage();Load();Assert(v.Log.Single().Minutes==12&&v.Seen.Count==2,"persistence");}
   finally{testing=true;File.Delete(file);File.Delete(file+".bak");Directory.Delete(temp);}
  }
  void TestLive(){
   var players=System.Diagnostics.Process.GetProcessesByName("PathOfExile_x64");
   foreach(var client in players)using(client){
    if(client.MainWindowTitle=="流放之路：降临")Assert(GameView.IsGame(client.MainWindowHandle),"recognise running CN client title without capturing");
   }
   var now=DateTime.Now;
   var mock=new LogState{Area="掘尸遗迹",Level=80,Entered=now.AddSeconds(-78),Connected=true,Expedition=true};
   mock.Recent.Add("掘尸遗迹");SetZone(mock);
   Assert(place.Text.Contains("Lv. 80")&&context.Text.Contains("标记"),"live zone and route");
   SetTab(3);
   var leave=new LogState{Area="君锋镇废墟",Level=65,Entered=now,Connected=true,IsNew=true,Recent=mock.Recent};
   leave.Visits.Add(new IslandVisit{Area=mock.Area,Entered=mock.Entered,NextLoad=now,Level=80});
   SetZone(leave);Click("填入耗时");
   Assert(draft[6]=="2"&&draft[7].StartsWith("掘尸遗迹"),"last island duration without loot assumptions");
   Click("填入耗时");Assert(status.Text.Contains("已填耗时"),"do not overwrite duration");
   draft[6]=draft[7]="";SetTab(0);
   ApplyScan(SailingScan.Parse("岛上流言：有点可疑……\n吞星者",0));
   Assert(v.Seen.Count==2,"exact clues commit");
   ApplyScan(SailingScan.Parse("有点可疑\n近乎天堂",0));
   Assert(v.Seen.Count==3,"dedup across reads");
   Walk<Button>(scanSummary).Single(x=>x.Content as string=="撤销本次").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
   Assert(v.Seen.Count==2,"undo most recent scan only");
   ApplyScan(SailingScan.Parse("岛上流言：近乎天棠……",0));
   Assert(v.Seen.Count==2&&Walk<Button>(scanSummary).Any(),"fuzzy only suggested");
   ApplyScan(SailingScan.Parse("怪物免疫火焰伤害\n死亡 灵魂 力量",2));
   Assert(Walk<TextBlock>(scanSummary).Any(x=>x.Text.Contains("主伤")),"scanner shows main damage risk");
   Walk<Button>(scanSummary).Single(x=>x.Content as string=="查配方").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
   Assert(page==2&&prefix=="死亡 灵魂 力量","scan opens exact recipe");
   ToggleLive();Assert(!scanOnce.IsEnabled&&zone==null&&scanSummary.Children.Count==0,"pause and clear stale scan");
   ToggleLive();
   var bounds=new System.Drawing.Rectangle(-1920,0,1920,1080);
   foreach(int x in new[]{-1919,-1,-819}){
    var mouse=new System.Drawing.Point(x,938);
    var r=GameView.Around(bounds,mouse);Assert(bounds.Contains(r)&&r.Contains(mouse),"crop within virtual display");
   }
   using(var image=new System.Drawing.Bitmap(1000,740,System.Drawing.Imaging.PixelFormat.Format32bppArgb)){
    using(var g=System.Drawing.Graphics.FromImage(image))
    using(var font=new System.Drawing.Font("Microsoft YaHei",28,System.Drawing.FontStyle.Regular,System.Drawing.GraphicsUnit.Pixel)){
     g.Clear(System.Drawing.Color.FromArgb(23,25,27));
     int y=160;
     foreach(var line in new[]{"未知水域","岛上流言：未知的废墟……","岛上流言：近乎天堂。","岛上流言：寒冷如冰……"}){
      g.DrawString(line,font,System.Drawing.Brushes.Wheat,235,y);y+=57;
     }
    }
    var parsed=System.Threading.Tasks.Task.Run(()=>GameView.Interpret(image,0)).GetAwaiter().GetResult();
    Assert(parsed.Matches.Contains(0)&&parsed.Matches.Contains(15)&&parsed.Matches.Contains(9),"Windows OCR through scanner, three synthetic clues");
   }
   v=new Voyage{Target=1};zone=null;prefix="";fullRecipeBook=false;last=-1;SetTab(0);
  }
  void ChartTests(){
   Assert(Guide.AllRecipes.Length==324&&Guide.AllRecipes.Count(r=>r[2].Split(' ').Length==10)==6,"full offline recipe table");
   Assert(Guide.Fits("65–74",74)&&!Guide.Fits("65–74",75)&&Guide.Fits("70+",100),"recipe level brackets");
   var rewards=SailingScan.Parse("神圣石 ×10\n死亡符文\n#聊天: 崇高石 ×8",0);
   Assert(rewards.Rewards.SequenceEqual(new[]{"神圣石 ×10"})&&rewards.FoundRunes.Contains("死亡"),"reward and rune candidates");
   var user=new AtlasSheet();user.Locate("维金残片",280,153);
   Assert(user.Suspects.Count==1&&user.Pins.Count==0,"OCR does not silently place a bomb");
   user.Confirm(0);Assert(user.Pins.Count==1&&user.Suspects.Count==0,"confirmed label");
   ReplaceChart(AtlasSheet.Sample());
   var demo=sheet;var a=demo.Origin.Value;
   demo.Plan=Chain.Solve(a.X,a.Y,demo.Pins,ChartCharges,ChartReach,ChartRadius,demo.W,demo.H,new string[0]);
   ChartUpdate();Assert(demo.Ready&&Walk<Button>(body).Any(b=>b.Content as string=="已放这颗"),"demo to numbered guidance");
   var board=Walk<Board>(body).First();
   board.Measure(new Size(553,282));board.Arrange(new Rect(0,0,553,282));
   Point pos=board.Canvas(124,265);
   Assert((board.Local(pos).Value-new Point(124,265)).Length<0.01,"letterbox coordinate roundtrip");
   var frame=new ViewRect{Handle=new IntPtr(2),Bounds=new System.Drawing.Rectangle(-1920,0,1920,1080)};
   Assert(!frame.Compatible(new ViewRect{Handle=frame.Handle,Bounds=new System.Drawing.Rectangle(0,0,1919,1080)}),"changed viewport refused");
   var canvas=new Canvas{Width=1000,Height=540};DrawMarkers(canvas);
   Assert(canvas.Children.OfType<System.Windows.Shapes.Ellipse>().Any(x=>Math.Abs(x.Width-2*ChartRadius)<0.01&&Math.Abs(Canvas.GetLeft(x)+ChartRadius-sheet.Plan.Steps[0].X)<0.01),"marker centre matches plan");
   Click("已放这颗");Assert(sheet.Placed==1,"next charge");Click("上一步");Assert(sheet.Placed==0,"undo charge");
   SetGeometry(3,100,55);Assert(sheet.Plan==null&&v.Charges!=3,"no stale route or demo settings leaking");
   ClearChart();Assert(sheet.Photo==null&&sheet.Pins.Count==0,"clear old map");
   SetZone(new LogState{Area="掘尸遗迹",Level=80,Entered=DateTime.Now.AddMinutes(-1),Connected=true,Expedition=true});
   var attached=demo.Copy();attached.Frame=frame;ReplaceChart(attached);Backup();
   SetZone(new LogState{Area="藏身处",Level=60,Entered=DateTime.Now,Connected=true,IsNew=true});
   Assert(sheet.Plan==null&&sheet.Frame==null&&history.Count==0,"map change invalidates markers and undo snapshots");
   ClearChart();
   board=Walk<Board>(body).First();board.Measure(new Size(560,270));board.Arrange(new Rect(0,0,560,270));
   MapClick(board,board.Canvas(50,100),false);MapClick(board,board.Canvas(300,180),false);
   Assert(sheet.Pins.Count==1&&tool==1&&sheet.Origin.HasValue,"interactive start and target");
   tool=5;MapClick(board,board.Canvas(210,185),false);MapClick(board,board.Canvas(310,185),false);
   Assert(v.Reach==100&&sheet.Pins.Count==1,"measure reach without changing pins");
   ClearChart();
   using(var bmp=new System.Drawing.Bitmap(690,420,System.Drawing.Imaging.PixelFormat.Format32bppArgb)){
    using(var g=System.Drawing.Graphics.FromImage(bmp))
    using(var font=new System.Drawing.Font("Microsoft YaHei",38,System.Drawing.FontStyle.Regular,System.Drawing.GraphicsUnit.Pixel)){
     g.Clear(System.Drawing.Color.Black);g.DrawString("维金残片",font,System.Drawing.Brushes.White,110,128);
    }
    var parsed=new AtlasSheet{W=690,H=420};
    System.Threading.Tasks.Task.Run(()=>LocalOcr.Read(bmp,parsed.Locate)).GetAwaiter().GetResult();
    Assert(parsed.Labels.Count==1&&parsed.Suspects.First().X>110&&parsed.Suspects.First().X<300,"Windows OCR positions on synthetic Chinese map");
   }
  }
 }
 static class Smoke {
  [STAThread] public static int Main(){
   try{ScanCheck.Run();SeaRankCheck.Run();FrameMatchCheck.Run();BlastRingCheck.Run();ChargeCountCheck.Run();if(ChainCheck.Main()!=0||PlacementCheck.Main()!=0)return 1;return Desk.RunTest();}
   catch(Exception e){Console.Error.WriteLine(e);return 1;}
  }
 }
}

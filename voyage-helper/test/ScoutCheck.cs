using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Controls;
using System.Linq;
namespace Soundings {
 internal sealed partial class Desk {
  static IslandScan Simulate(int dx,int dy,int groundScale,int left){
   int w=1120,h=730;
   var pixels=new byte[w*h];
   for(int y=0;y<h;y++)for(int x=0;x<w;x++){
    int u=x-dx*groundScale,v=y-dy*groundScale;
    uint r=unchecked((uint)(u*73856093^v*19349663));
    r=unchecked((r^(r>>13))*2246822519U);pixels[x+y*w]=(byte)(r>>24);
   }
   var photo=BitmapSource.Create(w,h,96,96,PixelFormats.Gray8,null,pixels,w);photo.Freeze();
   var frame=new IslandScan{Image=photo,Left=left};
   int[] kinds={5,0,3,0,4,0,2,0,1};
   for(int i=0;i<kinds.Length;i++)
    frame.Icons.Add(new IconHit{Kind=kinds[i],Size=20,Score=38,X=230+dx+i*76,Y=260+dy+(i*117)%137});
   return frame;
  }
  // Synthetic blue test shapes exercise raw pixels -> plan -> overlay.
  // They are not game captures and do not measure recognition accuracy.
  static IslandScan PixelFixture(int n,int offset){
   const int w=2560,h=1440;
   var rgb=new int[w*h];
   for(int k=0;k<n;k++){
    int x=1280+offset+(k%5-2)*97+30+k*1013%57-28;
    int y=720+(k/5-2)*87-30+k*k*89%59-29;
    for(int j=-10;j<=10;j++)for(int i=-10;i<=10;i++){
     double d=Math.Sqrt(i*i+j*j),a=Math.Atan2(j,i);
     double r=7.1+3.3*Math.Pow((1+Math.Cos(a*3+2))*.5,3);
     int v=(int)(Math.Max(0,Math.Min(1,(r-d)*.56+.25))*(210+40*Math.Cos(3+a+d*.4)));
     rgb[(j+y)*w+x+i]=v|(v*3/4<<8)|(v/4<<16);
    }
   }
   var photo=BitmapSource.Create(w,h,96,96,PixelFormats.Bgr32,null,rgb,w*4);
   photo.Freeze();return IslandScan.Inspect(photo);
  }
  void FullSizeScans(){
   var frame=new ViewRect{Handle=new IntPtr(16),Bounds=new System.Drawing.Rectangle(0,0,2560,1440)};
   string error;
   var a=PixelFixture(21,0);var b=PixelFixture(25,15);
   var first=a.Start(frame,15,0,0,out error);
   var second=b.Start(frame,15,0,0,out error);
   Assert(a.Targets==21&&b.Targets==25&&first.Ready&&second.Ready&&first.Nav.ByPosition&&second.Nav.ByPosition,"2560x1440 synthetic targets without a detonator yield a plan");
   var aligned=first.Nav.Follow(b,out error);
   Assert(aligned!=null&&aligned.Pan==new Vector(15,0)&&second.Pins.Count==24,"map remains aligned when four additional icons become visible");
   ReplaceChart(first);
   Assert(NextOnly&&Walk<Button>(body).Any(z=>z.Content as string=="看全程"),"automated map defaults to the next charge");
   Click("看全程");Assert(!NextOnly,"all planned markers available on request");
   Click("只看下颗");Assert(NextOnly,"return to next marker without losing progress");
   var overlay=new Canvas{Width=2560,Height=1440};DrawMarkers(overlay);
   Assert(overlay.Children.OfType<Border>().Any(bord=>((TextBlock)bord.Child).Text.Contains("估算")),"the game overlay labels an approximate first marker");
   DetachFrame();
  }
  void CheckOrigins(ViewRect rect){
   string error;
   var missing=Simulate(0,0,7,15);missing.Icons.RemoveAt(0);
   var guess=missing.Start(rect,15,0,0,out error);
   Assert(guess!=null&&guess.Ready&&guess.Nav.ByPosition&&guess.Origin==new Point(560,365)&&
    guess.Pins.Count==8&&missing.Icons.Count==8&&error=="","standing by the hidden detonator preserves all eight targets");
   var step=guess.Plan.Steps[0];
   Assert((new Point(step.X,step.Y)-guess.Origin.Value).Length<=guess.Nav.Reach*.75+.0001,"first estimated link has a safety margin");
   ReplaceChart(guess);
   Assert(ScoutInfo().Contains("站位估算")&&ScoutInfo().Contains("8 个目标")&&!ScoutInfo().Contains("已识别引爆器"),"estimated route never claims a confirmed anchor");
   var moving=Simulate(18,-10,7,15);
   moving.Icons[0].X=580;moving.Icons[0].Y=361;
   var aligned=guess.Nav.Follow(moving,out error);
   Assert(aligned!=null&&aligned.Pan==new Vector(18,-10)&&guess.Nav.CanRefine(aligned,0,0),"a real detonator can replace an estimate after camera motion");
   Assert(!guess.Nav.CanRefine(aligned,1,0)&&!guess.Nav.CanRefine(aligned,0,1),"no route replacement after confirming the first charge");
   moving.Left=14;Assert(!guess.Nav.CanRefine(aligned,0,0),"automatic progress cannot be discarded");
   moving.Left=15;
   var old=guess.Nav.Copy();old.Edited=true;Assert(!old.CanRefine(aligned,0,0),"edits protect the existing route");
   old.Last=Simulate(0,0,7,0);old.Last.Icons.Clear();old.Pan=new Vector(231,220);old.Evidence=3;old.Ratio=10;
   var back=old.Follow(moving,out error);
   Assert(back!=null&&back.Pan==new Vector(18,-10)&&back.Evidence==0&&back.Ratio==0,"recover against the initial layout after losing the last view");
   var multi=Simulate(0,0,7,15);
   multi.Icons.Add(new IconHit{Kind=5,X=581,Y=365,Size=26,Score=32});
   var disambiguated=multi.Start(rect,15,0,0,out error);
   Assert(disambiguated.Ready&&!disambiguated.Nav.ByPosition&&disambiguated.Origin.Value.X==581&&disambiguated.Pins.Count==8,"one unambiguous near detonator and a distant duplicate");
   multi.Icons.Add(new IconHit{Kind=5,X=544,Y=373,Size=26,Score=32});
   var tied=multi.Start(rect,15,0,0,out error);
   Assert(tied.Ready&&tied.Nav.ByPosition&&tied.Pins.Count==8,"ambiguous near matches excluded from reward selection");
   missing.Left=0;
   Assert(missing.Start(rect,15,0,0,out error)==null&&error.Contains("按站位估算"),"weak map needs confirmation without the charge counter");
   ClearChart();KeepPreview(missing.Image,rect,missing);
   Assert(sheet.Nav==null&&Walk<Button>(body).Any(b=>b.Content as string=="按站位估算"),"weak frame remains retryable from the scan card");
   Assert(missing.Start(rect,15,0,0,out error,true).Ready,"single confirmation reuses the scan");
   missing.Icons.Add(new IconHit{Kind=0,X=503,Y=467,Size=20,Score=36});
   Assert(missing.Start(rect,15,0,0,out error).Ready,"strong central targets work with an unreadable counter");
   foreach(var p in missing.Icons){p.X=820+(p.X-300)/3;p.Y=40+(p.Y-230);}
   Assert(!missing.HasLayout(true)&&missing.Start(rect,15,0,0,out error,true)==null,"corner map alone cannot produce an estimated route");
   ClearChart();
  }
  void ScoutChecks(){
   FullSizeScans();
   var a=Simulate(0,0,7,15);
   string issue;
   var rect=new ViewRect{Handle=new IntPtr(16),Bounds=new System.Drawing.Rectangle(0,0,1120,730)};
   CheckOrigins(rect);
   var plan=a.Start(rect,3,0,0,out issue);
   Assert(plan.Ready&&plan.Nav.Count==15&&plan.Pins.Count==8&&plan.Origin.Value.X==230,"auto route without clicks");
   var nav=plan.Nav;
   var b=Simulate(18,-10,7,15);
   var second=nav.Follow(b,out issue);
   Assert(second!=null&&second.Pan.X==18&&second.Pan.Y==-10&&second.Progress(0,12,0)==0,"camera movement is not a placement");
   var c=Simulate(34,-2,7,14);
   c.Rx=223;c.Ry=150;
   var third=second.Follow(c,out issue);
   Assert(third!=null&&third.Pan.X==34&&third.Pan.Y==-2&&third.Progress(0,12,0)==1&&third.Progress(1,12,0)==1&&third.Progress(0,12,1)==1,"single count decrement once");
   Point ground;
   Assert(!second.Ground(new Point(570,365),out ground)&&third.Ground(new Point(570,365),out ground)&&Math.Abs(ground.X-630)<4,"separate world and map coordinates");
   Assert(!third.Ground(new Point(960,700),out ground),"do not project far across the terrain");
   c.Left=0;
   Assert(third.Progress(1,12,0)==1&&third.Progress(1,12,1)==2&&third.Progress(2,12,-1)==1,"counter unknown allows explicit placement");
   var bad=Simulate(0,0,7,15);
   for(int j=0;j<bad.Icons.Count;j++)bad.Icons[j].X+=j*j*5;
   Assert(nav.Follow(bad,out issue)==null&&issue.Length>0,"unrelated map refused");
   bad=Simulate(0,0,7,15);foreach(var p in bad.Icons)p.Size=30;
   Assert(nav.Follow(bad,out issue)==null,"zoom refused");
   bad.Icons.RemoveAt(0);
   Assert(bad.Start(null,15,0,0,out issue)==null&&issue.Contains("引爆器"),"missing anchor refuses a fabricated start");
   Assert(MapVision.Find(a.Image).Count==0,"texture alone is not a layout");
   ReplaceChart(plan);
   var layer=new Canvas{Width=1120,Height=730};DrawMarkers(layer);
   Assert(layer.Children.OfType<Border>().Any(),"distinct map label");
   DetachFrame();
   Assert(sheet.Nav==null&&sheet.Frame==null&&sheet.Photo==null&&history.Count==0,"discard auto session on changing zone");
   Assert(viewport.VerticalScrollBarVisibility==ScrollBarVisibility.Visible&&
    body.Children.OfType<ScrollViewer>().First().HorizontalScrollBarVisibility==ScrollBarVisibility.Disabled,"stable chart scrollbar layout");
   triedBind=true;registered.Add(AlternateHot);f7Error=1409;
   Assert(BindingSummary().Contains(AlternativeKey)&&BindingSummary().Contains("1409"),"explicit F7 conflict and alternate");
   registered.Add(ScoutHot);RefreshKeys();
   Assert(bindingText.Text.Contains("F7 已就绪"),"registered F7 status");
   registered.Clear();triedBind=false;
   sheet.Origin=new Point(35,66);
   KeepPreview(a.Image,rect);
   Assert(sheet.Preview&&savedMap!=null&&sheet.Photo==a.Image,"one accidental start cannot block a scan");
   RestoreDraft();Assert(sheet.Origin.HasValue&&sheet.Origin.Value.X==35&&savedMap==null,"manual draft survives scan");
   ClearChart();v.Hotkey=3;RefreshKeys();
   Click("3 秒扫岛");Assert(waiting&&resultText.Text.Contains("秒后扫岛"),"button-only single map countdown");
   Click("取消扫岛");Assert(!waiting&&resultText.Text.Contains("取消"),"cancel without capture");
   var keep=receipt;SetTab(2);SetTab(4);
   Assert(resultText.Text==keep&&keep.Contains("延时扫岛"),"feedback survives switching tabs");
   v.Hotkey=0;
  }
 }
}

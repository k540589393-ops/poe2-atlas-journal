using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Threading.Tasks;
namespace Soundings {
 internal sealed partial class Desk {
  static BitmapSource TestMotion(BitmapSource map,int dx,string text,bool visible=true){
   const int w=1280,h=920;
   var hud=ChargeCountCheck.Counter(text,true,true);
   var buf=new int[w*h];
   new FormatConvertedBitmap(hud,PixelFormats.Bgr32,null,0).CopyPixels(buf,w*4,0);
   if(visible){
    var area=new Int32Rect(1280-320-dx,720-240,640,480);
    var patch=new int[640*480];
    map.CopyPixels(area,patch,640*4,0);
    for(int y=0;y<480;y++)Array.Copy(patch,y*640,buf,(y+220)*w+320,640);
   }
   var im=BitmapSource.Create(w,h,96,96,PixelFormats.Bgr32,null,buf,w*4);
   im.Freeze();return im;
  }
  void FollowChecks(){
   MotionTrackCheck.Run();AutoProgressCheck.Run();
   ClearChart();Assert(!Following&&!followMode,"no session at launch");
   Click("切到跟随");Assert(followMode&&!Following&&modeWarning.Text.Contains("风险"),"selecting mode reads no screen");
   var f=new ViewRect{Handle=new IntPtr(989),Bounds=new System.Drawing.Rectangle(0,0,1280,920)};
   var run=follow=new FollowRun(f);var map=PixelFixture(21,0).Image;
   Func<int,string,bool,FollowSample> step=(dx,left,visible)=>{
    var img=TestMotion(map,dx,left,visible);
    var nav=sheet.Nav;int at=sheet.Placed;
    var item=Task.Run(()=>FollowSample.Read(img,f,nav,at,run.Reader,false)).GetAwaiter().GetResult();
    ApplyFollow(run,item);
    return item;
   };
   var first=step(0,"15",true);
   Assert(sheet.Ready&&marks&&Following&&sheet.Nav.Initial==15&&sheet.Placed==0,"synthetic HUD and 21 targets start follow");
   var second=step(15,"15",true);
   Assert(sheet.Placed==0&&shift.X==15&&marks&&!second.Full,"fast pan with unchanged count");
   step(22,"14",true);
   Assert(sheet.Placed==0,"a single counter change does not advance the route");
   step(28,"14",true);
   Assert(sheet.Placed==1&&marks&&shift.X==28&&receipt.Contains("第 2"),"one confirmed placement advances and redraws");
   step(28,"14",true);
   Assert(sheet.Placed==1,"no duplicate when the HUD stays unchanged");
   step(0,"13",false);
   Assert(run.Lost&&!marks&&sheet.Placed==1&&Following,"Tab loss hides stale marks without incrementing");
   step(5,"13",true);step(5,"13",true);
   Assert(!run.Lost&&marks&&sheet.Placed==2,"recover from missing map and follow next charge");
   step(0,"14",true);step(0,"14",true);
   Assert(sheet.Placed==1,"undo restores the previous marker");
   PauseFollow(run);Assert(!marks&&Following&&run.Paused,"focus loss suspends rather than discards");
   run.Paused=false;
   step(0,"14",true);
   Assert(sheet.Placed==1&&marks,"valid frame after refocus restores the guide");
   BeginScout(0,"F7");
   Assert(!marks&&!Following&&sheet.Ready,"F7 stops follow and retains route");
   ApplyFollow(run,first);Assert(!marks&&!Following&&sheet.Placed==1,"late frames discarded");
   follow=new FollowRun(f);DetachFrame();
   Assert(!Following&&sheet.Nav==null&&sheet.Frame==null,"zone change cancels follow and clears route");
   Click("切回单次");Assert(!followMode&&!Following,"manual mode still available");
  }
 }
}

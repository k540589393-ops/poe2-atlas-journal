using System;
using System.Diagnostics;
using System.Linq;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 internal static class MotionTrackCheck {
  static void Check(bool condition,string note){
   if(!condition)throw new Exception("MotionTrack "+note);
  }
  static void Symbol(int[] data,int w,IconHit p,int dx,int dy){
   int x=p.X+dx,y=p.Y+dy;
   if(x<12||y<12||x+12>=w||y+12>=data.Length/w)return;
   for(int j=-9;j<=9;j++)for(int i=-9;i<=9;i++){
    int idx=(y+j)*w+x+i;
    int d=Math.Abs(j)*2+Math.Abs(i);
    int tone=d<5||d>9&&d<14?0x66cce9:0x102a42;
    if(p.Kind!=0)tone=d<4||d>9&&d<13?0xc99a2f:0x311805;
    if(i>0&&j<-3)tone=0x233441;
    int bg=data[idx]&255;
    // Composite a translucent map symbol over independently moving terrain.
    int rgb=0;
    for(int k=0;k<24;k+=8)rgb|=((3*((tone>>k)&255)+bg)/4)<<k;
    data[idx]=rgb;
   }
  }
  static BitmapSource Scene(IslandScan seed,int w,int h,int dx,int dy,int noise,int limit,bool doubleImage=false,bool split=false){
   var pixels=new int[w*h];
   uint random=(uint)noise;
   for(int i=0;i<pixels.Length;i++){
    random=unchecked(1664525*random+1013904223);
    pixels[i]=(int)(random>>25)*0x010101;
   }
   for(int i=0;i<Math.Min(seed.Icons.Count,limit);i++){
    var p=seed.Icons[i];
    Symbol(pixels,w,p,split&&i%2==1?-dx:dx,dy);
    if(doubleImage)Symbol(pixels,w,p,dx-40,dy+15);
   }
   var src=BitmapSource.Create(w,h,96,96,PixelFormats.Bgr32,null,pixels,w*4);
   src.Freeze();return src;
  }
  internal static void Run(){
   int w=900,h=540;
   var first=new IslandScan{Left=15,Rx=125};
   for(int i=0;i<12;i++){
    first.Icons.Add(new IconHit{X=120+i*127%617,Y=140+i*97%308,Size=20,Kind=i<8?0:1,Score=40-i%5});
   }
   first.Icons.Add(new IconHit{X=18,Y=240,Kind=5,Size=26,Score=32});
   first.Image=Scene(first,w,h,0,0,11,13);
   IslandScan scan;
   Vector shift;
   Check(MotionTrack.Try(first,first.Image,out scan)&&IslandScan.MapShift(first,scan,out shift)&&shift.Length==0,"static");
   var moved=Scene(first,w,h,-31,19,913,13);
   Check(MotionTrack.Try(first,moved,out scan)&&IslandScan.MapShift(first,scan,out shift)&&shift.X==-31&&shift.Y==19,"moving symbols over changed scenery");
   Check(scan.Icons.Count==12&&scan.Image==moved&&scan.Left==0&&scan.Rx==0&&
    scan.Icons.Select((p,i)=>p.Size==first.Icons[i].Size&&p.Score==first.Icons[i].Score&&p.Kind==first.Icons[i].Kind).All(v=>v),"metadata and clipped icon");
   Check(MotionTrack.Try(first,Scene(first,w,h,9,7,51,9),out scan),"partial occlusion");
   Check(MotionTrack.Try(first,Scene(first,w,h,60,-60,519,13),out scan)&&scan.Icons[0].X==first.Icons[0].X+60,"search boundary");
   var rounded=new IslandScan();
   for(int i=0;i<first.Icons.Count;i++){
    var p=first.Icons[i];
    rounded.Icons.Add(new IconHit{X=p.X+i%2,Y=p.Y+(i/2)%2,Kind=p.Kind,Size=p.Size,Score=p.Score});
   }
   Check(MotionTrack.Try(first,Scene(rounded,w,h,15,-6,89,13),out scan)&&IslandScan.MapShift(first,scan,out shift)
    &&Math.Abs(shift.X-15.5)<1&&Math.Abs(shift.Y+5.5)<1,"subpixel rounding");
   Check(!MotionTrack.Try(first,Scene(first,w,h,-88,-83,37,13),out scan),"lost after large movement");
   Check(!MotionTrack.Try(first,Scene(first,w,h,0,0,11,0),out scan)&&scan==null,"same terrain without symbols");
   Check(!MotionTrack.Try(first,Scene(first,w,h,2,4,11,3),out scan),"lost majority");
   Check(!MotionTrack.Try(first,Scene(first,w,h,24,-7,11,13,true),out scan),"ambiguous repeated pattern");
   Check(!MotionTrack.Try(first,Scene(first,w,h,23,-5,11,13,false,true),out scan),"conflicting motions");
   Check(!MotionTrack.Try(first,Scene(first,w+10,h,0,0,11,13),out scan),"changed dimensions");
   var blank=BitmapSource.Create(w,h,96,96,PixelFormats.Bgr32,null,new int[w*h],w*4);blank.Freeze();
   Check(!MotionTrack.Try(first,blank,out scan),"blank");
   w=2560;h=1440;
   first.Image=Scene(first,w,h,0,0,13,13);
   moved=Scene(first,w,h,21,-6,15,13);
   var clock=Stopwatch.StartNew();
   for(int i=0;i<30;i++)Check(MotionTrack.Try(first,moved,out scan),"1440p");
   Console.WriteLine("MotionTrack passed, 2560x1440 mean {0:F2} ms",clock.Elapsed.TotalMilliseconds/30);
  }
 }
}

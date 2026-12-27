using System;
using System.Diagnostics;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 internal static class FrameMatchCheck {
  static int count;
  static BitmapSource Frame(byte[] pixels,int w,int h){
   var b=BitmapSource.Create(w,h,96,96,PixelFormats.Gray8,null,pixels,w);b.Freeze();return b;
  }
  // Deterministic synthetic terrain. The first and second views share
  // ground texture only. Foreground masks are in stationary HUD pixels.
  static byte[] Terrain(int w,int h,int seed){
   byte[] map=new byte[w*h];
   var r=new Random(seed);
   for(int s=2;s<=32;s*=2){
    int stride=w/s+2;
    byte[] grid=new byte[stride*(h/s+2)];r.NextBytes(grid);
    for(int y=0;y<h;y++)for(int x=0;x<w;x++){
     int j=y/s*stride+x/s,px=x%s,py=y%s;
     int top=grid[j]*(s-px)+px*grid[j+1],bot=grid[j+stride]*(s-px)+px*grid[j+stride+1];
     map[y*w+x]+=(byte)((top*(s-py)+bot*py)/(s*s*7));
    }
   }
   return map;
  }
  static BitmapSource View(byte[] map,int w,int h,int dx,int dy,bool moved,double zoom=1){
   byte[] p=new byte[w*h];var rng=new Random(55);
   for(int y=0,k=0;y<h;y++)for(int x=0;x<w;x++,k++){
    int xx=(int)Math.Round((x-w/2-dx)/zoom)+w/2,yy=(int)Math.Round((y-h/2-dy)/zoom)+h/2;
    if(xx>=0&&yy>=0&&xx<w&&yy<h)p[k]=(byte)(map[xx+yy*w]+(moved?rng.Next(6,13):0));
    else p[k]=(byte)rng.Next(0,100);
    if(y>h*82/100 || (x>w*72/100 && y<h*38/100) || (y<h/7&&x<w/5))
     p[k]=(byte)(x*y%225);
    if(Math.Abs(x-w/2)<w/10 && Math.Abs(y-h/2)<h/8)p[k]=(byte)((x*y+(moved?82:17))%244);
    if(moved&&x>w/5&&x<w/3&&y>h/4&&y<h/2)p[k]=28;
   }
   return Frame(p,w,h);
  }
  static void Expect(BitmapSource before,BitmapSource after,int x,int y,bool pass,string label){
   int dx,dy;string message;
   bool ok=FrameMatch.Try(before,after,out dx,out dy,out message);
   if(ok!=pass || (ok && (Math.Abs(dx-x)>1||Math.Abs(dy-y)>1||message!="")) ||
    (!ok && (dx!=0 || dy!=0 || String.IsNullOrEmpty(message))))
    throw new Exception(label+" expected "+pass+" "+x+","+y+" got "+ok+" "+dx+","+dy+" "+message);
   count++;
  }
  [STAThread] public static int Main(){try{Run();return 0;}catch(Exception ex){Console.Error.WriteLine(ex.Message);return 1;}}
  internal static void Run(){
   count=0;int w=800,h=480;
   var map=Terrain(w,h,271);
   var before=View(map,w,h,0,0,false);
   int[,] offsets={{0,0},{1,0},{-3,2},{0,-24},{70,-31},{-130,39},{251,0},{-255,55},{0,137},{-37,-122},{325,16}};
   for(int i=0;i<offsets.GetLength(0);i++){
    int x=offsets[i,0],y=offsets[i,1];
    var b=View(map,w,h,x,y,true);
    Expect(before,b,x,y,true,"pan");
    Expect(b,before,-x,-y,true,"reverse");
   }
   Expect(null,before,0,0,false,"null");
   Expect(before,Frame(new byte[w*h],h,w),0,0,false,"resized");
   Expect(before,View(map,w,h,18,-17,true,1.08),0,0,false,"zoom");
   Expect(before,View(map,w,h,-30,0,true,0.85),0,0,false,"zoom out");
   Expect(before,View(map,w,h,570,-3,false),0,0,false,"lost overlap");
   Expect(before,View(Terrain(w,h,45),w,h,0,0,false),0,0,false,"same HUD different map");
   var interpolated=(byte[])map.Clone();
   for(int i=0;i<map.Length-w-1;i++)
    interpolated[i]=(byte)((map[i]+map[i+1]+map[i+w]+map[i+w+1])/4);
   var rgb=new FormatConvertedBitmap(View(interpolated,w,h,116,-37,true),PixelFormats.Bgr32,null,0);
   rgb.Freeze();
   Expect(before,rgb,116,-37,true,"half pixel shift Bgr32");
   var panel=Terrain(w,h,81);
   for(int y=0;y<h;y++)for(int x=0;x<w;x++)
    if(x>w*62/100)panel[y*w+x]=map[y*w+x];
   Expect(before,View(panel,w,h,0,0,false),0,0,false,"static sidebar on a new map");
   var dim=(byte[])map.Clone();
   for(int i=0;i<dim.Length;i++)dim[i]/=3;
   Expect(View(dim,w,h,0,0,false),View(dim,w,h,48,33,false),48,33,true,"dim light");
   byte[] flat=new byte[w*h];
   Expect(View(flat,w,h,0,0,false),View(flat,w,h,0,0,true),0,0,false,"flat");
   for(int j=0;j<flat.Length;j++)flat[j]=(byte)((j%16*13+j/w%16*7)%174);
   Expect(View(flat,w,h,0,0,false),View(flat,w,h,32,48,false),0,0,false,"repeated tiles");
   var mixed=(byte[])map.Clone();
   for(int y=0;y<h;y++)for(int x=0;x<w;x++)mixed[y*w+x]=map[y*w+(x+(x<w/2?32:-35))];
   Expect(before,View(mixed,w,h,0,0,false),0,0,false,"two motions");
   w=1920;h=1080;map=Terrain(w,h,547);
   var a1=View(map,w,h,0,0,false);var a2=View(map,w,h,-357,94,true);
   var watch=Stopwatch.StartNew();
   Expect(a1,a2,-357,94,true,"1080p");
   Console.WriteLine("FrameMatch {0} checks passed. 1080p {1} ms",count,watch.ElapsedMilliseconds);
  }
 }
}

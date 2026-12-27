using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 internal static class ChargeCountCheck {
  static BitmapSource Load(string file){
   using(var f=new BinaryReader(File.OpenRead(file))){
    int w=f.ReadInt32(),h=f.ReadInt32();
    var image=BitmapSource.Create(w,h,96,96,PixelFormats.Bgr32,null,f.ReadBytes(w*h*4),w*4);
    image.Freeze();return image;
   }
  }
  internal static BitmapSource Counter(string text,bool arrow,bool rails,bool duplicate=false){
   const int w=1280,h=920,x=864,y=710;
   byte[] p=new byte[w*h];
   using(var box=new System.Drawing.Bitmap(110,80))
   using(var font=new System.Drawing.Font("Times New Roman",20,System.Drawing.FontStyle.Bold,System.Drawing.GraphicsUnit.Pixel))
   using(var g=System.Drawing.Graphics.FromImage(box)){
    g.Clear(System.Drawing.Color.Black);
    if(rails){
     g.DrawRectangle(System.Drawing.Pens.Gray,1,9,56,37);
     g.DrawLine(System.Drawing.Pens.Gray,0,4,100,4);
     g.DrawLine(System.Drawing.Pens.Gray,0,55,100,55);
    }
    g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
    using(var format=new System.Drawing.StringFormat()){
     format.Alignment=System.Drawing.StringAlignment.Center;
     format.LineAlignment=System.Drawing.StringAlignment.Center;
     g.DrawString(text,font,System.Drawing.Brushes.White,new System.Drawing.RectangleF(2,10,55,36),format);
    }
    if(arrow)g.FillPolygon(System.Drawing.Brushes.Gray,new[]{
     new System.Drawing.Point(69,26),new System.Drawing.Point(82,17),new System.Drawing.Point(82,22),
     new System.Drawing.Point(93,26),new System.Drawing.Point(93,34),new System.Drawing.Point(88,31),
     new System.Drawing.Point(82,30),new System.Drawing.Point(82,35)});
    for(int j=0;j<80;j++)for(int i=0;i<110;i++){
     int k=(y+j)*w+x+i;
     p[k]=box.GetPixel(i,j).R;
     if(duplicate)p[k+185]=p[k];
    }
   }
   var im=BitmapSource.Create(w,h,96,96,PixelFormats.Gray8,null,p,w);im.Freeze();
   return im;
  }
  static void Sequence(){
   var reader=new ChargeReader();
   var old=Counter("15",true,true);var current=Counter("14",true,true);
   if(reader.Read(old)!=15 || reader.Read(old)!=15)throw new Exception("stable valid counter");
   if(reader.Read(current)!=14)throw new Exception("changed counter");
   foreach(var missing in new[]{Counter("14",false,true),Counter("14",true,false),
                                Counter("14",true,true,true),Counter("",true,true),null}){
    if(reader.Read(missing)!=0)throw new Exception("stale charge count");
    if(reader.Read(old)!=15 || reader.Read(current)!=14)throw new Exception("counter did not recover");
   }
   var timer=Stopwatch.StartNew();
   for(int j=0;j<60;j++)if(reader.Read(current)!=14)throw new Exception("unstable reading");
   Console.WriteLine("ChargeReader stable counter {0:0.00} ms/frame",timer.Elapsed.TotalMilliseconds/60);
   System.Threading.Tasks.Parallel.For(0,8,i=>{
    int expected=i%2==0?15:14;
    if(reader.Read(i%2==0?old:current)!=expected)throw new Exception("parallel counter");
   });
  }
  internal static void Run(){
   Sequence();
   if(ChargeCount.TryRead(null)!=0)throw new Exception("null frame");
   int w=1280,h=720;
   var p=new byte[w*h];var black=BitmapSource.Create(w,h,96,96,PixelFormats.Gray8,null,p,w);black.Freeze();
   if(ChargeCount.TryRead(black)!=0)throw new Exception("blank frame");
   new Random(472).NextBytes(p);
   var noise=BitmapSource.Create(w,h,96,96,PixelFormats.Gray8,null,p,w);noise.Freeze();
   if(ChargeCount.TryRead(noise)!=0)throw new Exception("noise");
   for(int n=1;n<=30;n++){
    string s=n.ToString();
    if(ChargeCount.Repeated(s+" "+s+s,s.Length)!=n)throw new Exception("valid count "+n);
   }
   foreach(string invalid in new[]{"","0","1515","巧 15 15","151516","010101","-1-1-1","313131","1515155"})
    if(ChargeCount.Repeated(invalid,2)!=0)throw new Exception("ambiguous digits "+invalid);
   if(ChargeCount.Repeated("777",2)!=0 || ChargeCount.Repeated("121212",1)!=0)throw new Exception("wrong digit width");
   if(ChargeCount.TryRead(Counter("15",false,true))!=0)throw new Exception("missing Undo button");
   if(ChargeCount.TryRead(Counter("15",true,false))!=0)throw new Exception("missing frame");
   Console.WriteLine("ChargeCount parser and HUD rejection checks passed");
  }
  [STAThread] public static int Main(string[] args){
   try{
    Run();
    foreach(string file in args){
     if(file=="--sequence"){Sequence();continue;}
     if(file=="--digits"){
      for(int n=0;n<=31;n++){
       int count=ChargeCount.TryRead(Counter(n.ToString(),true,true));
       Console.WriteLine("synthetic {0}: {1}",n,count);
       if(count!=0 && (count!=n||n>30))throw new Exception("false digit");
      }
      continue;
     }
     var im=Load(file);var clock=Stopwatch.StartNew();
     var reader=new ChargeReader();
     int result=reader.Read(im);double first=clock.Elapsed.TotalMilliseconds;
     clock.Restart();
     for(int j=0;j<10;j++)if(reader.Read(im)!=result)throw new Exception("unstable real frame");
     Console.WriteLine("{0}  {1}  {2:0.00} ms first, {3:0.00} ms repeat",Path.GetFileName(file),result,first,clock.Elapsed.TotalMilliseconds/10);
    }
    return 0;
   }catch(Exception ex){Console.WriteLine(ex.Message);return 1;}
  }
 }
}

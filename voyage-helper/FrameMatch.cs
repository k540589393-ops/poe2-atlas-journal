using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 // Register two caller-supplied snapshots. A match maps old game pixels to
 // new game pixels, not WPF DIPs. No references to the frames are retained.
 internal static class FrameMatch {
  struct Feature {
   public int X,Y;
   public ulong A,B;
  }
  struct Vote {
   public int X,Y,Dx,Dy;
  }

  static byte[] Luma(BitmapSource src){
   int w=src.PixelWidth,h=src.PixelHeight;
   if(src.Format!=PixelFormats.Bgr32 && src.Format!=PixelFormats.Bgra32 && src.Format!=PixelFormats.Pbgra32)
    src=new FormatConvertedBitmap(src,PixelFormats.Bgr32,null,0);
   // Copy in strips to avoid allocating a second full-size BGRA image.
   byte[] grey=new byte[w*h],raw=new byte[w*4*64];
   for(int y=0;y<h;y+=64){
    int rows=Math.Min(64,h-y);
    src.CopyPixels(new Int32Rect(0,y,w,rows),raw,w*4,0);
    for(int i=0,n=w*rows;i<n;i++){
     int p=i*4;
     grey[y*w+i]=(byte)((raw[p]*29+raw[p+1]*150+raw[p+2]*77)>>8);
    }
   }
   return grey;
  }

  static bool World(int x,int y,int w,int h){
   // Discard the HUD, corner map and character. A fixed HUD is a strong
   // but misleading zero displacement when the world scrolls underneath.
   return x>w/20 && x<w-w/20 && y>h/11 && y<h*81/100 &&
    !(x>w*72/100 && y<h*38/100) && !(x<w/4 && y<h/6) &&
    (Math.Abs(x-w/2)>w/10 || Math.Abs(y-h/2)>h/7);
  }

  static int Diff(byte[] p,int k,int d){
   return Math.Abs(p[k]-p[k-d])+Math.Abs(p[k]-p[k+d]);
  }
  static int Box(byte[] p,int k,int w){
   return p[k]+p[k+1]+p[k+w]+p[k+w+1];
  }
  static Feature[] Features(byte[] p,int w,int h){
   // A fixed set of offset pairs yields a binary descriptor insensitive
   // to additive lighting changes. Only one corner per cell gets a vote.
   var rng=new Random(319);var offsets=new int[256];
   for(int i=0;i<offsets.Length;i++)offsets[i]=rng.Next(-15,16)*w+rng.Next(-15,16);
   var list=new List<Feature>();
   int side=Math.Max(12,(int)Math.Sqrt((long)w*h/1300.0));
   for(int y=17;y<h-17;y+=side)for(int x=17;x<w-17;x+=side){
    if(!World(x+side/2,y+side/2,w,h))continue;
    int best=14,k=0;
    int right=Math.Min(x+side,w-17),bottom=Math.Min(y+side,h-17);
    for(int j=y;j<bottom;j++)for(int i=x+j*w,end=right+j*w;i<end;i++){
     int s=Diff(p,i,3);
     if(s<=best)continue;
     s=Math.Min(s,Diff(p,i,3*w));
     if(s<=best)continue;
     s=Math.Min(s,Math.Min(Diff(p,i,2*w+2),Diff(p,i,2*w-2)));
     if(s>best){k=i;best=s;}
    }
    if(k==0)continue;
    var f=new Feature{X=k%w,Y=k/w};
    if(!World(f.X-16,f.Y-16,w,h)||!World(f.X+16,f.Y-16,w,h)||
       !World(f.X-16,f.Y+16,w,h)||!World(f.X+16,f.Y+16,w,h))continue;
    for(int i=0;i<128;i++){
     if(Box(p,k+offsets[2*i],w)<=Box(p,k+offsets[2*i+1],w))continue;
     if(i<64)f.A|=1UL<<i;else f.B|=1UL<<(i-64);
    }
    list.Add(f);
   }
   return list.ToArray();
  }

  static int Bits(ulong x){
   unchecked {
    x-=(x>>1)&0x5555555555555555UL;
    x=(x&0x3333333333333333UL)+((x>>2)&0x3333333333333333UL);
    return (int)((((x+(x>>4))&0x0F0F0F0F0F0F0F0FUL)*0x0101010101010101UL)>>56);
   }
  }
  static List<Vote> Votes(Feature[] a,Feature[] b){
   var votes=new List<Vote>();
   // Reject ambiguous nearest neighbours in both directions. Repeated
   // symbols and evenly tiled floors must not define a camera shift.
   int[] first=new int[b.Length],next=new int[b.Length],owner=new int[b.Length];
   for(int j=0;j<b.Length;j++)first[j]=next[j]=129;
   var candidates=new int[a.Length];
   for(int i=0;i<a.Length;i++){
    int best=129,second=129,which=-1;
    for(int j=0;j<b.Length;j++){
     int d=Bits(a[i].A^b[j].A)+Bits(a[i].B^b[j].B);
     if(d<best){second=best;best=d;which=j;}else if(d<second)second=d;
     if(d<first[j]){next[j]=first[j];first[j]=d;owner[j]=i;}else if(d<next[j])next[j]=d;
    }
    candidates[i]=best<=36 && best*5+5<=second*4 ? which : -1;
   }
   for(int i=0;i<a.Length;i++){
    int j=candidates[i];
    if(j>=0 && owner[j]==i && first[j]*5+5<=next[j]*4)
     votes.Add(new Vote{X=a[i].X,Y=a[i].Y,Dx=b[j].X-a[i].X,Dy=b[j].Y-a[i].Y});
   }
   return votes;
  }
  static bool Near(Vote a,Vote b,int r){
   return Math.Abs(a.Dx-b.Dx)<=r && Math.Abs(a.Dy-b.Dy)<=r;
  }
  static bool Consensus(List<Vote> votes,int w,int h,out int x,out int y){
   x=y=0;int best=0;var peak=new Vote();
   foreach(var v in votes){
    int n=0;
    foreach(var other in votes)if(Near(v,other,2))n++;
    if(n>best){best=n;peak=v;}
   }
   if(best<8 || best*3<votes.Count)return false;
   var xs=new List<int>();var ys=new List<int>();var bins=new HashSet<int>();
   int left=w,top=h,right=0,bottom=0;
   foreach(var v in votes){
    if(Near(peak,v,2)){
     xs.Add(v.Dx);ys.Add(v.Dy);bins.Add(v.X*9/w+9*(v.Y*7/h));
     left=Math.Min(left,v.X);right=Math.Max(right,v.X);
     top=Math.Min(top,v.Y);bottom=Math.Max(bottom,v.Y);
    }else if(!Near(peak,v,4)){
     int n=0;
     foreach(var t in votes)if(Near(v,t,2))n++;
     if(n>=6 && n*2>=best)return false;
    }
   }
   if(bins.Count<6 || right-left<w/5 || bottom-top<h/5)return false;
   xs.Sort();ys.Sort();x=xs[best/2];y=ys[best/2];
   return Math.Abs(x)<=w*.56 && Math.Abs(y)<=h*.56;
  }

  // Independently verify texture in the overlapping world area. Matching
  // icons alone can survive a scene change, a zoom or a large modal panel.
  static bool Verify(byte[] a,byte[] b,int w,int h,int x,int y){
   int eligible=0,agree=0,s=Math.Max(2,w/340);
   for(int row=0;row<8;row++)for(int col=0;col<12;col++){
    int n=0;double aa=0,ab=0,bb=0;
    for(int j=row*h/8;j<(row+1)*h/8;j+=s)for(int i=col*w/12;i<(col+1)*w/12;i+=s){
     if(!World(i,j,w,h)||!World(i+x,j+y,w,h))continue;
     int p=i+w*j,q=p+x+w*y;
     int u=a[p+4]-a[p-4]+a[p+3*w]-a[p-3*w];
     int v=b[q+4]-b[q-4]+b[q+3*w]-b[q-3*w];
     aa+=u*u;ab+=u*v;bb+=v*v;n++;
    }
    if(n<10 || Math.Max(aa,bb)<n*25)continue;
    eligible++;
    if(ab>0.46*Math.Sqrt(aa*bb))agree++;
   }
   // Zero motion is also the displacement of any fixed pop-up. Require
   // more terrain agreement before accepting a stationary shot.
   return agree>=6 && agree*10>=eligible*(x==0 && y==0?7:5);
  }

  internal static bool Try(BitmapSource before,BitmapSource after,out int dx,out int dy,out string reason){
   dx=dy=0;reason="缺少可对齐的画面，请重新读图。";
   if(before==null||after==null||!before.CheckAccess()||!after.CheckAccess())return false;
   reason="画面尺寸变化或超出可用范围，请重新读图。";
   int w=before.PixelWidth,h=before.PixelHeight;
   if(w!=after.PixelWidth||h!=after.PixelHeight||w<160||h<120||w>8192||h>8192||(long)w*h>21000000)return false;
   byte[] a,b;
   try{a=Luma(before);b=Luma(after);}
   catch(InvalidOperationException){reason="画面已失效，请重新读图。";return false;}
   reason="地形重合不足或视角已改变，请靠近上一处再读图。";
   var votes=Votes(Features(a,w,h),Features(b,w,h));
   int x,y;
   if(!Consensus(votes,w,h,out x,out y)||!Verify(a,b,w,h,x,y))return false;
   dx=x;dy=y;reason="";return true;
  }
 }
}

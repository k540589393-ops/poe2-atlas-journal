using System;
using System.Linq;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 // Only compare small patches centred on known map symbols. The terrain
 // underneath, the mouse preview and the centred player are not landmarks.
 internal static class MotionTrack {
  static BitmapSource Colour(BitmapSource src){
   if(src.Format==PixelFormats.Bgr32||src.Format==PixelFormats.Bgra32||src.Format==PixelFormats.Pbgra32)return src;
   return new FormatConvertedBitmap(src,PixelFormats.Bgr32,null,0);
  }
  static int Difference(int a,int b){
   return Math.Abs((a&255)-(b&255))+Math.Abs(((a>>8)&255)-((b>>8)&255))+Math.Abs(((a>>16)&255)-((b>>16)&255));
  }
  static bool Blue(int p){
   return (p&255)>140 && (p&255)-((p>>16)&255)>18 && ((p>>8)&255)>80;
  }
  // Interleave samples from the centre and edges. Stop testing a candidate
  // once the clipped colour error makes a match impossible.
  static readonly int[] grid={0,-3,3,-1,1,-2,2};
  static int Mark(BitmapSource before,BitmapSource after,IconHit p,int range,int[] roi,int[] patch,int[] votes,int bit){
   int w=before.PixelWidth,h=before.PixelHeight;
   int r=Math.Max(4,Math.Min(18,(p.Size*2+2)/5)),side=r*2+1;
   if(p.X<r||p.X+r>=w||p.Y<r||p.Y+r>=h)return 0;
   before.CopyPixels(new Int32Rect(p.X-r,p.Y-r,side,side),patch,side*4,0);
   int centre=patch[r*side+r];
   if(p.Kind==0&&!Blue(centre))return 0;
   int l=Math.Max(0,p.X-r-range),t=Math.Max(0,p.Y-r-range);
   int sw=Math.Min(w,p.X+r+range+1)-l,sh=Math.Min(h,p.Y+r+range+1)-t;
   int[] template=new int[49],offset=new int[49];
   int n=0,contrast=0,blue=0;
   for(int i=0;i<7;i++)for(int j=0;j<7;j++){
    int x=grid[j]*r/3,y=grid[(j*3+i)%7]*r/3;
    int v=patch[(r+y)*side+r+x];
    if(Difference(centre,v)>=105)contrast++;
    if(Blue(v))blue++;
    template[n]=v;offset[n++]=x+y*sw;
   }
   if(contrast<6||p.Kind==0&&blue<3)return 0;
   after.CopyPixels(new Int32Rect(l,t,sw,sh),roi,sw*4,0);
   int stride=range*2+1;
   for(int y=r;y<sh-r;y++){
    int pos=y*sw+r,cell=(y+t-p.Y+range)*stride+r+l-p.X+range;
    for(int x=r;x<sw-r;x++,pos++,cell++){
     if(p.Kind==0&&!Blue(roi[pos])||Difference(centre,roi[pos])>112)continue;
     int error=0,similar=0;
     for(int k=0;k<n;k++){
      int d=Difference(template[k],roi[pos+offset[k]]);
      error+=Math.Min(145,d);
      if(d<=70)similar++;
      if(k==9&&error>870||error>n*64)break;
     }
     if(error>n*64||similar<30)continue;
     // Each bit is an independent landmark. Keep the accumulated quality in
     // the upper bits so votes from repeated icons cannot stack twice.
     votes[cell]+=bit+((100-error/n)<<12);
    }
   }
   return 1;
  }
  static int Count(int bits){
   int n=0;for(bits&=4095;bits!=0;bits&=bits-1)n++;return n;
  }
  internal static bool Try(IslandScan last,BitmapSource current,out IslandScan result){
   result=null;
   if(last==null||last.Image==null||current==null||last.Icons.Count<4||
      last.Image.PixelWidth!=current.PixelWidth||last.Image.PixelHeight!=current.PixelHeight)return false;
   int s=last.Size;
   if(s<8||s>56)return false;
   int w=current.PixelWidth,h=current.PixelHeight,range=Math.Min(80,Math.Max(36,s*3)),stride=2*range+1;
   var before=Colour(last.Image);var after=Colour(current);
   var marks=last.Icons.Where(p=>p.Kind!=5&&p.Size>=8&&p.Size<=56&&!(p.X>w*.70&&p.Y<h*.35))
    .OrderByDescending(p=>p.Kind==0).ThenByDescending(p=>p.Score).Take(12).ToArray();
   if(marks.Length<4)return false;
   int[] roi=new int[(stride+36)*(stride+36)],patch=new int[37*37],votes=new int[stride*stride];
   int valid=0,blueBits=0;
   for(int i=0;i<marks.Length;i++){
    if(marks[i].Kind==0)blueBits|=1<<i;
    valid+=Mark(before,after,marks[i],range,roi,patch,votes,1<<i);
   }
   int peak=0,where=0,required=Math.Max(4,(valid*3+4)/5);
   for(int i=0;i<votes.Length;i++){
    if(votes[i]<=peak||Count(votes[i])<required||Count(votes[i]&blueBits)<2)continue;
    peak=votes[i];where=i;
   }
   if(peak==0)return false;
   int x=where%stride,y=where/stride;
   for(int i=0;i<votes.Length;i++){
    if((votes[i]>>12)*5<(peak>>12)*4||Count(votes[i])<3)continue;
    if(Math.Abs(i%stride-x)>2||Math.Abs(i/stride-y)>2)return false;
   }
   var matched=marks.Where((p,i)=>(peak&(1<<i))!=0).ToArray();
   if(matched.Max(p=>p.X)-matched.Min(p=>p.X)<s*3||matched.Max(p=>p.Y)-matched.Min(p=>p.Y)<s*2)return false;
   var scan=new IslandScan{Image=current};
   foreach(var p in last.Icons){
    int nx=p.X+x-range,ny=p.Y+y-range;
    if(nx<0||nx>=w||ny<0||ny>=h)continue;
    scan.Icons.Add(new IconHit{Kind=p.Kind,X=nx,Y=ny,Size=p.Size,Score=p.Score});
   }
   if(scan.Size==0||scan.Icons.Count<4)return false;
   result=scan;return true;
  }
 }
}

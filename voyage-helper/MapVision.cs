using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 internal sealed class IconHit {
  internal int X,Y,Kind,Score,Size;
  internal Point Position {get{return new Point(X,Y);}}
  internal string Label {get{return MapVision.Names[Kind];}}
 }
 internal static partial class MapVision {
  internal static readonly string[] Names={"残片","通货","金色通货","特殊 X","地下区","引爆器"};
  static readonly int[] widths={20,20,20,16,18,26};
  static readonly int[] minimum={35,33,32,34,34,27};
  internal static List<IconHit> Find(BitmapSource bitmap){
   int w=bitmap.PixelWidth,h=bitmap.PixelHeight;
   if(w<80||h<80||w>8192||h>8192||w*h>21000000)return new List<IconHit>();
   if(bitmap.Format!=PixelFormats.Bgr32&&bitmap.Format!=PixelFormats.Bgra32)
    bitmap=new FormatConvertedBitmap(bitmap,PixelFormats.Bgr32,null,0);
   var raw=new int[w*h];bitmap.CopyPixels(raw,4*w,0);
   var blue=Detect(raw,w,h,0,new[]{20,16,24,13,28,32,36});
   if(blue.Count<3)return new List<IconHit>();
   var sizes=blue.Select(a=>a.Size).OrderBy(x=>x).ToArray();
   int width=sizes[sizes.Length/2];
   blue.RemoveAll(m=>Math.Abs(m.Size-width)>width*.28);
   if(blue.Count<3||blue.Max(m=>m.X)-blue.Min(m=>m.X)<width*3||
       blue.Max(m=>m.Y)-blue.Min(m=>m.Y)<width*2)return new List<IconHit>();
   // A corner minimap has a different origin from a centred Tab map.
   if(blue.Count(m=>m.X>w*.70&&m.Y<h*.35)>=blue.Count-1)return new List<IconHit>();
   foreach(int i in new[]{2,1,3,4,5}){
    int expected=(int)Math.Round(width*widths[i]/20.0);
    // The small metal frame is sensitive to one-pixel scale differences.
    // Search extra scales around the player without multiplying full-screen work.
    var hits=Detect(raw,w,h,i,i==5?
     new[]{expected,expected-2,expected+2,expected-1,expected+1,expected-4,expected+4}:
     new[]{expected,expected-2,expected+2});
    foreach(var p in hits){
     if(i==5&&p.Score>=31&&Math.Abs(p.X-w/2)<width*4&&Math.Abs(p.Y-h/2)<width*4){
      // A high-confidence metallic frame wins over a weak reward response
      // at the same location. Keep the blue scale references untouched.
      blue.RemoveAll(b=>b.Kind>0&&b.Kind<5&&b.Score<=minimum[b.Kind]+1&&Near(p,b,width*.55));
     }
     if(blue.Any(b=>Near(p,b,width*.55)))continue;
     blue.Add(p);
    }
   }
   return blue;
  }
  // The detonator is a dark metal frame, not a reward glint. Verify broad
  // neutral edges and a shaded base separately before using it as the origin.
  static bool Metal(int[] pixels,int w,int i,int s){
   int n=0,shade=0,neutral=0,shine=0;
   int r=s*3/8;
   for(int y=-r;y<=r;y++)for(int x=-r;x<=r;x++){
    int p=pixels[i+y*w+x],b=p&255,g=(p>>8)&255,red=(p>>16)&255;
    n++;
    if(g<56&&(x>r/3||y>=r/2))shade++;
    if(Math.Abs(b-red)<16&&Math.Abs(g-red)<13){
     neutral++;if(g>113)shine++;
    }
   }
   return shade*5>n&&neutral*2>n&&shine*32>n;
  }
  internal static bool Near(IconHit a,IconHit b,double r){
   return (a.X-b.X)*(a.X-b.X)+(a.Y-b.Y)*(a.Y-b.Y)<r*r;
  }
  static int Offset(int x,int y,int size,int w){
   return (int)Math.Floor(x*size/20.0)+w*(int)Math.Floor(y*size/20.0);
  }
  static List<IconHit> Detect(int[] data,int w,int h,int k,int[] sizes){
   var hits=new List<IconHit>();
   var f=features[k];
   var tests=new List<int[]>();
   foreach(int size in sizes){
    var arr=new int[f.Length/3];
    for(int i=0;i<f.Length;i+=6){
     arr[i/3]=Offset(f[i],f[i+1],size,w);
     arr[i/3+1]=Offset(f[i+2],f[i+3],size,w);
    }
    tests.Add(arr);
   }
   int margin=sizes.Max()/2+3;
   for(int y=margin;y<h-margin;y++)for(int x=margin;x<w-margin;x++){
    if(y>h*.858&&(x>w*.63||x<w*.32)||y<h*.086&&x<w*.46)continue;
    int idx=y*w+x,v=data[idx],b=v&255,g=(v>>8)&255,r=(v>>16)&255;
    switch(k){
     case 0:if(b<185||g<118||b-r<28||b<g)continue;break;
     case 1:if(r<84||r>180||r-b<37||r-g>48||g<65)continue;break;
     case 2:if(r<170||r-b<98||g<113)continue;break;
     case 3:if(b<137||b-r<9||b-g>45||g<110)continue;break;
     case 4:if(b<203||g<185||r<148)continue;break;
     case 5:if(b<60||b>156||Math.Abs(b-r)>36||Math.Abs(b-g)>24)continue;break;
    }
    int top=minimum[k]-1,sz=0;
    int scales=k==5&&(Math.Abs(x-w/2)>sizes[0]*4||Math.Abs(y-h/2)>sizes[0]*4)?3:sizes.Length;
    for(int t=0;t<scales;t++){
     int misses=0;
     var a=tests[t];
     for(int i=0;i<40;i++){
      int p=data[idx+a[2*i]],q=data[idx+a[2*i+1]];
      int db=(p&255)-(q&255),dg=((p>>8)&255)-((q>>8)&255),dr=((p>>16)&255)-((q>>16)&255);
      int c=f[6*i+4],delta=c==0?((db+dr+2*dg)>>2):c==1?db-dr:dg-dr;
      if(delta<=f[6*i+5]&&++misses>=40-top)break;
      if(i==7&&misses>4){misses=40;break;}
     }
     if(40-misses>top){top=40-misses;sz=sizes[t];}
    }
    if(sz==0||k==5&&!Metal(data,w,idx,sz))continue;
    hits.Add(new IconHit{X=x,Y=y,Kind=k,Size=sz,Score=top});
    if(hits.Count>5000)return new List<IconHit>();
   }
   var accepted=new List<IconHit>();
   foreach(var p in hits.OrderByDescending(z=>z.Score)){
    if(!accepted.Any(b=>Near(p,b,Math.Max(p.Size,b.Size)*.65)))accepted.Add(p);
    if(accepted.Count>=80)break;
   }
   return accepted;
  }
 }
}

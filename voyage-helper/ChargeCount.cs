using System;
using System.Drawing;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings {
 // Read the number only inside a verified charge counter. No screen reads,
 // no text from chat or from other HUD counters. Call from a worker thread.
 internal static class ChargeCount {
  internal static int Repeated(string line,int count){
   if(String.IsNullOrEmpty(line) || (count!=1&&count!=2))return 0;
   string text=line.Replace(" ","");
   if(text.Length!=3*count || text[0]=='0')return 0;
   string group=text.Substring(0,count);
   if(text!=group+group+group)return 0;
   int result=0;
   foreach(char c in group){
    if(c<'0'||c>'9')return 0;
    result=result*10+(c-'0');
   }
   return result<=30?result:0;
  }

  internal sealed class Panel {
   int Width,Height,X,Y,W,H;
   byte[] P,raw,digits;
   int oldValue,oldX,oldY,oldW,oldH,oldCount,sourceW,sourceH;
   internal void Forget(){oldValue=0;digits=null;}
   internal void ClearScratch(){
    if(raw!=null)Array.Clear(raw,0,raw.Length);
    if(P!=null)Array.Clear(P,0,P.Length);
   }
   internal int Scan(BitmapSource image){
    if(image.Format!=PixelFormats.Bgr32 && image.Format!=PixelFormats.Bgra32 && image.Format!=PixelFormats.Pbgra32)
     image=new FormatConvertedBitmap(image,PixelFormats.Bgr32,null,0);
    int w=image.PixelWidth,h=image.PixelHeight;
    Width=w*55/100; Height=h/4;
    if(sourceW!=w || sourceH!=h){
     Forget();sourceW=w;sourceH=h;
     raw=new byte[Width*Height*4];P=new byte[Width*Height];
    }
    image.CopyPixels(new System.Windows.Int32Rect(w-Width,h-Height,Width,Height),raw,Width*4,0);
    for(int j=0,i=0;j<P.Length;j++,i+=4)P[j]=(byte)((raw[i]*29+raw[i+1]*150+raw[i+2]*77)>>8);
    return Find(h);
   }
   int At(int x,int y){return P[y*Width+x];}
   int Spot(int x,int y){
    return At(X+(x*W+27)/55,Y+(y*H+18)/36);
   }
   int Rail(int y0,int y1){
    int max=0;
    for(int y=y0;y<=y1;y++){
     int s=0;
     for(int x=X;x<X+W*17/10;x++)s+=At(x,y);
     max=Math.Max(max,s);
    }
    return max*10/(W*17);
   }
   bool Outline(int left,int y,int width){
    X=left;W=width;
    if(X<W/4 || X+2*W>=Width)return false;
    int x=X+W/6,a=y,b=y;
    while(a>=0&&At(x,a)<25)a--;
    while(b<Height&&At(x,b)<25)b++;
    Y=a+1;H=b-Y;
    if(10*H<5*W || 10*H>8*W || Y<H/2 || b+H>=Height)return false;
    int above=Height-(Y+H/2);
    if(above<4*H || above>7*H)return false;
    x=X+W*5/6;
    for(int j=Y+2;j<b-2;j++)if(At(x,j)>30)return false;
    int sides=0;
    for(int j=Y;j<b;j++){
     int l=0,r=0;
     for(int i=0;i<=W/17;i++){
      l=Math.Max(l,At(X-1-i,j));r=Math.Max(r,At(X+W+i,j));
     }
     if(l>39&&r>39)sides++;
    }
    if(sides*4<H*3||Rail(Y-H/3,Y-1)<67||Rail(b+1,b+H/2)<67)return false;
    // The curved Undo arrow immediately to the right must be present.
    int lit=0,dark=0;
    int[] on={77,13,76,16,81,16,85,17,88,19,78,20};
    int[] off={72,9,84,9,69,22,80,26,83,24,69,11};
    for(int i=0;i<on.Length;i+=2){
     if(Spot(on[i],on[i+1])>=42)lit++;
     if(Spot(off[i],off[i+1])<35)dark++;
    }
    return lit>=5 && dark>=5;
   }
   int Digits(){
    int x0=W,x1=-1,y0=H,y1=-1,n=0,max=0;
    for(int j=2;j<H-2;j++)for(int i=2;i<W-2;i++){
     int v=At(X+i,Y+j);max=Math.Max(max,v);
     if(v<=65)continue;
     n++;x0=Math.Min(x0,i);x1=Math.Max(x1,i);y0=Math.Min(y0,j);y1=Math.Max(y1,j);
    }
    if(max<148 || n*100<W*H || n*10>W*H || Math.Abs(x0+x1-W)>.13*W || Math.Abs(y0+y1-H)>.16*H)return 0;
    if((y1-y0+1)<.23*H || (y1-y0+1)>.57*H)return 0;
    if(x1-x0+1<.23*W)return 1;
    return x1-x0+1>.25*W && x1-x0+1<.46*W?2:0;
   }
   int Find(int h){
    int min=Math.Max(26,h/45),max=h/16;
    int count=0,left=0,top=0,width=0,height=0;
    for(int y=Height/8;y<Height*4/5;y+=2){
     int x=0;
     while(x<Width){
      while(x<Width&&At(x,y)>=25)x++;
      int start=x;while(x<Width&&At(x,y)<25)x++;
      int len=x-start;
      if(len<min||len>max||!Outline(start,y,len))continue;
      if(count!=0 && Math.Abs(X-left)<3 && Math.Abs(Y-top)<3)continue;
      int found=Digits();
      if(found==0)continue;
      if(count!=0)return 0;
      count=found;left=X;top=Y;width=W;height=H;
     }
    }
    if(count==0)return 0;
    X=left;Y=top;W=width;H=height;
    // Revalidate the entire panel first, including the Undo arrow and
    // uniqueness. Cache just the OCR input pixels, never a full frame.
    if(oldValue!=0 && oldCount==count && X==oldX && Y==oldY && W==oldW && H==oldH && SamePixels())
     return oldValue;
    Forget();
    int value=Read(count,136);
    if(value==0 && count==1)value=Read(count,92);
    if(value<0)return 0;
    if(value!=0){
     digits=new byte[W*H];
     for(int y=0;y<H;y++)Buffer.BlockCopy(P,(Y+y)*Width+X,digits,y*W,W);
     oldX=X;oldY=Y;oldW=W;oldH=H;oldCount=count;oldValue=value;
    }
    return value;
   }
   bool SamePixels(){
    for(int j=0;j<H;j++){
     int k=(Y+j)*Width+X;
     for(int i=0;i<W;i++)if(P[k+i]!=digits[j*W+i])return false;
    }
    return true;
   }
   int Read(int count,int lineH){
    int value=0;
    // Tiny isolated numbers can be ignored by the Windows engine. Lay
    // out three copies as one text line and require exact agreement for
    // both polarities. Never reconstruct dropped or ambiguous digits.
    for(int pass=0;pass<2;pass++){
     using(var crop=new Bitmap(W,H,System.Drawing.Imaging.PixelFormat.Format32bppArgb)){
      for(int j=0;j<H;j++)for(int i=0;i<W;i++){
       int v=At(X+i,Y+j);
       if(pass==1)v=255-Math.Min(255,v*2);
       crop.SetPixel(i,j,System.Drawing.Color.FromArgb(v,v,v));
      }
      int slot=(int)(.49*W*lineH/H);
      string text;
      using(var line=new Bitmap(3*slot+lineH,lineH,System.Drawing.Imaging.PixelFormat.Format32bppArgb)){
       using(var g=Graphics.FromImage(line)){
        g.Clear(pass==1?System.Drawing.Color.White:System.Drawing.Color.Black);
        g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
        for(int i=0;i<3;i++)
         g.DrawImage(crop,new Rectangle(i*slot+lineH/2,0,slot,lineH),W/4,1,W/2,H-2,GraphicsUnit.Pixel);
       }
       text=LocalOcr.Read(line).GetAwaiter().GetResult();
      }
      int result=Repeated(text,count);
      if(result==0)return 0;
      if(value!=0 && value!=result)return -1;
      value=result;
     }
    }
    return value;
   }
  }
  internal static int TryRead(BitmapSource image){
   return new ChargeReader().Read(image);
  }
 }
 // One reader per sequence. Calls serialize; pass frozen bitmaps to a
 // background worker. Changed digits require synchronous local OCR.
 internal sealed class ChargeReader {
  readonly ChargeCount.Panel panel=new ChargeCount.Panel();
  internal int Read(BitmapSource image){
   lock(panel){
    int value=0;
    try{
     if(image==null||!image.CheckAccess())return 0;
     int h=image.PixelHeight,w=image.PixelWidth;
     if(h<480||w<640||h>8192||w>8192||(long)w*h>21000000)return 0;
     value=panel.Scan(image);
     return value;
    }
    catch(InvalidOperationException){return 0;}
    finally{
     if(value==0)panel.Forget();
     panel.ClearScratch();
    }
   }
  }
 }
}

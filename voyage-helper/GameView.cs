using System;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Threading.Tasks;

namespace Soundings {
 internal sealed class ViewRect {
  internal IntPtr Handle;
  internal Rectangle Bounds;
  internal Point Mouse;
  internal bool Compatible(ViewRect a){return a!=null&&Handle==a.Handle&&Bounds.Size==a.Bounds.Size;}
 }
 // Manual capture or a user-started foreground-only tracking session.
 // Never send input. Refuse a different client even if both are games.
 internal static class GameView {
  [StructLayout(LayoutKind.Sequential)] struct Bounds {public int Left,Top,Right,Bottom;}
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int max);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hwnd,out Bounds r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd,ref Point p);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out Point p);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd,uint flags);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint process);
  internal static bool Front(out IntPtr h){
   h=GetForegroundWindow();
   return IsGame(h);
  }
  internal static bool IsGame(IntPtr h){
   if(h==IntPtr.Zero)return false;
   var title=new StringBuilder(160);
   GetWindowText(h,title,title.Capacity);
   var name=title.ToString().Trim().Replace('：',':').Replace(" ","");
   if(name!="流放之路:降临"&&name!="PathofExile2"&&name!="流放之路2")return false;
   uint pid;
   if(GetWindowThreadProcessId(h,out pid)==0)return false;
   try{
    using(var p=System.Diagnostics.Process.GetProcessById((int)pid))
     return p.ProcessName.StartsWith("PathOfExile",StringComparison.OrdinalIgnoreCase);
   }catch{return false;}
  }
  internal static Rectangle Around(Rectangle area,Point pt){
   int width=Math.Min(area.Width,Math.Min(1960,Math.Max(990,(int)(area.Height*1.12))));
   int height=Math.Min(area.Height,Math.Min(1410,Math.Max(740,(int)(area.Height*.84))));
   int x=Math.Max(area.Left,Math.Min(area.Right-width,pt.X-width/2));
   int y=Math.Max(area.Top,Math.Min(area.Bottom-height,pt.Y-height/2));
   return new Rectangle(x,y,width,height);
  }
  internal static ViewRect Active(){
   IntPtr prev=IntPtr.Zero,h;
   try{
    if(!Front(out h))return null;
    try{prev=SetThreadDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){}
    var p=new Point();Bounds b;Point m;
    if(!GetClientRect(h,out b)||!ClientToScreen(h,ref p)||!GetCursorPos(out m))return null;
    var rect=new Rectangle(p.X,p.Y,b.Right-b.Left,b.Bottom-b.Top);
    if(rect.Width<350||rect.Height<250)return null;
    return new ViewRect{Handle=h,Bounds=rect,Mouse=new Point(m.X-rect.Left,m.Y-rect.Top)};
   }finally{if(prev!=IntPtr.Zero)SetThreadDpiAwarenessContext(prev);}
  }
  internal static Bitmap Once(){ViewRect unused;return Once(false,out unused);}
  internal static Bitmap Once(bool whole,out ViewRect frame,IntPtr owner=default(IntPtr),IntPtr overlay=default(IntPtr)){
   frame=null;
   IntPtr prev=IntPtr.Zero;
   try{
    try{prev=SetThreadDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){}
    IntPtr h;
    if(!Front(out h))throw new InvalidOperationException(whole?"没检测到前台游戏。请先切回游戏，展开 Tab 地图再读。":"请切回国服游戏窗口，把鼠标放在流言或遗物上再读。");
    if(owner!=IntPtr.Zero&&owner!=h)throw new InvalidOperationException("游戏窗口已更换，请重新开始。");
    var top=new Point();Bounds b;Point mouse=new Point();
    if(!GetClientRect(h,out b)||!ClientToScreen(h,ref top)||(!whole&&!GetCursorPos(out mouse)))
     throw new InvalidOperationException("无法定位游戏窗口，请改用窗口化或无边框。");
    var client=new Rectangle(top.X,top.Y,b.Right-b.Left,b.Bottom-b.Top);
    var monitor=whole?System.Windows.Forms.Screen.FromRectangle(client):System.Windows.Forms.Screen.FromPoint(mouse);
    var area=Rectangle.Intersect(client,monitor.Bounds);
    if(area.Width<350||area.Height<250)throw new InvalidOperationException("游戏可见范围太小，请先恢复窗口。");
    if(!whole&&!area.Contains(mouse))
     throw new InvalidOperationException("鼠标需停在游戏窗口里面。");
    var crop=whole?area:Around(area,mouse);
    if(whole&&area!=client)throw new InvalidOperationException("游戏窗口应完整显示在一个屏幕内。也可在布点地图里粘贴截图。");
    frame=new ViewRect{Handle=h,Bounds=client};
    if(crop.Width>8192||crop.Height>8192||(long)crop.Width*crop.Height>21000000)throw new InvalidOperationException("画面过大，请框选地图后粘贴。");
    foreach(int i in new[]{1,crop.Width/2,crop.Width-2})
     foreach(int j in new[]{1,crop.Height/2,crop.Height-2}){
      var topWindow=GetAncestor(WindowFromPoint(new Point(crop.X+i,crop.Y+j)),2);
      if(topWindow!=h&&(overlay==IntPtr.Zero||topWindow!=overlay))
       throw new InvalidOperationException("游戏画面被遮挡。请把助手移到副屏，或改用「读截图」。");
     }
    var bmp=new Bitmap(crop.Width,crop.Height,PixelFormat.Format32bppArgb);
    try{
     if(h!=GetForegroundWindow())throw new InvalidOperationException("窗口已切换，取消本次读取。");
     using(var g=Graphics.FromImage(bmp))g.CopyFromScreen(crop.Location,Point.Empty,crop.Size,CopyPixelOperation.SourceCopy);
     if(h!=GetForegroundWindow())throw new InvalidOperationException("窗口已切换，丢弃本次读取。");
     return bmp;
    }catch{bmp.Dispose();throw;}
   }finally{if(prev!=IntPtr.Zero)SetThreadDpiAwarenessContext(prev);}
  }
  // A second OCR pass is a contrast variant of exactly the same crop.
  internal static Bitmap Enhance(Bitmap src){
   double factor=Math.Min(1.65,2350.0/Math.Max(src.Width,src.Height));
   var image=new Bitmap(Math.Max(1,(int)(src.Width*factor)),Math.Max(1,(int)(src.Height*factor)),PixelFormat.Format32bppArgb);
   using(var g=Graphics.FromImage(image))
   using(var attr=new ImageAttributes()){
    g.InterpolationMode=InterpolationMode.HighQualityBicubic;
    var m=new ColorMatrix(new[]{
     new[]{-.48f,-.48f,-.48f,0,0},new[]{-.95f,-.95f,-.95f,0,0},new[]{-.22f,-.22f,-.22f,0,0},
     new[]{0f,0,0,1,0},new[]{1.34f,1.34f,1.34f,0,1}});
    attr.SetColorMatrix(m);
    g.DrawImage(src,new Rectangle(0,0,image.Width,image.Height),0,0,src.Width,src.Height,GraphicsUnit.Pixel,attr);
   }
   return image;
  }
  internal static async Task<SailingScan> Interpret(Bitmap image,int damage){
   var a=SailingScan.Parse(await LocalOcr.Read(image),damage);
   if(a.Matches.Count>=3||(!String.IsNullOrEmpty(a.Prefix)&&!String.IsNullOrEmpty(a.Risk)))return a;
   using(var improved=Enhance(image)){
    var b=SailingScan.Parse(await LocalOcr.Read(improved),damage);
    foreach(int i in b.Matches)if(!a.Matches.Contains(i))a.Matches.Add(i);
    foreach(int i in b.Possible)if(!a.Possible.Contains(i))a.Possible.Add(i);
    a.Possible.RemoveAll(i=>a.Matches.Contains(i));
    if(String.IsNullOrEmpty(a.Risk))a.Risk=b.Risk;
    foreach(var reward in b.Rewards)if(!a.Rewards.Contains(reward)&&a.Rewards.Count<12)a.Rewards.Add(reward);
    foreach(var rune in b.FoundRunes)if(!a.FoundRunes.Contains(rune))a.FoundRunes.Add(rune);
    if(String.IsNullOrEmpty(a.Prefix))a.Prefix=b.Prefix;
    else if(!String.IsNullOrEmpty(b.Prefix)&&a.Prefix!=b.Prefix)a.Prefix="";
   }
   return a;
  }
 }
}

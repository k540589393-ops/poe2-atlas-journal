using System;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;

namespace Soundings {
 internal sealed partial class Desk {
  sealed class Board:FrameworkElement {
   readonly Desk host;
   readonly Typeface face=new Typeface(new FontFamily("Microsoft YaHei UI"),FontStyles.Normal,FontWeights.Bold,FontStretches.Normal);
   static readonly Brush stage=B("#112F39"),water=B("#1C464C"),sand=B("#FFCE7C"),mint=B("#7BE6BF"),paper=B("#F9F5E9"),coral=B("#FF927D");
   static readonly Pen stripe=new Pen(water,1),thread=new Pen(mint,2.7),edge=new Pen(stage,1.8),gold=new Pen(sand,1.5);
   internal Board(Desk desk){
    host=desk;ClipToBounds=true;Cursor=Cursors.Cross;Focusable=true;
    MouseLeftButtonDown+=(s,e)=>{Focus();host.MapClick(this,e.GetPosition(this),false);e.Handled=true;};
    MouseRightButtonDown+=(s,e)=>{host.MapClick(this,e.GetPosition(this),true);e.Handled=true;};
    MouseMove+=(s,e)=>{
     if(!moving||!IsMouseCaptured||e.LeftButton!=MouseButtonState.Pressed)return;
     var pt=Local(e.GetPosition(this));if(!pt.HasValue)return;
     if(!dragging&&(pt.Value-down).Length*Scale<3)return;
     if(!dragging){host.Backup();host.sheet.DropPlan();dragging=true;}
     var p=host.sheet;
     if(dragIndex<0)p.Origin=pt;else if(dragIndex<p.Pins.Count){p.Pins[dragIndex].X=pt.Value.X;p.Pins[dragIndex].Y=pt.Value.Y;}
     InvalidateVisual();
    };
    MouseLeftButtonUp+=(s,e)=>{if(IsMouseCaptured)ReleaseMouseCapture();};
    LostMouseCapture+=(s,e)=>{moving=false;if(dragging)host.ChartUpdate();dragging=false;};
   }
   bool moving,dragging;
   int dragIndex;
   Point down;
   internal void MovePin(int i,Point pt){dragIndex=i;down=pt;moving=true;dragging=false;CaptureMouse();}
   internal double Scale{get{return Math.Min(ActualWidth/host.sheet.W,ActualHeight/host.sheet.H);}}
   double X{get{return (ActualWidth-Scale*host.sheet.W)/2;}}
   double Y{get{return (ActualHeight-Scale*host.sheet.H)/2;}}
   internal Point? Local(Point q){
    if(Scale<=0)return null;
    double x=(q.X-X)/Scale,y=(q.Y-Y)/Scale;
    if(x<0||y<0||x>=host.sheet.W||y>=host.sheet.H)return null;
    return new Point(Math.Min(x,host.sheet.W-1),Math.Min(y,host.sheet.H-1));
   }
   internal Point Canvas(double x,double y){return new Point(x*Scale+X,y*Scale+Y);}
   void Caption(DrawingContext dc,string msg,Point p,Brush b,double size=12){
    var f=new FormattedText(msg,CultureInfo.CurrentCulture,FlowDirection.LeftToRight,face,size,b,VisualTreeHelper.GetDpi(this).PixelsPerDip);
    dc.DrawText(f,new Point(p.X-f.Width/2,p.Y-f.Height/2));
   }
   void Range(DrawingContext d,Vector pan){
    var z=host.RangeNow();if(z==null)return;
    var start=z.Start+pan;var aim=z.Aim+pan;
    var pen=new Pen(sand,1.6){DashStyle=new DashStyle(new double[]{3,2},0)};
    d.DrawGeometry(B("#6944CBFF"),new Pen(B("#88DAFF"),1),
      z.At(Canvas(aim.X,aim.Y),Scale));
    d.DrawEllipse(null,pen,Canvas(start.X,start.Y),z.Reach*Scale,z.Reach*Scale);
   }
   void ShowNext(DrawingContext d,AtlasSheet s,Rect area){
    var nav=s.Nav;var target=nav.Current(s);var p=Canvas(target.X,target.Y);
    d.DrawImage(nav.Last.Image,area);
    d.DrawRectangle(B("#35000A0D"),null,area);
    var mid=Canvas(s.W*.5,s.H*.5);
    if(host.Following&&host.follow.Lost){
     d.DrawRectangle(B("#A009212A"),null,area);
     Caption(d,host.follow.Paused?"已暂停 · 切回游戏恢复":"正在核对地图与进度",mid,paper,15);
     return;
    }
    if(!area.Contains(p)){
     Caption(d,"目标在画面外，向"+host.DirectionTo(target)+"移动后按 F7",mid,paper,15);
     return;
    }
    var previous=s.Origin.Value;
    if(s.Placed>0){var a=s.Plan.Steps[s.Placed-1];previous=new Point(a.X,a.Y);}
    previous+=nav.Pan;
    var start=Canvas(previous.X,previous.Y);
    Range(d,nav.Pan);
    d.DrawLine(new Pen(stage,4.5),start,p);d.DrawLine(new Pen(sand,2),start,p);
    d.DrawEllipse(sand,edge,start,4,4);
    var r=nav.Radius*Scale;
    d.DrawEllipse(B("#1982FFB4"),new Pen(B("#82FFB4"),1.5),p,r,r);
    var ink=new Pen(stage,4.5);
    var light=new Pen(mint,2);
    foreach(var pen in new[]{ink,light}){
     d.DrawLine(pen,new Point(p.X-14,p.Y),new Point(p.X+14,p.Y));
     d.DrawLine(pen,new Point(p.X,p.Y-14),new Point(p.X,p.Y+14));
    }
    d.DrawEllipse(paper,edge,p,3.5,3.5);
    var label=new Point(Math.Max(area.Left+62,Math.Min(area.Right-62,p.X)),p.Y-area.Top>60?p.Y-40:p.Y+40);
    d.DrawRoundedRectangle(stage,new Pen(mint,1),new Rect(label.X-60,label.Y-12,120,24),6,6);
    Caption(d,"第 "+(s.Placed+1)+" 颗 · "+host.DirectionTo(target),label,mint,13);
   }
   protected override void OnRender(DrawingContext d){
    var s=host.sheet;var bounds=new Rect(0,0,ActualWidth,ActualHeight);
    d.DrawRectangle(stage,null,bounds);
    if(Scale<=0)return;
    var area=new Rect(X,Y,Scale*s.W,Scale*s.H);
    d.PushClip(new RectangleGeometry(area));
    if(host.NextOnly){ShowNext(d,s,area);d.Pop();return;}
    if(s.Photo!=null){
     d.DrawImage(s.Photo,area);d.DrawRectangle(B("#26000A0D"),null,area);
     if(s.PreviewScan!=null&&s.Pins.Count==0){
      var outline=new Pen(mint,1.4);
      foreach(var icon in s.PreviewScan.Icons.Where(i=>i.Kind!=5))
       d.DrawEllipse(null,outline,Canvas(icon.X,icon.Y),6,6);
     }
    }else{
     for(double x=X;x<area.Right;x+=30)d.DrawLine(stripe,new Point(x,Y),new Point(x,area.Bottom));
     for(double y=Y;y<area.Bottom;y+=30)d.DrawLine(stripe,new Point(X,y),new Point(area.Right,y));
     if(!s.Origin.HasValue&&s.Pins.Count==0){
      Caption(d,"在游戏里展开 Tab 地图，按 F7",Canvas(s.W/2,s.H*.46),paper,16);
      Caption(d,"也可点上方「3 秒扫岛」后切回游戏",Canvas(s.W/2,s.H*.58),mint,12);
     }
    }
    foreach(var p in s.Pins.Where(x=>x.Avoid))d.DrawEllipse(B("#40F7543C"),new Pen(coral,1),Canvas(p.X,p.Y),host.ChartRadius*Scale,host.ChartRadius*Scale);
    if(s.Origin.HasValue){
     Point origin=Canvas(s.Origin.Value.X,s.Origin.Value.Y);
     if(s.Ready){
      Range(d,new Vector());
      var last=origin;
      for(int i=0;i<s.Plan.Steps.Count;i++){
       var charge=s.Plan.Steps[i];var pos=Canvas(charge.X,charge.Y);
       bool current=i==s.Placed;
       d.DrawEllipse(B(current?"#387BE6BF":"#147BE6BF"),current?new Pen(mint,1.8):new Pen(B("#707BE6BF"),1),pos,host.ChartRadius*Scale,host.ChartRadius*Scale);
       d.DrawLine(new Pen(stage,5),last,pos);d.DrawLine(i<s.Placed?new Pen(B("#688986"),2.7):thread,last,pos);
       last=pos;
      }
     }else{
      var pen=new Pen(B("#7DFFCE7C"),1){DashStyle=DashStyles.Dash};
      double reach=s.Nav==null?host.ChartReach:s.Nav.FirstReach;
      d.DrawEllipse(null,pen,origin,reach*Scale,reach*Scale);
     }
     d.DrawEllipse(sand,edge,origin,11,11);Caption(d,s.Nav!=null&&s.Nav.ByPosition?"估":"起",origin,stage,12);
    }
    for(int i=0;i<s.Pins.Count;i++){
     var p=s.Pins[i];var pt=Canvas(p.X,p.Y);
     Brush color=p.Avoid?coral:p.Finish?sand:p.Boost>0?B("#98C8FF"):paper;
     if(s.Selected==i)d.DrawEllipse(null,gold,pt,14,14);
     d.DrawRoundedRectangle(color,edge,new Rect(pt.X-9,pt.Y-9,18,18),4,4);
     Caption(d,AtlasSheet.Id(i),pt,stage);
     if(p.Avoid||p.Finish||p.Boost>0){
      var c=new Point(pt.X,pt.Y<Y+32?pt.Y+19:pt.Y-19);
      d.DrawRoundedRectangle(stage,null,new Rect(c.X-15,c.Y-8,30,16),5,5);
      Caption(d,p.Avoid?"禁炸":p.Finish?"终点":"+"+p.Boost,c,color,10);
     }
    }
    var occupied=s.Pins.Select(p=>Canvas(p.X,p.Y)).ToList();
    occupied.AddRange(s.Pins.Where(p=>p.Avoid||p.Boost>0||p.Finish).Select(p=>{var pt=Canvas(p.X,p.Y);pt.Offset(0,pt.Y<Y+32?19:-19);return pt;}));
    if(s.Origin.HasValue)occupied.Add(Canvas(s.Origin.Value.X,s.Origin.Value.Y));
    if(s.Ready)for(int i=0;i<s.Plan.Steps.Count;i++){
     var c=s.Plan.Steps[i];var pt=Canvas(c.X,c.Y);
     var label=pt;
     if(occupied.Any(q=>(pt-q).Length<22)||!area.Contains(new Rect(pt.X-12,pt.Y-12,24,24))){
      var opts=from dist in new[]{25,34,45,56} from dir in Enumerable.Range(0,12)
       let z=dir*Math.PI/6 let q=new Point(pt.X+dist*Math.Cos(z),pt.Y+dist*Math.Sin(z))
       where area.Contains(new Rect(q.X-12,q.Y-12,24,24))
       let clearance=occupied.Min(t=>(q-t).Length)
       orderby Math.Min(28,clearance)-dist*.18 descending select q;
      if(opts.Any())label=opts.First();
      d.DrawLine(new Pen(stage,3),pt,label);d.DrawLine(new Pen(paper,1.4){DashStyle=DashStyles.Dot},pt,label);
      d.DrawEllipse(mint,edge,pt,4.5,4.5);
      if(i==s.Placed){
       d.DrawEllipse(null,new Pen(paper,1.3),pt,7,7);
       d.DrawLine(new Pen(mint,2),new Point(pt.X,pt.Y-10),new Point(pt.X,pt.Y+10));
       d.DrawLine(new Pen(mint,2),new Point(pt.X-10,pt.Y),new Point(pt.X+10,pt.Y));
      }
     }
     occupied.Add(label);
     d.DrawEllipse(i<s.Placed?B("#92A8A3"):mint,i==s.Placed?new Pen(paper,2.1):edge,label,10,10);
     Caption(d,(i+1).ToString(),label,stage,11);
    }
    for(int i=0;i<s.Suspects.Count;i++){
     var p=s.Suspects[i];var pt=Canvas(p.X,p.Y);
     d.DrawEllipse(stage,gold,pt,11,11);Caption(d,"?"+(i+1),pt,sand,10);
    }
    if(host.ruler.HasValue){var pt=Canvas(host.ruler.Value.X,host.ruler.Value.Y);d.DrawEllipse(sand,edge,pt,5,5);}
    d.Pop();
   }
  }
 }
}

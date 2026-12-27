using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;

namespace Soundings {
 // Distances and geometry are always in the unshifted planning image.
 // Only render-time transforms apply pan, board zoom or ground projection.
 internal sealed class PlacementZone {
  internal Point Start,Aim;
  internal double Reach;
  internal Geometry Area;
  static Point Pos(Charge c){return new Point(c.X,c.Y);}
  static Geometry Disc(Point p,double r){return new EllipseGeometry(p,r,r);}
  static Geometry Cut(Geometry area,Geometry other,GeometryCombineMode op){
   return Geometry.Combine(area,other,op,null,.035,ToleranceType.Absolute);
  }
  internal static PlacementZone For(AtlasSheet s,int reach,int radius){
   if(s==null||!s.Ready||!s.Origin.HasValue||s.Placed<0||s.Placed>=s.Plan.Steps.Count||
      reach<=0||radius<=0)return null;
   int i=s.Placed;
   var here=s.Plan.Steps[i];
   var z=new PlacementZone{
    Start=i==0?s.Origin.Value:Pos(s.Plan.Steps[i-1]),Aim=Pos(here),
    Reach=i==0&&s.Nav!=null?s.Nav.FirstReach:reach
   };
   // The yellow outline is the incoming link. The blue area is a subset:
   // preserve the outgoing link, cover each intended target, avoid forbidden
   // sites and keep a designated last target for the final charge.
   var shape=Disc(z.Start,z.Reach);
   if(i+1<s.Plan.Steps.Count)
    shape=Cut(shape,Disc(Pos(s.Plan.Steps[i+1]),reach),GeometryCombineMode.Intersect);
   foreach(int id in here.Hits){
    if(id<0||id>=s.Pins.Count)return null;
    var pin=s.Pins[id];
    shape=Cut(shape,Disc(new Point(pin.X,pin.Y),radius),GeometryCombineMode.Intersect);
   }
   foreach(var pin in s.Pins){
    if(!pin.Avoid&&!(pin.Finish&&i+1<s.Plan.Steps.Count))continue;
    var p=new Point(pin.X,pin.Y);
    if((p-z.Start).Length<=radius+z.Reach)
     shape=Cut(shape,Disc(p,radius),GeometryCombineMode.Exclude);
   }
   shape.Freeze();z.Area=shape;
   return z;
  }
  internal Geometry At(Point aim,double scale){
   var g=new GeometryGroup();
   g.Children.Add(Area);
   g.Transform=new MatrixTransform(scale,0,0,scale,aim.X-scale*Aim.X,aim.Y-scale*Aim.Y);
   g.Freeze();return g;
  }
 }

 internal sealed partial class Desk {
  bool showRange=true;
  PlacementZone storedZone;
  ChainPlan zonePlan;
  int zoneAt=-1,zoneReach,zoneRadius;
  PlacementZone RangeNow(){
   var s=sheet;
   if(!showRange||!s.Ready||s.Placed>=s.Plan.Steps.Count||Following&&follow.Lost)return null;
   if(storedZone==null||zonePlan!=s.Plan||zoneAt!=s.Placed||zoneReach!=ChartReach||zoneRadius!=ChartRadius){
    zonePlan=s.Plan;zoneAt=s.Placed;zoneReach=ChartReach;zoneRadius=ChartRadius;
    storedZone=PlacementZone.For(s,zoneReach,zoneRadius);
   }
   return storedZone;
  }
  static void ZoneShape(Canvas c,Geometry shape,string fill,string stroke,double line,string tag,bool dashed=false){
   var item=new Path{Data=shape,Fill=B(fill),Stroke=B(stroke),StrokeThickness=line,Tag=tag,
    IsHitTestVisible=false,Stretch=Stretch.None,StrokeLineJoin=PenLineJoin.Round};
   if(dashed)item.StrokeDashArray=new DoubleCollection{9/line,5/line};
   c.Children.Add(item);
  }
  void DrawRange(Canvas layer,Point from){
   var z=RangeNow();if(z==null)return;
   var boundary=new EllipseGeometry(from,z.Reach,z.Reach);
   ZoneShape(layer,z.At(CurrentGuide(),1),"#5734CFFF","#D454DCF9",1.5,"landing");
   ZoneShape(layer,boundary,"#00000000","#CB192127",4.5,"reach-shadow",true);
   ZoneShape(layer,boundary,"#00000000","#FFD16A",2.5,"reach",true);
  }
  // Project only once independent terrain and map movement agree. The
  // ground cursor is the centre of the observed preview, never the player.
  string DrawGroundRange(Canvas layer,Point aim,Point cursor){
   var z=RangeNow();var nav=sheet.Nav;
   if(z==null||nav==null||nav.Ratio<=0||nav.Evidence<2||nav.Last.Rx<=0||nav.Last.Ry<=0)
    return "地面估计 · 看游戏圈";
   if(z.Area.IsEmpty())return "余量很小 · 对准紫点";
   var area=z.At(aim,nav.Ratio);
   bool inside=area.FillContains(cursor);
   ZoneShape(layer,area,"#254B2082","#DBCB99FF",2.4,"ground-zone",true);
   Dot(layer,cursor.X,cursor.Y,7,"#BA102632",inside?"#86FFC5":"#FFA38B",2.5);
   return inside?"预览在建议区内 · 估算":"预览在建议区外 · 估算";
  }
  static FrameworkElement RangeLegend(){
   var row=new StackPanel{Orientation=Orientation.Horizontal};
   row.Children.Add(T("黄虚线  连距上限",12,"#FFD16A",true));
   row.Children.Add(Gap(T("蓝区  建议落点",12,"#73E1FF",true),0,14));
   row.Children.Add(Gap(T("绿圈  爆炸范围",12,"#82FFB4",true),0,14));
   row.Children.Add(Gap(T("均为估算",12,"#BDD4D4"),0,14));
   return row;
  }
 }
}

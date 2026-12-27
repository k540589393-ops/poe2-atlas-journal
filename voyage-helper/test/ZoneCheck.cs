using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Linq;
namespace Soundings {
 internal sealed partial class Desk {
  static AtlasSheet ZoneExample(){
   var s=new AtlasSheet{W=1000,H=540,Origin=new Point(300,270)};
   s.Add(new PinPoint{X=430,Y=245,Value=10},"残片");
   s.Add(new PinPoint{X=450,Y=285,Value=12},"宝箱");
   s.Add(new PinPoint{X=600,Y=270,Value=12},"目标");
   s.Add(new PinPoint{X=395,Y=344,Avoid=true},"禁炸");
   s.Selected=-1;
   s.Plan=new ChainPlan{Success=true};
   s.Plan.Steps.Add(new Charge{X=440,Y=270,Hits={0,1}});
   s.Plan.Steps.Add(new Charge{X=565,Y=270,Hits={2}});
   return s;
  }
  void ZoneChecks(){
   var s=ZoneExample();var z=PlacementZone.For(s,180,65);
   Assert(z.Reach==180&&z.Start==s.Origin.Value&&z.Area.FillContains(z.Aim),"incoming link and drop centre");
   Assert(!z.Area.FillContains(new Point(481,270))&&!z.Area.FillContains(new Point(410,305))&&
          !z.Area.FillContains(new Point(390,251)),"reject beyond reach, avoid hits and loss of a planned target");
   for(int x=300;x<500;x+=3)for(int y=190;y<350;y+=4){
    var p=new Point(x,y);
    double[] gap={(p-z.Start).Length-180,(p-new Point(565,270)).Length-180,
      (p-new Point(430,245)).Length-65,(p-new Point(450,285)).Length-65,65-(p-new Point(395,344)).Length};
    if(gap.Any(t=>Math.Abs(t)<.4))continue;
    if(gap.All(t=>t<0)!=z.Area.FillContains(p))throw new Exception("zone mismatch "+p);
   }
   Assert(z.At(new Point(117,249),.31).FillContains(new Point(117,249)),"side panel projection");
   s.Placed=1;var second=PlacementZone.For(s,180,65);
   Assert(second.Start==z.Aim&&second.Area.FillContains(second.Aim),"next circle begins at previous planned charge");
   s.Placed=2;Assert(PlacementZone.For(s,180,65)==null,"no stale circle at completion");
   var bridge=ZoneExample();bridge.Plan.Steps[0].Hits.Clear();
   Assert(!PlacementZone.For(bridge,180,65).Area.FillContains(new Point(340,270)),"bridges must still reach the next step");
   bridge.Pins.Add(new PinPoint{X=480,Y=270,Finish=true});
   Assert(!PlacementZone.For(bridge,180,65).Area.FillContains(new Point(453,270)),"protect a later finish");
   var photo=Simulate(0,0,7,15);s=ZoneExample();
   s.W=1120;s.H=730;s.Photo=photo.Image;
   s.Nav=new ScoutState{First=photo,Last=photo,ByPosition=true,Reach=200,Radius=65,Count=8};
   s.Nav.Pan=new Vector(145,105);
   ReplaceChart(s);shift=new Point(145,105);
   var c=new Canvas{Width=1120,Height=730};
   DrawMarkers(c);
   var ring=c.Children.OfType<Path>().Single(p=>(string)p.Tag=="reach").Data as EllipseGeometry;
   var area=c.Children.OfType<Path>().Single(p=>(string)p.Tag=="landing").Data;
   Assert(ring.RadiusX==150&&ring.Center==new Point(445,375)&&area.FillContains(new Point(585,375)),"estimated first link and pan applied exactly once");
   Assert(!c.Children.OfType<Path>().Any(p=>(string)p.Tag=="ground-zone"),"without ground calibration show only the map zone");
   photo.Rx=300;photo.Ry=220;photo.Cx=735;photo.Cy=435;
   s.Nav.Ratio=7;s.Nav.Evidence=2;
   c.Children.Clear();DrawMarkers(c);
   var ground=c.Children.OfType<Path>().Single(p=>(string)p.Tag=="ground-zone");
   Assert(ground.Data.FillContains(new Point(735,435))&&c.Children.OfType<Border>().Any(b=>((TextBlock)b.Child).Text.Contains("区内")),"calibrated projected zone and preview position");
   photo.Cx=180;c.Children.Clear();DrawMarkers(c);
   Assert(c.Children.OfType<Border>().Any(b=>((TextBlock)b.Child).Text.Contains("区外")),"ground preview outside suggested area");
   s.Placed=1;Assert(RangeNow().Reach==200,"second link uses normal reach");
   Click("隐藏范围");Assert(RangeNow()==null,"hide range overlay");
   Click("显示范围");Assert(RangeNow()!=null,"restore range overlay");
   shift=new Point();ClearChart();
  }
 }
}

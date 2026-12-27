using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Media.Imaging;

namespace Soundings {
 // Coordinates always refer to original client/image pixels. A click on a
 // letter edits a target. Numbered discs are proposed charges, not targets.
 internal sealed class AtlasSheet {
  internal BitmapSource Photo;
  internal ScoutState Nav;
  internal IslandScan PreviewScan;
  internal ViewRect Frame;
  internal int W=1000,H=540;
  internal string Source="空白草图";
  internal bool Demo,Preview;
  internal List<PinPoint> Pins=new List<PinPoint>();
  internal List<string> Tags=new List<string>();
  internal List<PinPoint> Suspects=new List<PinPoint>();
  internal List<string> Labels=new List<string>();
  internal Point? Origin;
  internal int Selected=-1,Placed;
  internal ChainPlan Plan;
  internal static PinPoint Copy(PinPoint p){
   return new PinPoint{X=p.X,Y=p.Y,Value=p.Value,Boost=p.Boost,Rune=p.Rune,Avoid=p.Avoid,Finish=p.Finish};
  }
  internal AtlasSheet Copy(){
   var sheet=(AtlasSheet)MemberwiseClone();
   if(Nav!=null)sheet.Nav=Nav.Copy();
   sheet.Pins=Pins.Select(Copy).ToList();
   sheet.Tags=Tags.ToList();
   sheet.Suspects=Suspects.Select(Copy).ToList();
   sheet.Labels=Labels.ToList();
   return sheet;
  }
  internal static string Id(int i){return ((char)('A'+i)).ToString();}
  internal static AtlasSheet Sample(){
   var s=new AtlasSheet{Origin=new Point(98,296),Source="演示草图",Demo=true};
   s.Add(new PinPoint{X=212,Y=268,Value=5,Boost=6,Rune="丰收"},"继承");
   s.Add(new PinPoint{X=343,Y=155,Value=10},"通货箱");
   s.Add(new PinPoint{X=410,Y=195,Value=9},"通货箱");
   s.Add(new PinPoint{X=538,Y=149,Value=5,Boost=3,Rune="丰收"},"继承");
   s.Add(new PinPoint{X=639,Y=288,Value=1,Avoid=true},"禁炸");
   s.Add(new PinPoint{X=707,Y=163,Value=10},"符文怪");
   s.Add(new PinPoint{X=875,Y=256,Value=35,Finish=true},"终点");
   s.Add(new PinPoint{X=358,Y=409,Value=9},"残片");
   s.Selected=-1;return s;
  }
  internal void DropPlan(){Plan=null;Placed=0;}
  internal bool Add(PinPoint point,string title){
   if(Pins.Count>=24)return false;
   if(point.Finish)foreach(var pin in Pins)pin.Finish=false;
   Pins.Add(point);Tags.Add(title);Selected=Pins.Count-1;DropPlan();return true;
  }
  internal void Remove(int i){
   Pins.RemoveAt(i);Tags.RemoveAt(i);Selected=-1;DropPlan();
  }
  internal void Locate(string text,double x,double y){
   if(Labels.Count>=24||x<0||x>=W||y<0||y>=H)return;
   string word=Guide.Clean(text);
   if(word.Length>16)return;
   var m=Regex.Match(word,@"(?:先祖秘藏残片|维金残片|卡古兰残片|符文怪物|符文怪|通货宝箱|通货箱|宝箱|保险箱|石笋|图腾|残片|遗物|起爆器|引爆装置|炸药起点)");
   if(!m.Success)return;
   string label=m.Value;if(label=="引爆装置"||label=="起爆器"||label=="炸药起点")label="起点";
   if(Suspects.Any(p=>Math.Abs(p.X-x)<10&&Math.Abs(p.Y-y)<10))return;
   bool booster=label=="石笋"||label=="图腾";
   Labels.Add(label);Suspects.Add(new PinPoint{X=x,Y=y,Value=booster?5:10,Boost=booster?3:0});
  }
  internal void Confirm(int n){
   var pt=Suspects[n];string label=Labels[n];
   if(label=="起点"){Origin=new Point(pt.X,pt.Y);DropPlan();}
   else if(!Add(Copy(pt),label))return;
   Suspects.RemoveAt(n);Labels.RemoveAt(n);
  }
  internal bool Ready {get{return Plan!=null&&Plan.Success&&Plan.Steps.Count>0;}}
  internal string StepTitle(int i){
   var hits=Plan.Steps[i].Hits;
   return (i+1)+" / "+Plan.Steps.Count+"　"+(hits.Count==0?"过桥 · 不命中目标":String.Join("、",hits.Select(j=>Id(j)+" "+Tags[j]+(String.IsNullOrEmpty(Pins[j].Rune)?"":" · "+Pins[j].Rune))));
  }
  internal string Next(){
   if(!Ready)return "";
   return Placed==Plan.Steps.Count?"布点完成，请核实词缀再引爆":"第 "+StepTitle(Placed);
  }
  internal string Passed(int i,IEnumerable<string> picked){
   var set=new HashSet<string>(picked);
   for(int j=0;j<i;j++)foreach(int k in Plan.Steps[j].Hits)if(Pins[k].Boost>0)set.Add(Pins[k].Rune??"");
   return String.Join("、",Plan.Steps[i].Hits.Where(k=>Pins[k].Boost>0&&!String.IsNullOrEmpty(Pins[k].Rune)&&set.Contains(Pins[k].Rune)).Select(k=>Pins[k].Rune).Distinct());
  }
 }
}

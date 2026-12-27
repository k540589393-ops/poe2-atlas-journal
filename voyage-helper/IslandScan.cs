using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Media.Imaging;

namespace Soundings {
 // A plan lives in the first Tab screenshot's pixel space. Subsequent reads
 // register the icons themselves, independently of the moving terrain below.
 internal sealed class IslandScan {
  internal BitmapSource Image;
  internal List<IconHit> Icons=new List<IconHit>();
  internal int Left;
  internal int Size {get{
   var all=Icons.Where(a=>a.Kind==0).Select(a=>a.Size).OrderBy(x=>x).ToArray();
   return all.Length==0?0:all[all.Length/2];
  }}
  internal double Cx,Cy,Rx,Ry;
  internal static IslandScan Inspect(BitmapSource src){
   var a=new IslandScan{Image=src,Icons=MapVision.Find(src)};
   if(!BlastRing.Try(src,out a.Cx,out a.Cy,out a.Rx,out a.Ry))a.Rx=a.Ry=0;
   try{a.Left=ChargeCount.TryRead(src);}catch(Exception){a.Left=0;}
   return a;
  }
  internal int Targets {get{return Icons.Count(p=>p.Kind!=5);}}
  internal Point Center {get{return new Point(Image.PixelWidth*.5,Image.PixelHeight*.5);}}
  // The origin is separate from the icon list. A screen-fixed player marker
  // must never vote for zero motion when matching two different views.
  internal IconHit Detonator(){
   var metal=Icons.Where(m=>m.Kind==5).OrderBy(m=>(m.Position-Center).Length).ToArray();
   if(metal.Length==0||Size==0)return null;
   double d=(metal[0].Position-Center).Length/Size;
   if(metal.Length==1)return d<=5||metal[0].Score>=31?metal[0]:null;
   // Disambiguate repeated metallic shapes only when a single strong match
   // is next to the player, well separated from its nearest competitor.
   return d<=3&&metal[0].Score>=29&&(metal[1].Position-Center).Length>(d+2)*Size?metal[0]:null;
  }
  internal bool HasLayout(bool confirmed){
   int s=Size;
   if(s<=0||Targets<4)return false;
   var blue=Icons.Where(p=>p.Kind==0&&p.Score>=35&&Math.Abs(p.Size-s)<=s*.28).ToList();
   if(blue.Count<3||blue.Max(p=>p.X)-blue.Min(p=>p.X)<s*3||
      blue.Max(p=>p.Y)-blue.Min(p=>p.Y)<s*2)return false;
   int w=Image.PixelWidth,h=Image.PixelHeight;
   if(blue.Count(p=>p.X>w*.70&&p.Y<h*.35)>=blue.Count-1)return false;
   if(confirmed)return true;
   // Do not infer a starting point from a corner minimap, a stray particle
   // cluster or the mouse preview alone. Require central, distributed icons.
   int near=blue.Count(p=>Math.Abs(p.X-w*.5)<w*.33&&Math.Abs(p.Y-h*.5)<h*.35);
   bool neighbours=Icons.Any(p=>p.Kind!=5&&(p.Position-Center).Length<=s*12);
   if(near<2||!neighbours)return false;
   if(Left>0||Rx>0)return true;
   return blue.Count>=5&&Targets>=7&&blue.Count(p=>p.Score>=36)>=3;
  }
  internal static int Weight(int kind){
   return new[]{12,7,27,32,23,0}[kind];
  }
  internal AtlasSheet Start(ViewRect frame,int count,int reach,int radius,out string error,bool byPlayer=false){
   error="";
   var anchor=byPlayer?null:Detonator();
   if(Size==0||Targets<3){
    error=Rx>0?"看到了爆炸圈，没看清地图目标。请展开居中的 Tab 地图。":"没看清远征目标。请展开居中的 Tab 地图，露出多个蓝色图标。";
    return null;
   }
   if(anchor==null&&((frame==null&&!byPlayer)||!HasLayout(byPlayer))){
    string help=HasLayout(true)?"若截图时站在引爆器旁且 Tab 居中，点「按站位估算」。":"靠近引爆器，展开居中的 Tab 地图再扫。";
    error="看到 "+Targets+" 个候选目标，未确定引爆器。"+help;
    return null;
   }
   Point origin=anchor==null?Center:anchor.Position;
   var state=new ScoutState{First=this,Last=this,Initial=Left,Count=Left>0?Left:count,
    Reach=reach>0?reach:(int)Math.Round(Size*4.7),Radius=radius>0?radius:Size*2,
    ByPosition=anchor==null,Estimated=reach<=0||radius<=0};
   var sheet=new AtlasSheet{W=Image.PixelWidth,H=Image.PixelHeight,Photo=Image,Source=state.OriginLabel,Frame=frame,Origin=origin,Nav=state};
   // Reserve space for both high priority distant events and nearby stepping stones.
   var list=Icons.Where(m=>m.Kind!=5).OrderByDescending(m=>Weight(m.Kind)).ThenBy(m=>(m.Position-origin).Length).ToList();
   var near=list.OrderBy(m=>(m.Position-origin).Length).Take(5);
   foreach(var item in near.Concat(list).Distinct().Take(24)){
    sheet.Add(new PinPoint{X=item.X,Y=item.Y,Value=Weight(item.Kind)},item.Label);
   }
   sheet.Selected=-1;
   sheet.Plan=Chain.Solve(origin.X,origin.Y,sheet.Pins,state.Count,state.Reach,state.Radius,sheet.W,sheet.H,new string[0],state.FirstReach);
   if(!sheet.Ready){
    var closest=near.First();double gap=(closest.Position-origin).Length-state.Radius-state.FirstReach;
    int need=1+(int)Math.Ceiling(Math.Max(0,gap)/state.Reach);
    error=need>state.Count?"最近目标至少需 "+need+" 颗，当前按 "+state.Count+" 颗计算。请核对起点和地图缩放。":sheet.Plan.Note;
   }
   return sheet;
  }
  static int Median(List<int> v){v.Sort();return v[v.Count/2];}
  internal static bool MapShift(IslandScan a,IslandScan b,out Vector delta){
   delta=new Vector();
   if(a==null||b==null||a.Size==0||b.Size==0||Math.Abs(a.Size-b.Size)>Math.Max(2,a.Size*.18))return false;
   if(a.Image.PixelWidth!=b.Image.PixelWidth||a.Image.PixelHeight!=b.Image.PixelHeight)return false;
   // Vote for translation. Check a single rigid match, not just the nearest neighbour.
   int n=Math.Min(a.Icons.Count,b.Icons.Count);
   int tol=Math.Max(3,a.Size/5);
   var cells=new Dictionary<long,List<Point>>();
   foreach(var p in a.Icons)foreach(var q in b.Icons){
    if(p.Kind!=q.Kind)continue;
    int x=q.X-p.X,y=q.Y-p.Y;
    for(int i=0;i<=1;i++)for(int j=0;j<=1;j++){
     long key=(long)Math.Floor(x/(double)(2*tol)+i*.5)*1000000+(int)Math.Floor(y/(double)(2*tol)+j*.5)*4+i*2+j;
     List<Point> ballot;
     if(!cells.TryGetValue(key,out ballot))cells[key]=ballot=new List<Point>();
     ballot.Add(new Point(x,y));
    }
   }
   int best=0,second=0;
   var found=new Vector();
   foreach(var votes in cells.Values.OrderByDescending(x=>x.Count).Take(24)){
    if(votes.Count<4)break;
    var hypothesis=new Vector(Median(votes.Select(x=>(int)x.X).ToList()),Median(votes.Select(x=>(int)x.Y).ToList()));
    if(best>0&&(hypothesis-found).Length<2*tol)continue;
    var match=a.Icons.Where(p=>b.Icons.Any(q=>q.Kind==p.Kind&&(q.Position-p.Position-hypothesis).Length<=tol)).ToArray();
    if(match.Length<4||match.Max(p=>p.X)-match.Min(p=>p.X)<a.Size*3||
       match.Max(p=>p.Y)-match.Min(p=>p.Y)<a.Size*2)continue;
    if(match.Length>best){second=best;best=match.Length;found=hypothesis;}
    else second=Math.Max(second,match.Length);
   }
   if(best<4||best<Math.Ceiling(n*.55)||second*4>=best*3)return false;
   delta=found;return true;
  }
 }
 internal sealed class ScoutState {
  internal IslandScan First,Last;
  internal int Count,Reach,Radius,Initial;
  internal bool Estimated,ByPosition,Edited;
  internal double FirstReach {get{return ByPosition?Reach*.75:Reach;}}
  internal string OriginLabel {get{return ByPosition?"站位估算":"已识别引爆器";}}
  internal Vector Pan;
  internal double Ratio;
  internal int Evidence;
  internal ScoutState Copy(){return (ScoutState)MemberwiseClone();}
  internal Point Current(AtlasSheet sheet){
   var item=sheet.Plan.Steps[sheet.Placed];
   return new Point(item.X+Pan.X,item.Y+Pan.Y);
  }
  internal bool CanRefine(ScoutState aligned,int placed,int action){
   if(aligned==null||!ByPosition||Edited||placed!=0||action!=0)return false;
   var scan=aligned.Last;
   if(Initial>0&&scan.Left>0&&scan.Left!=Initial)return false;
   var anchor=scan.Detonator();
   // Match a newly visible detonator to the old origin in *map* space.
   return anchor!=null&&(anchor.Position-First.Center-aligned.Pan).Length<=First.Size*2.5;
  }
  internal ScoutState Follow(IslandScan now,out string error){
   error="";Vector diff,exact=new Vector();
   bool incremental=IslandScan.MapShift(Last,now,out diff);
   bool absolute=Last==First?incremental:IslandScan.MapShift(First,now,out exact);
   if(Last==First)exact=diff;
   if(!incremental&&!absolute){
    error="没对齐。请恢复原缩放并按 F7，换岛请清空旧图。";return null;
   }
   var copy=Copy();copy.Pan=absolute?exact:Pan+diff;
   copy.Last=now;
   if(!incremental){copy.Ratio=0;copy.Evidence=0;return copy;}
   if(diff.Length>=8||Evidence>0){
    int x,y;string why;
    if(FrameMatch.Try(Last.Image,now.Image,out x,out y,out why)){
     if(diff.Length<8){
      if((new Vector(x,y)-Ratio*diff).Length>10){copy.Ratio=0;copy.Evidence=0;}
      return copy;
     }
     double ratio=Vector.Multiply(new Vector(x,y),diff)/diff.LengthSquared;
     var residual=(new Vector(x,y)-ratio*diff).Length;
     if(ratio>2.0&&ratio<32&&residual<=Math.Max(6,diff.Length*ratio*.13)){
      if(Evidence>0&&Math.Abs(Ratio-ratio)/ratio>.14){copy.Ratio=0;copy.Evidence=0;}
      else{copy.Ratio=(Ratio*Evidence+ratio)/(Evidence+1);copy.Evidence=Math.Min(Evidence+1,6);}
     }else{copy.Ratio=0;copy.Evidence=0;}
    }else{copy.Ratio=0;copy.Evidence=0;}
   }
   return copy;
  }
  internal int Progress(int placed,int max,int manual){
   // An explicit confirmation and the HUD changing in the same read count once.
   if(manual!=0)return Math.Max(0,Math.Min(max,placed+manual));
   if(Initial>0&&Last.Left>0&&Initial-Last.Left==placed+1&&placed<max)return placed+1;
   return placed;
  }
  internal bool Ground(Point current,out Point pos){
   pos=new Point();
   if(Evidence<2||Ratio<=0||Last.Rx<1)return false;
   var mid=new Point(Last.Image.PixelWidth*.5,Last.Image.PixelHeight*.5);
   var distance=(current-mid)*Ratio;
   if(Math.Abs(distance.X)>mid.X*.63||Math.Abs(distance.Y)>mid.Y*.58)return false;
   pos=mid+distance;return true;
  }
 }
}

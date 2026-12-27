using System;
using System.IO;
using System.Linq;
using System.Xml.Serialization;

namespace Soundings {
 internal static class SeaRankCheck {
  static void Check(bool ok,string why){
   if(!ok)throw new Exception(why);
  }
  static Voyage RoundTrip(Voyage v){
   var xml=new XmlSerializer(typeof(Voyage));
   using(var buffer=new MemoryStream()){
    xml.Serialize(buffer,v);buffer.Position=0;
    var copy=(Voyage)xml.Deserialize(buffer);
    SeaRank.Normalize(copy);
    return copy;
   }
  }
  public static void Run(){
   var v=new Voyage{Target=1,Threshold=2};
   SeaRank.Normalize(v);
   Check(!SeaRank.Undo(v)&&!SeaRank.New(v)&&!SeaRank.Switch(v,0),"empty and current boat");
   Check(v.AddMatches("岛上流言：有点可疑。近乎天堂")==2&&v.AddMatches("贫瘠环礁")==0,"deduplicate same boat");
   Check(SeaRank.Score(v,0)==4&&!SeaRank.Match(v,0),"special is not grand");
   v.AddMatches("没东西喝、吞星者");
   Check(SeaRank.Score(v,0)==8&&SeaRank.Match(v,0),"count only distinct grand islands");
   int region=v.Region;
   Check(SeaRank.New(v)&&v.Region!=region&&v.Seen.Count==0&&v.Seas.Active==1,"new boat");
   v.AddMatches("有点可疑、陨落的源头");
   Check(SeaRank.Undo(v)&&v.Seen.Count==4&&!v.Seen.Contains(10),"undo change");
   Check(SeaRank.Undo(v)&&v.Seen.SequenceEqual(new[]{1,10}),"redo preserves new boat sightings");
   v.Target=4;v.Seas.Weight[10]=0;
   Check(SeaRank.Best(v)==1&&SeaRank.Ordered(v,v.Seen).First()==10,"specific boss outranks score");
   Check(SeaRank.Hint(v).Contains("欧罗什")&&SeaRank.Hint(v).Contains("B 船"),"overlay names active boat and boss");
   v.Target=5;Check(SeaRank.Best(v)==0&&!SeaRank.Match(v,1),"target change reranks all boats");
   v.Target=3;Check(SeaRank.Match(v,1)&&SeaRank.Match(v,0),"any boss");
   v.Target=0;Check(!SeaRank.Match(v,0)&&!SeaRank.Match(v,1),"cannot infer ordinary islands");
   v.Target=2;Check(SeaRank.New(v),"third boat");
   v.AddMatches("坠落的星辰");v.Seas.Weight[17]=3;
   Check(SeaRank.Score(v,2)==9&&!SeaRank.Match(v,2)&&SeaRank.Best(v)==0,"threshold outranks weighted special");
   Check(SeaRank.New(v),"fourth boat");
   v.AddMatches("最后一个倒下");
   region=v.Region;
   Check(!SeaRank.New(v)&&v.Region==region&&v.Seen.Single()==12,"full board refuses silent loss");
   Check(SeaRank.New(v,true)&&v.Seen.Count==0&&v.Region!=region,"confirm replacement");
   v.AddMatches("寒冷如冰");
   v=RoundTrip(v);
   Check(v.Seas.Weight[17]==3&&v.Seas.Active==3&&v.Seen.Single()==9,"active snapshot persisted");
   Check(SeaRank.Undo(v)&&v.Seen.Single()==12,"recover overwritten boat");
   Check(SeaRank.Switch(v,0)&&v.Seen.Count==4&&SeaRank.Switch(v,3)&&v.Seen.Single()==12,"switch after restore");
   Check(SeaRank.Undo(v,true)&&v.Seen.Single()==9,"backup belongs to the slot");
   Check(!SeaRank.Switch(v,4)&&!SeaRank.Switch(v,-1),"invalid slot");
   using(var legacy=new StringReader("<Voyage><Seen><int>9</int></Seen></Voyage>"))
    v=(Voyage)new XmlSerializer(typeof(Voyage)).Deserialize(legacy);
   SeaRank.Normalize(v);
   Check(v.Seas.Active==0&&v.Seen.Single()==9,"old save keeps current boat");
   v.Seas.Weight=new[]{-20,2,10};v.Seas.Active=-1;v.Seas.Previous=222;
   v.Seas.Boats=new SeaCard[]{null,new SeaCard{Seen=new[]{1,-12,1,31}}};
   SeaRank.Normalize(v);
   Check(v.Seas.Weight.Take(3).SequenceEqual(new[]{1,2,1})&&SeaRank.Seen(v,1).Single()==1,"invalid cached data");
   Console.WriteLine("SeaRank checks passed");
  }
  public static int Main(){
   try{Run();return 0;}catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
  }
 }
}

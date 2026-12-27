using System;
using System.Collections.Generic;
using System.Linq;

namespace Soundings {
 // The current boat always lives in Voyage.Seen. Existing OCR and edits can
 // update it directly, while every inactive boat stores a separate copy.
 public sealed class SeaCard {
  public int[] Seen=new int[0];
  public int[] Backup;
 }
 public sealed class SeaPrefs {
  public int Active;
  public int Previous=-1;
  public SeaCard[] Boats=Enumerable.Range(0,SeaRank.Capacity).Select(i=>new SeaCard()).ToArray();
  public int[] Weight=Enumerable.Repeat(1,Guide.Islands.Length).ToArray();
 }
 internal static class SeaRank {
  internal const int Capacity=4;
  internal static string Label(int id){return "ABCD"[id]+" 船";}
  static bool Slot(int id){return id>=0&&id<Capacity;}
  static int[] Clean(IEnumerable<int> ids){
   return (ids??Enumerable.Empty<int>()).Where(k=>k>=0&&k<Guide.Islands.Length).Distinct().ToArray();
  }
  internal static void Normalize(Voyage v){
   if(v.Seas==null)v.Seas=new SeaPrefs();
   var p=v.Seas;
   if(!Slot(p.Active))p.Active=0;
   if(!Slot(p.Previous))p.Previous=-1;
   var cards=p.Boats??new SeaCard[0];
   p.Boats=new SeaCard[Capacity];
   for(int i=0;i<Capacity;i++){
    var card=i<cards.Length?cards[i]:null;
    p.Boats[i]=new SeaCard{Seen=i==p.Active?new int[0]:Clean(card==null?null:card.Seen),
     Backup=card==null||card.Backup==null?null:Clean(card.Backup)};
   }
   var w=p.Weight??new int[0];
   p.Weight=Enumerable.Range(0,Guide.Islands.Length).Select(i=>i<w.Length&&w[i]>=0&&w[i]<=3?w[i]:1).ToArray();
   v.Seen=Clean(v.Seen).ToList();
   if(v.Target<0||v.Target>=Guide.Targets.Length)v.Target=1;
   if(v.Threshold<1||v.Threshold>10)v.Threshold=4;
   if(p.Previous==p.Active&&p.Boats[p.Active].Backup==null)p.Previous=-1;
  }
  internal static int[] Seen(Voyage v,int id){
   return id==v.Seas.Active?Clean(v.Seen):v.Seas.Boats[id].Seen;
  }
  static void Bump(Voyage v){v.Region=v.Region==Int32.MaxValue?1:v.Region+1;}
  internal static bool Switch(Voyage v,int id){
   var p=v.Seas;
   if(!Slot(id)||id==p.Active)return false;
   p.Previous=p.Active;
   p.Boats[p.Active].Seen=Clean(v.Seen);
   v.Seen=p.Boats[id].Seen.ToList();
   p.Boats[id].Seen=new int[0];
   p.Active=id;Bump(v);return true;
  }
  // Prefer an empty slot. Replacing a full slot requires explicit confirmation
  // and preserves one reversible backup on that slot, even across app restarts.
  internal static bool New(Voyage v,bool replace=false){
   var p=v.Seas;
   if(v.Seen.Count==0)return false;
   for(int step=1;step<Capacity;step++){
    int id=(p.Active+step)%Capacity;
    if(p.Boats[id].Seen.Length==0)return Switch(v,id);
   }
   if(!replace)return false;
   p.Boats[p.Active].Backup=Clean(v.Seen);
   p.Previous=p.Active;v.Seen.Clear();Bump(v);return true;
  }
  internal static bool Undo(Voyage v,bool backup=false){
   var p=v.Seas;
   if(!backup&&p.Previous!=p.Active)return Switch(v,p.Previous);
   var slot=p.Boats[p.Active];
   if(slot.Backup==null)return false;
   var saved=slot.Backup;
   slot.Backup=Clean(v.Seen);v.Seen=saved.ToList();
   p.Previous=p.Active;Bump(v);return true;
  }
  // These are editable sorting preferences, never drop rates or prices.
  internal static int Multiplier(int target,int k){
   if(target==0)return k==0?3:1;
   if(target==1&&(k==1||k==2))return 3;
   if(target==2&&(k==3||k==7||k==17))return 3;
   if((target==1||target==2)&&Guide.Group(k)==0)return 2;
   if(target==3&&Guide.Group(k)==1)return 3;
   return target>=4&&k==target+6?3:1;
  }
  internal static int Points(Voyage v,int k){return v.Seas.Weight[k]*Multiplier(v.Target,k);}
  internal static int Score(Voyage v,int id){return Seen(v,id).Sum(i=>Points(v,i));}
  internal static IEnumerable<int> Ordered(Voyage v,IEnumerable<int> ids){
   return Clean(ids).OrderByDescending(i=>v.Target>=4&&i==v.Target+6)
    .ThenByDescending(i=>Points(v,i)).ThenByDescending(i=>Multiplier(v.Target,i)).ThenBy(i=>i);
  }
  internal static bool Match(Voyage v,int id){
   var ids=Seen(v,id);
   if(v.Target>=4)return ids.Contains(v.Target+6);
   if(v.Target==3)return ids.Any(i=>Guide.Group(i)==1);
   // Ordinary islands for logbooks cannot be confirmed by island rumours.
   return v.Target!=0&&ids.Count(i=>Guide.Group(i)==0)>=v.Threshold;
  }
  internal static int Best(Voyage v){
   return Enumerable.Range(0,Capacity).Where(i=>Seen(v,i).Length>0)
    .OrderByDescending(i=>Match(v,i)).ThenByDescending(i=>Score(v,i))
    .ThenByDescending(i=>i==v.Seas.Active).DefaultIfEmpty(v.Seas.Active).First();
  }
  internal static string Status(Voyage v,int id){
   var ids=Seen(v,id);
   if(v.Target==0)return "补日志看普通岛，流言无法确认";
   if(v.Target>=4){
    string[] boss=Guide.Islands[v.Target+6];
    return Match(v,id)?"已见"+boss[1]+" · "+Guide.Targets[v.Target]:"待找「"+boss[0]+"」";
   }
   if(v.Target==3)return Match(v,id)?"已见首领岛":"待找首领岛";
   var left=v.Threshold-ids.Count(i=>Guide.Group(i)==0);
   return left>0?"还差 "+left+" 种宏大岛":"宏大岛已达目标";
  }
  internal static string Hint(Voyage v){
   if(v.Seas==null||!Slot(v.Seas.Active)||v.Seas.Boats==null||v.Seas.Boats.Length!=Capacity||
      v.Seas.Weight==null||v.Seas.Weight.Length!=Guide.Islands.Length)Normalize(v);
   var id=v.Seas.Active;
   return Label(id)+" · "+Score(v,id)+" 分 · "+Status(v,id);
  }
 }
}

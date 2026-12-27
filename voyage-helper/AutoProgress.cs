using System;

namespace Soundings {
 // One instance per route. Initial includes any placements already confirmed
 // when the first reliable HUD reading arrives. A zero reading means unknown.
 internal sealed class AutoProgress {
  internal int Initial {get;private set;}
  internal int Placed {get;private set;}
  internal bool Mismatch {get;private set;}
  int pending;
  int manualFrom=-1;

  internal AutoProgress(int initial,int placed){
   Initial=initial>=1&&initial<=30?initial:0;
   Placed=Math.Max(0,Math.Min(30,placed));
  }

  internal void Confirm(int placed){
   int next=Math.Max(0,Math.Min(30,placed));
   if(next!=Placed)manualFrom=Placed;
   Placed=next;
   pending=0;
   Mismatch=false;
  }

  internal int Observe(int left,int max){
   // A missing or different frame breaks a pair. Keep a confirmed mismatch
   // visible until a trustworthy reading or an explicit correction arrives.
   if(left<1||left>30){pending=0;return Placed;}
   if(left!=pending){pending=left;return Placed;}
   pending=0;

   if(Initial==0){
    if(left+Placed>30||Placed>max){Mismatch=true;return Placed;}
    Initial=left+Placed;
   }
   int next=Initial-left;
   if(next<0||next>max||Math.Abs(next-Placed)>1){
    Mismatch=true;
    return Placed;
   }
   // The HUD may still show the pre-confirmation number. Don't reverse a
   // manual change until the display agrees or moves further in that direction.
   if(manualFrom>=0&&next==manualFrom)return Placed;
   manualFrom=-1;
   Mismatch=false;
   Placed=next;
   return Placed;
  }
 }
}

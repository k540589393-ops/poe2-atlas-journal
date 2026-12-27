using System;

namespace Soundings {
 internal static class AutoProgressCheck {
  static void Check(bool pass,string reason){
   if(!pass)throw new Exception("炸药进度检查失败　"+reason);
  }
  static void See(AutoProgress p,int left,int expected,int max=12){
   int result=p.Observe(left,max);
   Check(result==expected&&result==p.Placed,"余量 "+left+"，预期已放 "+expected+"，实际 "+result);
  }
  internal static void Run(){
   var p=new AutoProgress(15,0);
   See(p,14,0);See(p,0,0);See(p,14,0);
   See(p,15,0);See(p,14,0);See(p,14,1);
   See(p,14,1);See(p,14,1);
   See(p,15,1);See(p,15,0);
   Check(!p.Mismatch&&p.Initial==15,"单颗放置和撤回");

   See(p,12,0);Check(!p.Mismatch,"单帧误判不可报警");
   See(p,12,0);Check(p.Mismatch,"多颗跳变未提示");
   See(p,0,0);See(p,14,0);Check(p.Mismatch,"未确认前保留提示");
   See(p,14,1);Check(!p.Mismatch,"正常进度恢复");
   See(p,13,1,1);See(p,13,1,1);Check(p.Mismatch,"不得超过路线长度");
   p.Confirm(0);Check(!p.Mismatch&&p.Placed==0,"手动重置");
   See(p,16,0);See(p,16,0);Check(p.Mismatch,"不得退到起点之前");

   p=new AutoProgress(0,2);
   See(p,15,2);See(p,0,2);See(p,15,2);See(p,13,2);
   Check(p.Initial==0,"首帧不应建立基准");
   See(p,13,2);Check(p.Initial==15&&!p.Mismatch,"中途建立初始总量");
   See(p,12,2);See(p,12,3);
   See(p,13,3);See(p,13,2);
   p=new AutoProgress(0,0);
   See(p,13,0);p.Confirm(1);See(p,13,1);
   Check(p.Initial==0,"手动确认打断旧候选");
   See(p,13,1);Check(p.Initial==14,"手动后的初始基准");
   See(p,13,1);See(p,13,1);

   p=new AutoProgress(15,0);
   See(p,14,0);p.Confirm(1);
   See(p,15,1);See(p,15,1);See(p,15,1);See(p,15,1);
   Check(!p.Mismatch,"旧画面不可撤回手动前进");
   See(p,14,1);See(p,14,1);
   See(p,15,1);See(p,15,0);
   See(p,14,0);See(p,14,1);p.Confirm(0);
   See(p,14,0);See(p,14,0);
   See(p,15,0);See(p,15,0);See(p,14,0);See(p,14,1);
   p.Confirm(2);See(p,12,2);See(p,12,3);
   Check(!p.Mismatch,"同向再放一颗应继续");
   See(p,14,3);See(p,14,3);Check(p.Mismatch,"连续撤回两颗需核对");
   p.Confirm(1);See(p,14,1);See(p,14,1);Check(!p.Mismatch,"手动纠正后重读");

   p=new AutoProgress(0,2);
   See(p,30,2);See(p,30,2);Check(p.Mismatch&&p.Initial==0,"基准超出上限");
   See(p,28,2);See(p,28,2);Check(!p.Mismatch&&p.Initial==30,"基准修正");
   See(p,27,2);See(p,-1,2);See(p,27,2);See(p,31,2);See(p,27,2);See(p,27,3);
   p=new AutoProgress(2,0);
   See(p,1,0);See(p,1,1);See(p,0,1);See(p,0,1);
   p.Confirm(2);See(p,1,2);See(p,1,2);Check(!p.Mismatch,"末颗须手动确认");
  }
 }
}

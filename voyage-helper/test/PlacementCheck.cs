using System;
using System.Windows;

namespace Soundings
{
    internal static class PlacementCheck
    {
        private static int checks;
        private static void Check(bool ok, string message)
        {
            if (!ok) throw new Exception(message);
            checks++;
        }

        private static AtlasSheet Picture(double dx, double dy)
        {
            var sheet = new AtlasSheet { Origin = new Point(90, 120) };
            sheet.Add(new PinPoint { X=120, Y=120, Value=999 }, "残片");
            sheet.Plan = new ChainPlan { Success=true };
            sheet.Plan.Steps.Add(new Charge { X=120+dx, Y=120+dy, Hits={0} });
            return sheet;
        }

        public static int Main()
        {
            try
            {
                int[] x = { 0, 30, 50, 30, 0, -30, -50, -30 };
                int[] y = { -50, -40, 0, 40, 50, 40, 0, -40 };
                string[] directions = { "上","右上","右","右下","下","左下","左","左上" };
                for (int i=0; i<directions.Length; i++)
                {
                    var s = Picture(x[i],y[i]);
                    string full = Placement.Explain(s,0,140,60), brief = Placement.Short(s,0,140,60);
                    Check(full.Contains("A 向" + directions[i] + " 50 像素"),"屏幕方位不符　" + full);
                    Check(brief.Contains(directions[i]) && brief.Length<=22,"短提示不符　" + brief);
                    Check(!full.Contains("999") && !full.Contains("第"),"不重复收益或爆次");
                }
                Check(Placement.Explain(Picture(-30,40),0,80,55).Contains("左30、下40"),"斜向像素分量");
                Check(Placement.Explain(Picture(1,-30),0,80,55).Contains("向上 30 像素（右1、上30）"),"近轴微调");
                var exact = Picture(0,0);
                Check(Placement.Short(exact,0,100,0)=="对准 A 中心","精确压住标记，零半径");
                Check(Placement.Explain(exact,0,30,1).Contains("连线接近极限"),"达到连接上限");
                Check(Placement.Short(exact,0,29,50).Contains("重新规划"),"距离失效");
                exact.Pins.Add(new PinPoint { X=150,Y=160,Value=1 });
                exact.Plan.Steps[0].Hits.Insert(0,1);
                string border = Placement.Explain(exact,0,100,50);
                Check(border.Contains("对准 A 中心") && border.Contains("盖住 B"),"最近锚点和最远覆盖目标");
                Check(Placement.Short(exact,0,100,49).Contains("B 已在圈外"),"半径失效");
                exact.Pins.Add(new PinPoint { X=171,Y=120,Avoid=true });
                Check(Placement.Short(exact,0,100,50).Contains("避开C"),"禁炸风险优先");
                exact.Pins[2].X=170;
                Check(Placement.Explain(exact,0,100,50).Contains("禁区 C"),"触及禁炸边界需重新规划");

                var bridge = Picture(0,0);
                bridge.Plan.Steps.Clear();
                bridge.Plan.Steps.Add(new Charge { X=170, Y=120 });
                bridge.Plan.Steps.Add(new Charge { X=200, Y=80 });
                Check(Placement.Explain(bridge,0,80,30).Contains("过桥 · 从起点向右 80 像素"),"第一爆过桥相对起点");
                Check(Placement.Short(bridge,1,80,30).Contains("过桥 · 上一爆向右上 50 像素"),"下次过桥相对上一爆");
                Check(Placement.Explain(bridge,1,80,30).Contains("右30、上40"),"过桥斜向分量");
                Check(Placement.Short(bridge,2,80,30)=="" && Placement.Explain(bridge,-1,80,30)=="","完成或索引越界");
                bridge.DropPlan();
                Check(Placement.Explain(bridge,0,80,30)=="" && Placement.Short(null,0,80,30)=="","无计划保持空白");

                var demo=AtlasSheet.Sample();
                demo.Plan=Chain.Solve(demo.Origin.Value.X,demo.Origin.Value.Y,demo.Pins,12,150,50,demo.W,demo.H,null);
                Check(demo.Ready,"缺少演示路线");
                for (int i=0;i<demo.Plan.Steps.Count;i++)
                {
                    string full=Placement.Explain(demo,i,150,50), brief=Placement.Short(demo,i,150,50);
                    Check(full!="" && !full.Contains("重新规划") && brief.Length>0 && brief.Length<=23,"演示路线落点　"+full);
                }
                Console.WriteLine("落点提示通过 {0} 项检查，涵盖演示路线全部 {1} 个爆点。",checks,demo.Plan.Steps.Count);
                return 0;
            }
            catch(Exception e) {Console.Error.WriteLine(e.Message);return 1;}
        }
    }
}

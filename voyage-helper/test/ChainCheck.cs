using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text;

namespace Soundings
{
    internal static class ChainCheck
    {
        private static int checks;
        private static void Check(bool ok, string message)
        {
            if (!ok) throw new Exception(message);
            checks++;
        }
        private static PinPoint P(double x, double y, int value = 10, int boost = 0, string rune = null,
            bool avoid = false, bool finish = false)
        {
            return new PinPoint { X=x, Y=y, Value=value, Boost=boost, Rune=rune, Avoid=avoid, Finish=finish };
        }
        private static double Dist(double x, double y, double u, double v)
        {
            return Math.Sqrt((x-u)*(x-u)+(y-v)*(y-v));
        }
        private static string Key(string name)
        {
            return new string((name ?? "").Normalize(NormalizationForm.FormKC).Where(c=>!Char.IsWhiteSpace(c)).ToArray()).ToUpperInvariant();
        }
        // Independent replay from returned coordinates. Never trust the
        // solver's bit masks, hits, rune order or accumulated score.
        private static ChainPlan Replay(List<PinPoint> pins, int count, double reach, double radius,
            double x=0, double y=20, double w=100, double h=60, string[] inherited=null, double firstReach=0)
        {
            ChainPlan r=Chain.Solve(x,y,pins,count,reach,radius,w,h,inherited,firstReach);
            Check(r.Success, "未找到应有路线　"+r.Note);
            Check(r.Steps.Count>0 && r.Steps.Count<=count && r.Note.Contains("近似"), "炸药数量与近似提示");
            var prior=new HashSet<string>((inherited??new string[0]).Select(Key));
            var seen=new HashSet<int>();
            int score=0, bonus=0;
            foreach(var step in r.Steps)
            {
                Check(step.X>=0 && step.X<=w-1 && step.Y>=0 && step.Y<=h-1,"爆点越界");
                double limit=step==r.Steps[0] && firstReach>0 ? firstReach : reach;
                Check(Dist(x,y,step.X,step.Y)<=limit+1e-7,"炸药间距超限");
                x=step.X; y=step.Y;
                var hit=new List<int>();
                var gains=new Dictionary<string,int>();
                for(int i=0;i<pins.Count;i++)
                {
                    var pin=pins[i];
                    double d=Dist(x,y,pin.X,pin.Y);
                    if(pin.Avoid) { Check(d>radius,"触碰禁炸区"); continue; }
                    if(d>radius+1e-7 || !seen.Add(i)) continue;
                    Check(!pin.Finish || step==r.Steps.Last(),"提前覆盖终点");
                    hit.Add(i);
                    score+=pin.Value+bonus;
                    if(pin.Boost<=0)continue;
                    string key=Key(pin.Rune);
                    if(key.Length==0)key="@"+i;
                    if(!prior.Contains(key) && (!gains.ContainsKey(key)||gains[key]<pin.Boost))gains[key]=pin.Boost;
                }
                foreach(var pair in gains){bonus+=pair.Value;prior.Add(pair.Key);}
                Check(hit.SequenceEqual(step.Hits),"新增覆盖索引不符");
            }
            Check(score==r.Score,"逐步重算收益不符");
            Check(!pins.Any(p=>p.Finish)||r.Steps.Last().Hits.Any(i=>pins[i].Finish),"终点漏炸");
            Check(r.Steps.Last().Hits.Count>0,"尾部空爆浪费");
            return r;
        }

        private static void Impossible(List<PinPoint> pins,int count=2,double reach=10,double radius=4,double start=0,double firstReach=0)
        {
            ChainPlan plan=Chain.Solve(start,20,pins,count,reach,radius,100,60,null,firstReach);
            Check(!plan.Success && plan.Steps.Count==0 && !String.IsNullOrWhiteSpace(plan.Note),"非法条件得到可用路线");
        }
        public static int Main()
        {
            try
            {
                var joint=new List<PinPoint>{P(10,16,20),P(10,24,30)};
                Check(Replay(joint,1,10,4).Score==50,"两圆相切且爆点恰好在最大连线距离");
                Check(Replay(joint,1,10,4,firstReach:10).Score==50,"首颗可使用完整连距");
                Check(Replay(joint,1,10,4,firstReach:9).Score==30,"首颗受限后只取可达的较高分目标");
                Replay(new List<PinPoint>{P(8,20)},1,10,4,firstReach:4.5);
                var shortStart=Replay(new List<PinPoint>{P(29,20,finish:true)},3,10,5,firstReach:4);
                Check(shortStart.Steps.Count==3 && shortStart.Steps[0].Hits.Count==0,"首颗短过桥不缩短后续两段");
                var shortBoost=new List<PinPoint>{P(3,20,5,60,"甲"),P(13,20,10,finish:true)};
                Check(Replay(shortBoost,2,10,0,firstReach:3).Score==75,"首颗增益照常用于下一颗");
                Impossible(new List<PinPoint>{P(29.01,20,finish:true)},3,10,5,firstReach:4);
                Impossible(new List<PinPoint>{P(6,20)},1,10,1,firstReach:4);
                Impossible(joint,firstReach:-1);
                Impossible(joint,firstReach:10.01);
                Impossible(joint,firstReach:Double.NaN);
                Impossible(joint,firstReach:Double.PositiveInfinity);
                var interior=Replay(new List<PinPoint>{P(10,20)},1,12,4).Steps.Single();
                Check(Dist(interior.X,interior.Y,10,20)<3 && Dist(interior.X,interior.Y,0,20)<11,"可内移的爆点应留操作余量");
                Check(Replay(new List<PinPoint>{P(9,18),P(9,22),P(13,20)},1,10,3).Score==30,"一个中心覆盖三个目标");
                var bridge=Replay(new List<PinPoint>{P(35,20,finish:true)},3,10,5);
                Check(bridge.Steps.Count==3 && bridge.Steps.Take(2).All(s=>s.Hits.Count==0),"直线空爆过桥");
                Replay(new List<PinPoint>{P(15,20,avoid:true),P(34,20,finish:true)},3,10,4);
                Replay(new List<PinPoint>{P(10,20,avoid:true),P(12,20,finish:true)},1,15,4);
                Replay(new List<PinPoint>{P(0,0),P(9,0,finish:true)},2,5,2,0,0,10,1);
                var end=Replay(new List<PinPoint>{P(8,20,1,finish:true),P(17,20,99)},3,11,3);
                Check(end.Score==100,"绕开近处终点再回头");
                var gain=new List<PinPoint>{P(2,20,80),P(9,20,1,50,"丰收"),P(18,20,60,finish:true)};
                var ranked=Replay(gain,3,20,0);
                Check(ranked.Score==241 && ranked.Steps[0].Hits.Contains(1),"增益需要优先");
                var same=new List<PinPoint>{P(7,20,10,35,"Ａ"),P(7,20,10,45," a "),P(17,20,10,finish:true)};
                Check(Replay(same,2,10,1).Score==75,"同爆同名仅一次，从下一爆加分");
                Check(Replay(same,2,10,1,inherited:new[]{"A"}).Score==30,"已继承符文不叠加");
                same[0].Rune=null;same[1].Rune="";
                Check(Replay(same,2,10,1).Score==110,"无名增益分别计入");
                var repeat=new List<PinPoint>{P(9,20,150,10,"甲"),P(19,20,1,100,"甲"),P(29,20,1,finish:true)};
                Check(Replay(repeat,3,10,0).Score==172,"后续同名增益不再生效");
                Check(Replay(new List<PinPoint>{P(6,20,100),P(6,20,1)},30,10,5).Steps.Count==1,"同分节省炸药");
                Impossible(new List<PinPoint>{P(5,20,avoid:true)});
                Impossible(new List<PinPoint>{P(10,20,avoid:true),P(10,20,finish:true)});
                Impossible(new List<PinPoint>{P(6,20,finish:true),P(10,20,finish:true)});
                Impossible(new List<PinPoint>{P(6,20,avoid:true,finish:true)});
                Impossible(new List<PinPoint>{P(25,20,finish:true)});
                Impossible(new List<PinPoint>{P(100,20)});
                Impossible(new List<PinPoint>{P(Double.NaN,20)});
                Impossible(new List<PinPoint>{P(1,20,1001)});
                Impossible(Enumerable.Repeat(P(3,20),25).ToList());
                Impossible(joint,0);Impossible(joint,31);Impossible(joint,radius:-1);
                Impossible(joint,start:Double.NaN);Impossible(joint,reach:Double.PositiveInfinity);
                Impossible(new List<PinPoint>{P(10.00001,20)},1,10,0);

                var random=new Random(90210);
                for(int trial=0;trial<36;trial++)
                {
                    var points=new List<PinPoint>{P(6,20,finish:trial%2==0),P(58,31,avoid:true)};
                    for(int i=0;i<3+trial%9;i++)
                        points.Add(P(random.Next(100),random.Next(60),random.Next(1,100),random.Next(60),"名"+(i%4)));
                    Replay(points,1+trial%9,10+trial%25,trial%13,inherited:new[]{"名2"});
                    Replay(points,1+trial%9,10+trial%25,trial%13,inherited:new[]{"名2"},firstReach:6+trial%4);
                }

                var timer=Stopwatch.StartNew();
                var grid=new List<PinPoint>();
                for(int i=0;i<24;i++)grid.Add(P(48+(i%6)*109,48+(i/6)*98,10+i,(i%4)*10,"组"+(i%5),i==8,i==23));
                var large=Replay(grid,30,118,56,1,1,760,440);
                long spread=timer.ElapsedMilliseconds;timer.Restart();
                var dense=new List<PinPoint>();
                for(int i=0;i<24;i++)dense.Add(P(40+(i%6)*6,38+(i/6)*5,10+i,i%2==0?20:0));
                Replay(dense,30,43,21,12,26,120,90);
                Console.WriteLine("布点检查通过 {0} 项。24 点 30 炸实测　常规 {1} ms，密集 {2} ms。常规路线覆盖 {3} 个。",checks,spread,timer.ElapsedMilliseconds,large.Steps.Sum(s=>s.Hits.Count));
                return 0;
            }
            catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
        }
    }
}

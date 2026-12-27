using System;
using System.Collections.Generic;
using System.Text;

namespace Soundings
{
    internal sealed class PinPoint
    {
        public double X, Y;
        public int Value, Boost;
        public string Rune;
        public bool Avoid, Finish;
    }

    internal sealed class Charge
    {
        public double X, Y;
        public List<int> Hits = new List<int>();
    }

    internal sealed class ChainPlan
    {
        public List<Charge> Steps = new List<Charge>();
        public double Score;
        public string Note;
        public bool Success;
    }

    internal static class Chain
    {
        private static ChainPlan Fail(string note) { return new ChainPlan { Note = note }; }
        private static bool Finite(double d) { return !Double.IsInfinity(d) && !Double.IsNaN(d); }
        private static bool Inside(double x, double y, double width, double height)
        {
            return x >= 0 && x <= width - 1 && y >= 0 && y <= height - 1;
        }
        private static double Distance2(double x, double y, double u, double v)
        {
            double dx = x - u, dy = y - v;
            return dx * dx + dy * dy;
        }
        private static string Name(string rune)
        {
            if (String.IsNullOrWhiteSpace(rune)) return "";
            var text = new StringBuilder();
            foreach (char c in rune.Normalize(NormalizationForm.FormKC))
                if (!Char.IsWhiteSpace(c)) text.Append(c);
            return text.ToString();
        }

        // A less certain origin can use a shorter first link. Zero preserves
        // the regular limit for all links, including the first one.
        public static ChainPlan Solve(double startX, double startY, List<PinPoint> pins, int count,
            double reach, double radius, double width, double height, IEnumerable<string> inherited,
            double firstReach = 0)
        {
            if (pins == null || pins.Count < 1 || pins.Count > 24) return Fail("请标出 1 至 24 个目标。");
            if (count < 1 || count > 30) return Fail("炸药数量应为 1 至 30。");
            if (!Finite(width) || !Finite(height) || !Finite(reach) || !Finite(radius) ||
                width < 1 || height < 1 || reach <= 0 || radius < 0)
                return Fail("请检查截图尺寸、连线距离和爆炸半径。");
            if (firstReach == 0) firstReach = reach;
            if (!Finite(firstReach) || firstReach <= 0 || firstReach > reach)
                return Fail("首颗连距应为正数，且不能超过常规连距。");
            if (!Inside(startX, startY, width, height)) return Fail("起点不在截图范围内。");
            int finish = -1, targets = 0;
            for (int i = 0; i < pins.Count; i++)
            {
                var p = pins[i];
                if (p == null || !Inside(p.X, p.Y, width, height)) return Fail("第 " + (i + 1) + " 个标记超出截图。");
                if (p.Finish)
                {
                    if (p.Avoid || finish >= 0) return Fail("只能指定一个终点，且不能同时标为禁炸。");
                    finish = i;
                }
                if (p.Avoid) continue;
                if (p.Value < 1 || p.Value > 1000 || p.Boost < 0 || p.Boost > 100)
                    return Fail("目标分应为 1 至 1000，后续加分应为 0 至 100。");
                targets |= 1 << i;
            }
            if (targets == 0) return Fail("至少要有一个可炸目标。");
            if (finish >= 0 && Math.Sqrt(Distance2(startX, startY, pins[finish].X, pins[finish].Y)) >
                firstReach + (count-1) * reach + radius + 1e-7) return Fail("直线到终点的最近覆盖位置也超出当前炸药总距离。");
            return new Search(pins.ToArray(), targets, finish, reach, radius, width, height, inherited, firstReach).Run(startX, startY, count);
        }

        private sealed class Node
        {
            internal double X, Y, Rank, Travel;
            internal int Hit, Bonus, Score;
            internal Node Parent;
        }

        // The spatial grid is only a beam pruning key. All actual placements,
        // distances and coverage tests use the original floating-point pixels.
        private struct Key : IEquatable<Key>
        {
            internal int X, Y, Hit, Bonus;
            public bool Equals(Key other) { return X == other.X && Y == other.Y && Hit == other.Hit && Bonus == other.Bonus; }
            public override bool Equals(object other) { return other is Key && Equals((Key)other); }
            public override int GetHashCode() { unchecked { return ((Hit * 397 ^ Bonus) * 397 ^ X) * 397 ^ Y; } }
        }

        private sealed class Search
        {
            private readonly PinPoint[] pins;
            private readonly int[] groups;
            private readonly List<int> boosters = new List<int>();
            private readonly int all, end;
            private readonly double reach, firstReach, radius, right, bottom, cell, guard;
            private double LinkReach { get { return depth == 1 ? firstReach : reach; } }
            private readonly List<Node> sites = new List<Node>();
            private readonly Dictionary<Key, Node> next = new Dictionary<Key, Node>();
            private Node current, best;
            private int left, bestDepth, depth;

            internal Search(PinPoint[] p, int targets, int finish, double range, double blast,
                double width, double height, IEnumerable<string> inherited, double firstReach)
            {
                pins = p; all = targets; end = finish; reach = range; radius = blast;
                this.firstReach = firstReach;
                right = width - 1; bottom = height - 1;
                cell = Math.Max(1e-5, Math.Min(reach / 5, radius > 0 ? radius / 3 : reach / 5));
                guard = radius + Math.Max(1e-5, radius * 1e-6);
                groups = new int[p.Length];
                var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                if (inherited != null) foreach (var item in inherited) known.Add(Name(item));
                for (int i = 0; i < p.Length; i++)
                {
                    if (p[i].Avoid || p[i].Boost == 0) continue;
                    string rune = Name(p[i].Rune);
                    if (rune != "" && known.Contains(rune)) continue;
                    groups[i] = 1 << i;
                    if (rune != "") for (int j = 0; j < p.Length; j++)
                        if (!p[j].Avoid && p[j].Boost > 0 && String.Equals(rune, Name(p[j].Rune), StringComparison.OrdinalIgnoreCase))
                            groups[i] |= 1 << j;
                    boosters.Add(i);
                }
                // Simultaneous duplicates grant just the highest boost.
                boosters.Sort((a,b) => p[b].Boost.CompareTo(p[a].Boost));
            }

            private int Coverage(double x, double y)
            {
                int mask = 0;
                for (int i = 0; i < pins.Length; i++)
                {
                    var p = pins[i];
                    if (Distance2(x, y, p.X, p.Y) > radius * (radius + 1e-9)) continue;
                    if (p.Avoid) return -1;
                    mask |= 1 << i;
                }
                return mask;
            }

            // Before the search, cache target centres and arrangements of
            // blast circles. During expansion, intersect with the reach disk.
            private void Place(double x, double y)
            {
                x = Math.Min(right, Math.Max(0, x)); y = Math.Min(bottom, Math.Max(0, y));
                if (!Finite(x) || !Finite(y)) return;
                int mask = Coverage(x, y);
                if (mask < 0) return;
                if (current == null) sites.Add(new Node { X=x, Y=y, Hit=mask });
                else Visit(x, y, mask);
            }

            private void Intersections(double x, double y, double a, double u, double v, double b)
            {
                double d = Math.Sqrt(Distance2(x, y, u, v));
                if (d < 1e-9 || d > a + b || d < Math.Abs(a - b)) return;
                double baseDist = (d * d + a * a - b * b) / (2 * d);
                double h = Math.Sqrt(Math.Max(0, a * a - baseDist * baseDist));
                double dx = (u - x) / d, dy = (v - y) / d;
                double cx = x + baseDist * dx, cy = y + baseDist * dy;
                Place(cx + h * dy, cy - h * dx);
                if (h > 0) Place(cx - h * dy, cy + h * dx);
            }

            private void Seed()
            {
                for (int i = 0; i < pins.Length; i++)
                {
                    var p = pins[i];
                    double r = p.Avoid ? guard : radius;
                    if (!p.Avoid) Place(p.X, p.Y);
                    if (r <= 0) continue;
                    for (int k = 0; k < 12; k++)
                    {
                        double angle = Math.PI * k / 6;
                        Place(p.X + r * Math.Cos(angle), p.Y + r * Math.Sin(angle));
                    }
                    for (int j = 0; j < i; j++)
                    {
                        var q = pins[j];
                        if (Distance2(p.X, p.Y, q.X, q.Y) > 4 * guard * guard) continue;
                        Intersections(p.X, p.Y, r, q.X, q.Y, q.Avoid ? guard : radius);
                        if (!p.Avoid && !q.Avoid) Place((p.X+q.X)/2, (p.Y+q.Y)/2);
                        if (!p.Avoid && (q.Finish || p.Boost > 0)) Intersections(p.X,p.Y,r,q.X,q.Y,guard);
                        if (!q.Avoid && (p.Finish || q.Boost > 0)) Intersections(q.X,q.Y,r,p.X,p.Y,guard);
                    }
                }
            }

            private void Expand(Node from)
            {
                current = from;
                double link = LinkReach;
                foreach (var site in sites)
                    if (Distance2(from.X,from.Y,site.X,site.Y) <= link * (link + 1e-9))
                        Visit(site.X,site.Y,site.Hit);
                for (int i = 0; i < pins.Length; i++)
                {
                    var p = pins[i];
                    if ((from.Hit & (1 << i)) != 0) continue;
                    double d = Math.Sqrt(Distance2(from.X,from.Y,p.X,p.Y));
                    if (!p.Avoid && d > 0)
                    {
                        double step = Math.Min(link, d);
                        Place(from.X + step*(p.X-from.X)/d, from.Y + step*(p.Y-from.Y)/d);
                    }
                    Intersections(from.X,from.Y,link,p.X,p.Y,p.Avoid ? guard : radius);
                    if (p.Finish) Intersections(from.X,from.Y,link,p.X,p.Y,guard);
                    if (end >= 0 && left > 0 && end != i)
                        Intersections(p.X,p.Y,p.Avoid ? guard : radius,pins[end].X,pins[end].Y,left*reach+radius);
                }
                if (left == 0) return;
                // An empty bridge is legal. Sample detours as well as the
                // direct steps, especially near forbidden or final targets.
                for (int i = 0; i < 16; i++)
                    Place(from.X + link*Math.Cos(i*Math.PI/8),from.Y + link*Math.Sin(i*Math.PI/8));
            }

            private void Visit(double x, double y, int mask)
            {
                double jump = Distance2(x,y,current.X,current.Y);
                if (jump > LinkReach * (LinkReach + 1e-9)) return;
                // This hop has now been checked. All remaining travel and
                // look-ahead scoring use the regular reach, even at depth 1.
                int fresh = mask & ~current.Hit, hit = mask | current.Hit;
                if (fresh == 0 && (jump <= 1e-12 || left == 0)) return;
                bool terminal = end >= 0 && (hit & (1 << end)) != 0;
                if (end >= 0 && !terminal)
                {
                    double limit = left * reach + radius;
                    if (left == 0 || Distance2(x,y,pins[end].X,pins[end].Y) > limit*limit + 1e-8) return;
                }
                int score = current.Score, bonus = current.Bonus;
                if (fresh != 0)
                {
                    for (int i = 0; i < pins.Length; i++)
                        if ((fresh & (1 << i)) != 0) score += pins[i].Value + current.Bonus;
                    int credited = current.Hit;
                    foreach (int i in boosters)
                    {
                        if ((fresh & (1 << i)) == 0 || (groups[i] & credited) != 0) continue;
                        bonus += pins[i].Boost; credited |= groups[i];
                    }
                }
                double travel = current.Travel + Math.Sqrt(jump);
                bool winner = fresh != 0 && (end < 0 || terminal) &&
                    (best == null || score > best.Score || (score == best.Score &&
                     (depth < bestDepth || (depth == bestDepth && travel < best.Travel))));
                bool keep = !terminal && left > 0 && hit != all;
                if (!winner && !keep) return;
                var key = new Key { X=(int)(x/cell), Y=(int)(y/cell), Hit=hit, Bonus=bonus };
                Node previous;
                if (!winner && next.TryGetValue(key,out previous) && previous.Score >= score && previous.Travel <= travel) return;
                var child = new Node { X=x, Y=y, Parent=current, Hit=hit, Score=score, Bonus=bonus, Travel=travel };
                if (winner) { best = child; bestDepth = depth; }
                if (!keep) return;
                double future = 0, nearest = 0;
                for (int i = 0; i < pins.Length; i++)
                {
                    if (((all & ~hit) & (1 << i)) == 0) continue;
                    var p = pins[i];
                    double hops = Math.Max(0,(Math.Sqrt(Distance2(x,y,p.X,p.Y))-radius)/reach);
                    if (hops > left + 1e-7) continue;
                    double worth = (p.Value + bonus) / (1 + hops);
                    future += worth;
                    nearest = Math.Max(nearest,worth);
                }
                if (future == 0) return;
                child.Rank = score + 0.55 * future + 0.9 * nearest;
                if (!next.TryGetValue(key,out previous) || child.Rank > previous.Rank ||
                    (child.Rank == previous.Rank && travel < previous.Travel)) next[key] = child;
            }

            // Tangent intersections are useful search witnesses, but hard to
            // click. Move inward only if both links and every new hit survive.
            private double Margin(double x, double y, Charge before, Charge after, int seen, int fresh, double incoming)
            {
                double gap = incoming - Math.Sqrt(Distance2(x,y,before.X,before.Y));
                if (after != null) gap = Math.Min(gap, reach - Math.Sqrt(Distance2(x,y,after.X,after.Y)));
                for (int i = 0; i < pins.Length; i++)
                {
                    if ((seen & (1 << i)) != 0) continue;
                    double d = Math.Sqrt(Distance2(x,y,pins[i].X,pins[i].Y));
                    gap = Math.Min(gap, (fresh & (1 << i)) != 0 ? radius-d : d-radius);
                }
                return gap;
            }

            private void Centre(List<Charge> steps, double startX, double startY)
            {
                if (radius == 0) return;
                var origin = new Charge { X=startX, Y=startY };
                for (int pass = 0; pass < 3; pass++)
                {
                    int seen = 0;
                    for (int i=0; i<steps.Count; i++)
                    {
                        Charge step=steps[i], before=i==0 ? origin : steps[i-1], after=i+1<steps.Count ? steps[i+1] : null;
                        int fresh=0;
                        foreach (int id in step.Hits) fresh |= 1<<id;
                        double incoming=i==0 ? firstReach : reach;
                        double gap=Margin(step.X,step.Y,before,after,seen,fresh,incoming);
                        for (double shift=Math.Min(radius,incoming)*0.5; shift>0.05; shift*=0.5)
                        {
                            double x=step.X, y=step.Y;
                            for (int k=0; k<12; k++)
                            {
                                double u=x+shift*Math.Cos(k*Math.PI/6), v=y+shift*Math.Sin(k*Math.PI/6);
                                if (u<0 || u>right || v<0 || v>bottom) continue;
                                double candidate=Margin(u,v,before,after,seen,fresh,incoming);
                                if (candidate<=gap+1e-8 || candidate<=0) continue;
                                step.X=u; step.Y=v; gap=candidate;
                            }
                        }
                        seen |= fresh;
                    }
                }
            }

            internal ChainPlan Run(double x, double y, int count)
            {
                Seed();
                var beam = new List<Node> { new Node { X=x, Y=y } };
                int width = pins.Length <= 12 ? 100 : 64;
                for (depth = 1; depth <= count && beam.Count > 0; depth++)
                {
                    left = count-depth;
                    next.Clear();
                    foreach (var node in beam) Expand(node);
                    beam = new List<Node>(next.Values);
                    beam.Sort((a,b) => {
                        int rank = b.Rank.CompareTo(a.Rank);
                        if (rank != 0) return rank;
                        return a.Travel.CompareTo(b.Travel);
                    });
                    if (beam.Count <= width) continue;
                    // Keep different sets of collected rewards in play.
                    var perMask = new Dictionary<int,int>();
                    var chosen = new List<Node>();
                    var rest = new List<Node>();
                    foreach (var node in beam)
                    {
                        int n;
                        perMask.TryGetValue(node.Hit,out n);
                        if (n < 6) { chosen.Add(node); perMask[node.Hit] = n + 1; }
                        else if (rest.Count < width) rest.Add(node);
                        if (chosen.Count == width) break;
                    }
                    for (int k = 0; chosen.Count < width; k++) chosen.Add(rest[k]);
                    beam = chosen;
                }
                if (best == null) return Fail("有限搜索未找到符合距离、禁炸与终点条件的路线，请核对标记和可用炸药。");
                var result = new ChainPlan { Success=true, Score=best.Score };
                int bridges = 0;
                for (Node n=best; n.Parent != null; n=n.Parent)
                {
                    var charge = new Charge { X=n.X, Y=n.Y };
                    int fresh = n.Hit & ~n.Parent.Hit;
                    for (int i=0; i<pins.Length; i++) if ((fresh & (1<<i)) != 0) charge.Hits.Add(i);
                    if (fresh == 0) bridges++;
                    result.Steps.Add(charge);
                }
                result.Steps.Reverse();
                Centre(result.Steps,x,y);
                result.Note = "近似搜索，空爆过桥 " + bridges + " 次。增益从下一爆起计。请在游戏中核对地形、距离和爆炸边缘。";
                return result;
            }
        }
    }
}

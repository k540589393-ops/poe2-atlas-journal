using System;
using System.Globalization;

namespace Soundings
{
    internal static class Placement
    {
        internal static string Explain(AtlasSheet sheet, int step, int reach, int radius)
        {
            return Describe(sheet, step, reach, radius, false);
        }

        internal static string Short(AtlasSheet sheet, int step, int reach, int radius)
        {
            return Describe(sheet, step, reach, radius, true);
        }

        private static double Distance(double dx, double dy)
        {
            return Math.Sqrt(dx * dx + dy * dy);
        }

        private static string Pixels(double value)
        {
            value = Math.Abs(value);
            if (value < 0.1) return "不到1";
            return Math.Round(value, value < 1 ? 1 : 0, MidpointRounding.AwayFromZero).ToString("0.#", CultureInfo.InvariantCulture);
        }

        // Use original client pixels. Image coordinates grow downwards.
        private static string Direction(double dx, double dy)
        {
            double slope = Math.Sqrt(2) - 1;
            string horizontal = dx < 0 ? "左" : "右";
            string vertical = dy < 0 ? "上" : "下";
            if (Math.Abs(dy) <= Math.Abs(dx) * slope) return horizontal;
            if (Math.Abs(dx) <= Math.Abs(dy) * slope) return vertical;
            return horizontal + vertical;
        }

        private static string Describe(AtlasSheet sheet, int step, int reach, int radius, bool brief)
        {
            if (sheet == null || !sheet.Ready || step < 0 || step >= sheet.Plan.Steps.Count) return "";
            Charge charge = sheet.Plan.Steps[step];
            if (charge == null || reach <= 0 || radius < 0 || !(charge.X >= 0 && charge.X < sheet.W &&
                charge.Y >= 0 && charge.Y < sheet.H)) return "落点无效，请重新规划";
            bool bridge = charge.Hits.Count == 0;
            double x = 0, y = 0;
            string anchor = step == 0 ? "起点" : "上一爆";
            bool linked = step > 0 || sheet.Origin.HasValue;
            if (step > 0)
            {
                x = sheet.Plan.Steps[step-1].X;
                y = sheet.Plan.Steps[step-1].Y;
            }
            else if (linked)
            {
                x = sheet.Origin.Value.X;
                y = sheet.Origin.Value.Y;
            }
            else if (bridge) return "过桥前请先标出起点";

            const double epsilon = 1e-6;
            double link = linked ? Distance(charge.X - x, charge.Y - y) : 0;
            if (link > reach + epsilon) return "连线超出距离，请重新规划";
            int nearest = -1, edge = -1, avoid = -1;
            double nearDist = Double.MaxValue, farDist = -1, dangerDist = Double.MaxValue;
            foreach (int id in charge.Hits)
            {
                if (id < 0 || id >= sheet.Pins.Count) return "标记已变化，请重新规划";
                PinPoint pin = sheet.Pins[id];
                double d = Distance(charge.X - pin.X, charge.Y - pin.Y);
                if (d > radius + epsilon) return AtlasSheet.Id(id) + " 已在圈外，请重新规划";
                if (d < nearDist) { nearest = id; nearDist = d; }
                if (d > farDist) { edge = id; farDist = d; }
            }
            for (int i = 0; i < sheet.Pins.Count; i++)
            {
                PinPoint pin = sheet.Pins[i];
                if (!pin.Avoid) continue;
                double d = Distance(charge.X - pin.X, charge.Y - pin.Y);
                if (d <= radius) return "会炸到禁区 " + AtlasSheet.Id(i) + "，请重新规划";
                if (d < dangerDist) { avoid = i; dangerDist = d; }
            }
            if (nearest >= 0)
            {
                anchor = AtlasSheet.Id(nearest);
                x = sheet.Pins[nearest].X;
                y = sheet.Pins[nearest].Y;
            }

            double dx = charge.X - x, dy = charge.Y - y;
            double distance = Distance(dx, dy);
            string text = bridge ? "过桥 · " : "";
            if (distance < 0.1) text += "对准 " + anchor + " 中心";
            else
            {
                string from = brief ? anchor + "向" : bridge ? "从" + anchor + "向" : "从 " + anchor + " 向";
                text += from + Direction(dx, dy) + " " + Pixels(distance) + " 像素";
                if (!brief && Math.Min(Math.Abs(dx), Math.Abs(dy)) >= 0.5)
                    text += "（" + (dx < 0 ? "左" : "右") + Pixels(dx) + "、" + (dy < 0 ? "上" : "下") + Pixels(dy) + "）";
            }
            // Warn about the farthest new hit, even when the chosen anchor
            // is centred. A forbidden pin is never used as a landmark.
            bool close = avoid >= 0 && dangerDist - radius <= Math.Max(1, radius * 0.03);
            bool rim = edge >= 0 && radius > 0 && radius - farDist <= Math.Min(radius * 0.5, Math.Max(1, radius * 0.03));
            bool stretched = linked && reach - link <= Math.Min(reach * 0.5, Math.Max(1, reach * 0.02));
            if (brief)
            {
                if (close) return text + "，避开" + AtlasSheet.Id(avoid);
                if (rim) return text + "，" + AtlasSheet.Id(edge) + "贴边";
                return stretched ? text + "，接近上限" : text;
            }
            if (close) text += "，让禁炸点 " + AtlasSheet.Id(avoid) + " 留在圈外";
            if (rim) text += "，确认圈边盖住 " + AtlasSheet.Id(edge);
            if (stretched) text += "，连线接近极限";
            return text + "。";
        }
    }
}

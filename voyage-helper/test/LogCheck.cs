using System;
using System.Globalization;
using System.IO;
using System.Text;

namespace Soundings
{
    internal static class LogCheck
    {
        private static int checks;

        private static void Check(bool ok, string message)
        {
            if (!ok) throw new Exception(message);
            checks++;
        }

        private static string Prefix(DateTime time, string kind, int client)
        {
            return time.ToString("yyyy/MM/dd HH:mm:ss", CultureInfo.InvariantCulture) +
                " 234 ABC123 [" + kind + " Client " + client + "] ";
        }

        private static string Generate(DateTime time, string id, int client = 9)
        {
            return Prefix(time, "DEBUG", client) + "Generating level 81 area \"" + id + "\" with seed 123\r\n";
        }

        private static string Load(DateTime time, string name, int client = 9)
        {
            return Prefix(time, "INFO", client) + "[LOADING SCREEN] (" + name + ") Duration = 1.234 seconds\r\n";
        }

        private static void Synthetic(string file)
        {
            var time = DateTime.Now.AddMinutes(-10);
            var log = new GameLog(file);
            Check(!log.Poll().Connected, "未选到文件");
            File.WriteAllText(file, Load(time.AddHours(-7), "牧野荒原"), new UTF8Encoding(true));
            var state = log.Poll();
            Check(state.Connected && !state.IsNew && state.Area == "" && state.Recent.Count == 0, "忽略过期区域");
            File.AppendAllText(file, Prefix(time, "INFO", 9) + ": 示例 进入了 蔓生丛林\r\n" +
                Prefix(time, "INFO", 9) + ": [LOADING SCREEN] (无名之岛) Duration = 2 seconds\r\n" +
                Prefix(time, "INFO", 9) + "[SCENE] Set Source [掘尸遗迹]\r\n" +
                Generate(time, "ExpeditionLogBook_Digsite"));
            state = log.Poll();
            Check(state.Connected && !state.IsNew && state.Area == "" && !state.Expedition, "聊天、场景预览或加载未完成");
            var bytes = Encoding.UTF8.GetBytes(Load(time, "掘尸遗迹"));
            int n = Array.IndexOf(bytes, (byte)0xe6) + 1;
            Check(n > 1, "测试在 UTF-8 汉字中间截断");
            using (var writer = new FileStream(file, FileMode.Append, FileAccess.Write, FileShare.ReadWrite))
            {
                writer.Write(bytes, 0, n); writer.Flush();
                Check(!log.Poll().IsNew, "不读半行");
                writer.Write(bytes, n, bytes.Length - n); writer.Flush();
                state = log.Poll();
            }
            Check(state.Connected && state.IsNew && state.Expedition && state.Level == 81 && state.Area == "掘尸遗迹", "记录载入与区域等级");
            Check(state.Entered.Kind == DateTimeKind.Local && Math.Abs((state.Entered - time).TotalSeconds) < 1, "本地时间");
            state.Recent.Clear();
            state = log.Poll();
            Check(!state.IsNew && state.Recent.Count == 1 && state.Recent[0] == "掘尸遗迹", "不可修改缓存或重复计数");
            File.AppendAllText(file, Generate(time, "ExpeditionLogBook_New") + Load(time.AddSeconds(1), "测试新岛") +
                Generate(time, "ExpeditionSubArea_OlrothBoss") + Load(time.AddSeconds(2), "无名之岛") +
                Generate(time, "ExpeditionLogBook_New") + Load(time.AddSeconds(3), "藏身处：海岸", 123));
            state = log.Poll();
            Check(!state.Expedition && state.IsNew && state.Level == 0 && state.Area == "藏身处：海岸", "不混用不同进程的等级");
            Check(String.Join("、", state.Recent) == "掘尸遗迹、测试新岛、无名之岛", "远征和首领区域保留原顺序");
            Check(state.Visits[0].Level == 81 && (state.Visits[0].NextLoad - state.Visits[0].Entered).TotalSeconds == 1, "历史载入间隔");
            Check(state.Visits[2].NextLoad == DateTime.MinValue, "跨游戏进程不计算耗时");
            state.Visits[0].Area = "测试";
            Check(log.Poll().Visits[0].Area == "掘尸遗迹", "隔离界面编辑");
            File.AppendAllText(file, Generate(time, "ExpeditionLogBook_New") + Load(time.AddMinutes(6), "另一区域"));
            state = log.Poll();
            Check(!state.Expedition && state.Level == 0, "超时不复用旧生成事件");
            for (int i = 0; i < 14; i++)
                File.AppendAllText(file, Load(time.AddMinutes(7).AddSeconds(i), i == 2 ? "牧野荒原" : "静谧神庙"));
            state = new GameLog(file).Poll();
            Check(!state.IsNew && state.Area == "静谧神庙" && state.Expedition, "首次读取仅显示最新载入");
            Check(state.Recent.Count == 12 && state.Recent[0] == "牧野荒原" && state.Recent[11] == "静谧神庙", "最近十二次含同名重进");
            File.WriteAllText(file, Load(time, "君锋镇废墟"), new UTF8Encoding(true));
            state = log.Poll();
            Check(state.Connected && state.Area == "君锋镇废墟" && !state.Expedition && state.Recent.Count == 0, "日志截断重新定位");
            File.Delete(file);
            Check(!log.Poll().Connected, "日志暂时离线");
        }

        public static int Main(string[] args)
        {
            string file = Path.Combine(Path.GetTempPath(), "voyage-log-" + Guid.NewGuid().ToString("N") + ".txt");
            try
            {
                Synthetic(file);
                Console.WriteLine("合成日志通过 {0} 项。", checks);
                if (args.Length == 1 && args[0] == "--local")
                {
                    var log = new GameLog();
                    var state = log.Poll();
                    Check(state.Connected, "未找到可读国服日志");
                    Console.WriteLine("国服只读测试　有近期载入 {0}　有等级 {1}　近六小时海岛记录 {2}",
                        state.Entered != DateTime.MinValue, state.Level > 0, state.Recent.Count);
                }
                return 0;
            }
            catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
            finally { if (File.Exists(file)) File.Delete(file); }
        }
    }
}

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;

namespace Soundings
{
    internal sealed class IslandVisit
    {
        public DateTime Entered, NextLoad;
        public string Area;
        public int Level;
        public IslandVisit Copy() { return (IslandVisit)MemberwiseClone(); }
    }

    internal sealed class LogState
    {
        public bool Connected, IsNew, Expedition;
        public string Area = "", Status = "";
        public DateTime Entered;
        public int Level;
        public List<string> Recent = new List<string>();
        public List<IslandVisit> Visits = new List<IslandVisit>();
    }

    // Read complete UTF-8 lines only. The client writes local wall time.
    // Generating an instance may fail; only a completed load confirms entry.
    internal sealed class GameLog
    {
        public string FilePath { get; private set; }
        private const string Header = @"^\d{4}/\d\d/\d\d \d\d:\d\d:\d\d \d+ [a-fA-F0-9]+ ";
        private static readonly Regex Generated = new Regex(Header +
            @"\[DEBUG Client (\d+)\] Generating level (\d{1,3}) area ""([A-Za-z0-9_]+)"" with seed \d+$");
        private static readonly Regex Loaded = new Regex(Header +
            @"\[INFO Client (\d+)\] \[LOADING SCREEN\] \(([\u3400-\u9fff：·０-９0-9 ]{1,40})\) Duration = \d+(?:\.\d+)? seconds$");
        private static readonly HashSet<string> Islands = new HashSet<string>(StringComparer.Ordinal) {
            "掘尸遗迹","贫瘠环礁","死水盆地","褪色浅滩","乱石半岛","焦灼小岛","脱落沟壑","牧野荒原","笼葱海岛","凛风悬崖",
            "无名之岛","静谧神庙","恸哭悬崖","蔓生丛林","颠沛领域","纯净乐园","顿悟时刻","天陨荒原","千裂泽","青玉群岛"
        };
        private readonly object sync = new object();
        private readonly List<IslandVisit> recent = new List<IslandVisit>();
        private string enteredClient;
        private readonly bool automatic;
        private long offset;
        private DateTime created, written, nextSearch, entered, pendingSince;
        private string area = "", pendingClient;
        private bool expedition, pendingIsland, initialized;
        private int level, pendingLevel;

        public GameLog(string path = null)
        {
            automatic = String.IsNullOrWhiteSpace(path);
            FilePath = automatic ? FindClient() : path;
        }

        private static string FindClient()
        {
            string selected = "";
            DateTime last = DateTime.MinValue;
            string[] roots = { "WeGameApps", @"Program Files (x86)\WeGameApps", @"Program Files\WeGameApps",
                @"WeGame\WeGameApps", @"Games\WeGameApps", @"Tencent\WeGameApps" };
            foreach (var disk in DriveInfo.GetDrives())
            {
                if (disk.DriveType != DriveType.Fixed) continue;
                foreach (var root in roots)
                {
                    string apps = Path.Combine(disk.Name, root, "rail_apps");
                    if (!Directory.Exists(apps)) continue;
                    try
                    {
                        foreach (var game in Directory.EnumerateDirectories(apps, "流放之路*"))
                        {
                            string title = Path.GetFileName(game);
                            if (!title.Contains("降临") && !title.Contains("(2002052)")) continue;
                            var file = new FileInfo(Path.Combine(game, "logs", "Client.txt"));
                            if (file.Exists && file.LastWriteTimeUtc > last)
                            {
                                selected = file.FullName;
                                last = file.LastWriteTimeUtc;
                            }
                        }
                    }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
            return selected;
        }

        private static bool Stamp(string line, out DateTime time)
        {
            time = DateTime.MinValue;
            return line.Length >= 19 && DateTime.TryParseExact(line.Substring(0, 19), "yyyy/MM/dd HH:mm:ss",
                CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out time);
        }

        // Walk back in blocks on attachment. No log lines, seeds, character
        // names, chat or addresses are retained between calls.
        private static long Start(FileStream stream, DateTime cutoff)
        {
            byte[] bytes = new byte[128 * 1024];
            long pos = stream.Length;
            while (pos > 0)
            {
                int size = (int)Math.Min(pos, bytes.Length);
                stream.Position = pos -= size;
                int count = stream.Read(bytes, 0, size);
                for (int i = 0; i + 19 < count; i++)
                {
                    if (bytes[i] != 10 || bytes[i + 5] != '/') continue;
                    DateTime stamp;
                    if (!Stamp(Encoding.ASCII.GetString(bytes, i + 1, 19), out stamp)) continue;
                    if (stamp < cutoff) return pos + i + 1;
                    break;
                }
            }
            return 0;
        }

        private bool Accept(string line, DateTime now)
        {
            bool loading = line.IndexOf("] [LOADING SCREEN] (", StringComparison.Ordinal) >= 0;
            if (!loading && line.IndexOf("] Generating level ", StringComparison.Ordinal) < 0) return false;
            Match m = (loading ? Loaded : Generated).Match(line);
            DateTime t;
            if (!m.Success || !Stamp(line, out t) || t < now.AddHours(-6) || t > now.AddSeconds(2)) return false;
            if (!loading)
            {
                pendingClient = m.Groups[1].Value;
                pendingSince = t;
                pendingLevel = Int32.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture);
                pendingIsland = m.Groups[3].Value.StartsWith("ExpeditionLogBook_", StringComparison.Ordinal);
                return false;
            }
            bool paired = pendingClient == m.Groups[1].Value && t >= pendingSince && t <= pendingSince.AddMinutes(5);
            string name = m.Groups[2].Value.Trim();
            if (name.Length == 0 || t < entered) return false;
            if (!paired && t == entered && name == area) return false;
            if (expedition && recent.Count > 0 && enteredClient == m.Groups[1].Value &&
                entered < t && recent[recent.Count - 1].Entered == entered)
                recent[recent.Count - 1].NextLoad = t;
            enteredClient = m.Groups[1].Value;
            area = name;
            entered = t;
            level = paired && pendingLevel <= 100 ? pendingLevel : 0;
            expedition = Islands.Contains(name) || (paired && pendingIsland);
            pendingClient = null;
            if (expedition)
            {
                recent.Add(new IslandVisit { Entered = t, Area = name, Level = level });
                if (recent.Count > 12) recent.RemoveAt(0);
            }
            return true;
        }

        private bool Read(FileStream stream, DateTime now)
        {
            long end = stream.Length;
            if (offset >= end) return false;
            stream.Position = offset;
            bool changed = false;
            byte[] buffer = new byte[65536], line = new byte[4096];
            int size = 0;
            while (stream.Position < end)
            {
                long start = stream.Position;
                int count = stream.Read(buffer, 0, (int)Math.Min(buffer.Length, end - start));
                if (count == 0) break;
                for (int i = 0; i < count; i++)
                {
                    byte ch = buffer[i];
                    if (ch != 10)
                    {
                        if (size < line.Length) line[size++] = ch;
                        continue;
                    }
                    // The character after the first header and a space is
                    // 'G' for generation or '[' for a loading record. Skip
                    // chat and player messages before decoding the payload.
                    int header = size > 50 && size < line.Length ? Array.IndexOf(line, (byte)']', 0, size) : -1;
                    if (header > 0 && header + 2 < size && (line[header + 2] == 'G' || line[header + 2] == '['))
                    {
                        int first = line[0] == 0xef && line[1] == 0xbb && line[2] == 0xbf ? 3 : 0;
                        string text = Encoding.UTF8.GetString(line, first, size - first).TrimEnd('\r');
                        if (Accept(text, now)) changed = true;
                    }
                    size = 0;
                    offset = start + i + 1;
                }
            }
            // Incomplete lines stay in the file and are reread on the next poll.
            return changed;
        }

        public LogState Poll()
        {
            lock (sync)
            {
                var result = new LogState();
                DateTime now = DateTime.Now, cutoff = now.AddHours(-6);
                try
                {
                    if (automatic && !File.Exists(FilePath) && now >= nextSearch)
                    {
                        FilePath = FindClient();
                        nextSearch = now.AddSeconds(30);
                    }
                    if (String.IsNullOrEmpty(FilePath) || !File.Exists(FilePath))
                    {
                        initialized = false;
                        result.Status = "未找到国服日志，请选择游戏目录下的 logs\\Client.txt。";
                        return result;
                    }
                    using (var stream = new FileStream(FilePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                    {
                        DateTime birth = File.GetCreationTimeUtc(FilePath), update = File.GetLastWriteTimeUtc(FilePath);
                        bool reset = !initialized || birth != created || stream.Length < offset ||
                            (stream.Length == offset && update != written);
                        if (reset)
                        {
                            offset = Start(stream, cutoff);
                            area = ""; entered = DateTime.MinValue;
                            pendingClient = null; recent.Clear();
                        }
                        bool changed = Read(stream, now);
                        result.IsNew = !reset && changed;
                        initialized = true; created = birth; written = update;
                    }
                    result.Connected = true;
                    recent.RemoveAll(x => x.Entered < cutoff);
                    foreach (var row in recent)
                    {
                        result.Recent.Add(row.Area);
                        result.Visits.Add(row.Copy());
                    }
                    if (entered >= cutoff)
                    {
                        result.Area = area;
                        result.Entered = entered;
                        result.Level = level;
                        result.Expedition = expedition;
                    }
                    result.Status = pendingClient != null && pendingSince >= now.AddMinutes(-5)
                        ? "正在载入，等待日志确认。"
                        : result.Area == "" ? "已连接，近六小时未见区域载入。" : "已连接，显示最近确认的载入记录。";
                }
                catch (IOException) { result.Status = "日志暂时不可读，稍后重试。"; }
                catch (UnauthorizedAccessException) { result.Status = "日志不可读，请检查文件权限。"; }
                return result;
            }
        }
    }
}

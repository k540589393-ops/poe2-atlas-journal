using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

namespace Soundings
{
    internal static class LocalOcr
    {
        static readonly Regex BetweenHan = new Regex(@"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])");

        static OcrEngine CreateEngine()
        {
            Windows.Globalization.Language other = null;
            foreach (var language in OcrEngine.AvailableRecognizerLanguages)
            {
                var tag = language.LanguageTag.ToLowerInvariant();
                if (tag == "zh" || tag.StartsWith("zh-"))
                {
                    if (tag.StartsWith("zh-hans") || tag == "zh-cn" || tag == "zh-sg")
                        return OcrEngine.TryCreateFromLanguage(language);
                    if (other == null) other = language;
                }
            }
            return other == null ? null : OcrEngine.TryCreateFromLanguage(other);
        }

        // A copied SoftwareBitmap owns its pixels. Never keep the supplied
        // bitmap locked across await, or dispose the caller's bitmap.
        static SoftwareBitmap Copy(Bitmap image, int limit)
        {
            int w = image.Width, h = image.Height;
            if (Math.Max(w, h) > limit)
            {
                double scale = (double)limit / Math.Max(w, h);
                using (var scaled = new Bitmap(Math.Max(1, (int)(w * scale)), Math.Max(1, (int)(h * scale)), PixelFormat.Format32bppArgb))
                {
                    using (var g = Graphics.FromImage(scaled))
                        g.DrawImage(image, new Rectangle(0, 0, scaled.Width, scaled.Height), 0, 0, w, h, GraphicsUnit.Pixel);
                    return Copy(scaled, limit);
                }
            }
            // A single grey plane keeps the temporary WinRT copy small on 4K.
            var bytes = new byte[w * h];
            var row = new byte[w * 4];
            var data = image.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            try
            {
                for (int y = 0; y < h; y++)
                {
                    Marshal.Copy(IntPtr.Add(data.Scan0, y * data.Stride), row, 0, row.Length);
                    for (int x = 0, i = 0; x < w; x++, i += 4)
                        bytes[y * w + x] = (byte)((29 * row[i] + 150 * row[i + 1] + 77 * row[i + 2] + 128) >> 8);
                }
            }
            finally { image.UnlockBits(data); }
            // The inbox Framework compiler sees the split system .winmd files.
            // AsBuffer and AsTask expect the SDK's unified Windows.winmd instead.
            using (var writer = new DataWriter())
            {
                writer.WriteBytes(bytes);
                return SoftwareBitmap.CreateCopyFromBuffer(writer.DetachBuffer(), BitmapPixelFormat.Gray8, w, h);
            }
        }

        public static async Task<string> Read(Bitmap image, Action<string,double,double> locate = null)
        {
            if (image == null) throw new ArgumentNullException("image", "没有可识别的图片。");
            OcrEngine engine;
            try { engine = CreateEngine(); }
            catch (Exception) { throw new InvalidOperationException("此系统无法加载 Windows 本地文字识别。"); }
            if (engine == null) throw new InvalidOperationException("请在 Windows 语言设置中安装中文 OCR 功能。");
            try
            {
                int limit = Math.Min(4096, (int)OcrEngine.MaxImageDimension);
                if (limit <= 0) throw new InvalidOperationException();
                using (var bitmap = Copy(image, limit))
                {
                    var operation = engine.RecognizeAsync(bitmap);
                    var done = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                    operation.Completed = delegate { done.TrySetResult(true); };
                    await done.Task.ConfigureAwait(false);
                    OcrResult result;
                    try { result = operation.GetResults(); }
                    finally { operation.Close(); }
                    var text = new StringBuilder();
                    foreach (var line in result.Lines)
                    {
                        var value = BetweenHan.Replace(line.Text.Trim(), "");
                        if (value.Length == 0) continue;
                        if(locate!=null && line.Words.Count>0){
                            var a=line.Words[0].BoundingRect;
                            var b=line.Words[line.Words.Count-1].BoundingRect;
                            double scale=Math.Max(1.0,Math.Max(image.Width,image.Height)/(double)limit);
                            locate(value,(a.X+b.X+b.Width)*scale/2,(a.Y+b.Y+b.Height)*scale/2);
                        }
                        if (text.Length > 0) text.AppendLine();
                        text.Append(value);
                    }
                    return text.ToString();
                }
            }
            catch (Exception) { throw new InvalidOperationException("本地中文识别失败，请检查截图和语言包。"); }
        }
    }
}

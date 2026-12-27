using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Threading.Tasks;

namespace Soundings
{
    internal static class OcrCheck
    {
        static string Read(Bitmap image)
        {
            return Task.Run(() => LocalOcr.Read(image)).GetAwaiter().GetResult();
        }

        static int Main()
        {
            try
            {
                using (var image = new Bitmap(521, 205, PixelFormat.Format32bppArgb))
                {
                    using (var font = new Font("Microsoft YaHei", 44, FontStyle.Regular, GraphicsUnit.Pixel))
                    using (var g = Graphics.FromImage(image))
                    {
                        g.Clear(Color.FromArgb(27, 33, 41));
                        g.DrawString("岛上流言", font, Brushes.White, 22, 12);
                        g.DrawString("近乎天堂", font, Brushes.White, 22, 104);
                    }
                    var text = Read(image);
                    Console.WriteLine(text);
                    if (!text.Contains("岛上流言") || !text.Contains("近乎天堂") || !text.Contains(Environment.NewLine))
                        throw new Exception("中文多行识别失败。");
                    using (var g = Graphics.FromImage(image)) g.Clear(Color.White);
                    if (Read(image) != "") throw new Exception("空白图应返回空字符串。");
                }
                using (var wide = new Bitmap(4401, 255, PixelFormat.Format32bppArgb))
                {
                    using (var font = new Font("Microsoft YaHei", 90, FontStyle.Regular, GraphicsUnit.Pixel))
                    using (var g = Graphics.FromImage(wide))
                    {
                        g.Clear(Color.White);
                        g.DrawString("无尽的悬崖", font, Brushes.Black, 3870, 54);
                    }
                    var text = Read(wide);
                    Console.WriteLine(text);
                    if (!text.Contains("无尽的悬崖")) throw new Exception("宽图缩放后识别失败。");
                }
                Console.WriteLine("本机中文识别通过。");
                return 0;
            }
            catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
        }
    }
}

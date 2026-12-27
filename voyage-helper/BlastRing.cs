using System;
using System.Collections.Generic;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings
{
    // Estimates the visible ground preview, never a minimap scale or the player's last action.
    internal static class BlastRing
    {
        struct Pixel
        {
            internal int X, Y;
            internal Pixel(int x, int y) { X = x; Y = y; }
        }

        struct Oval
        {
            internal double X, Y, A, B;
            internal bool Different(Oval other)
            {
                double eps = Math.Min(A, other.A) * .10;
                return Math.Abs(X-other.X)>eps || Math.Abs(Y-other.Y)>eps ||
                       Math.Abs(A-other.A)>eps || Math.Abs(B-other.B)>eps;
            }
        }

        const int Rays = 144;
        static readonly double[] co = new double[Rays], si = new double[Rays];
        static BlastRing()
        {
            for (int i = 0; i < Rays; i++)
            {
                double angle = i * (2*Math.PI/Rays);
                co[i] = Math.Cos(angle); si[i] = Math.Sin(angle);
            }
        }

        // Axis-aligned perspective approximation. Subtracting the centroid eliminates
        // the constant in x² + f*y² + u*x + v*y + k = 0 before solving for f,u,v.
        static bool Fit(List<Pixel> p, int w, int h, out Oval e)
        {
            e = new Oval();
            double x=0, y=0, xx=0, yy=0, xy=0, xxx=0, yyy=0, xxy=0, xyy=0, xxyy=0, yyyy=0;
            foreach (var q in p)
            {
                double a=q.X, b=q.Y, aa=a*a, bb=b*b;
                x+=a; y+=b; xx+=aa; yy+=bb; xy+=a*b;
                xxx+=aa*a; yyy+=bb*b; xxy+=aa*b; xyy+=a*bb;
                xxyy+=aa*bb; yyyy+=bb*bb;
            }
            if (p.Count<4) return false;
            double t=1.0/p.Count, ax=xx-t*x*x, ay=yy-t*y*y, c=xy-t*x*y;
            double det=ax*ay-c*c;
            if (det<1) return false;
            double ux=xxx-t*xx*x, uy=xxy-t*xx*y, vx=xyy-t*yy*x, vy=yyy-t*yy*y;
            double m=(ay*vx-c*vy)/det, n=(ax*vy-c*vx)/det;
            double denom=yyyy-t*yy*yy-m*vx-n*vy;
            if (denom<1) return false;
            double f=-(xxyy-t*xx*yy-m*ux-n*uy)/denom;
            if (f<1.27 || f>3.5) return false;
            e.X=.5*((ay*ux-c*uy)/det+f*m);
            e.Y=.5*((ax*uy-c*ux)/det/f+n);
            if (e.X<0 || e.Y<0 || e.X>=w || e.Y>=h) return false;
            double square=e.X*e.X+f*e.Y*e.Y+t*(xx+f*yy-2*(x*e.X+f*y*e.Y));
            if (square<=0) return false;
            e.A=Math.Sqrt(square); e.B=Math.Sqrt(square/f);
            return e.A>=Math.Max(30,h*.042) && e.A<=h*.70 && e.A<=w*.65;
        }

        static bool Green(byte[] mask, int w, int h, double x, double y)
        {
            int ix=(int)(x+.5), iy=(int)(y+.5);
            return (uint)ix<w && (uint)iy<h && mask[iy*w+ix]!=0;
        }

        static int Score(Oval e, byte[] mask, int w, int h)
        {
            double radius=Math.Max(1.5,Math.Min(7,e.A*.014));
            double off=Math.Max(7,e.A*.05);
            int sections=0, hits=0, local=0, noise=0, core=0;
            for (int i=0;i<Rays;i++)
            {
                double a=co[i], b=si[i], x=e.X+a*e.A, y=e.Y+b*e.B;
                if (Green(mask,w,h,x,y)) { local++; core++; }
                else if (Green(mask,w,h,x+a*radius,y+b*radius) || Green(mask,w,h,x-a*radius,y-b*radius)) local++;
                // Large green regions, UI panels and filled skill effects are not thin rings.
                if (Green(mask,w,h,x+a*off,y+b*off)) noise++;
                if (Green(mask,w,h,x-a*off,y-b*off)) noise++;
                if (i%9==8) { if (local>=3) sections++; hits+=local; local=0; }
            }
            if (sections<10 || hits<66 || core<34 || noise>hits*.50) return 0;
            return 2*hits+core-noise;
        }

        static bool Find(byte[] green, int w, int h, out Oval result)
        {
            result=new Oval();
            var points=new List<Pixel>();
            var margin=new byte[w*h];
            int skip=Math.Max(5,h/150);
            for (int y=1;y<h-1;y++)
            for (int x=1;x<w-1;x++)
            {
                int k=y*w+x;
                if (green[k]==0) continue;
                int neighbors=0;
                for (int i=k-w;i<=k+w;i+=w)
                {
                    neighbors+=green[i-1]+green[i]+green[i+1];
                    margin[i-1]=margin[i]=margin[i+1]=1;
                }
                if (neighbors<3) continue;
                if (x>=skip && x+skip<w && y>=skip && y+skip<h &&
                    green[k-skip]+green[k+skip]+green[k-w*skip]+green[k+w*skip]>=3) continue;
                points.Add(new Pixel(x,y));
            }
            if (points.Count<70) return false;

            // Deterministic consensus search resists gaps in the upper arc and green flags.
            var random=new Random(751);
            var sample=new List<Pixel>(4);
            int best=0, rival=0;
            for (int i=0;i<4800;i++)
            {
                sample.Clear();
                for (int j=0;j<4;j++) sample.Add(points[random.Next(points.Count)]);
                Oval e;
                if (!Fit(sample,w,h,out e)) continue;
                int score=Score(e,margin,w,h);
                if (score>best)
                {
                    if (best>0 && result.Different(e)) rival=best;
                    best=score; result=e;
                }
                else if (score>rival && result.Different(e)) rival=score;
            }
            if (best==0 || rival>=best*.89) return false;

            // Refit using inliers along the entire arc rather than four individual pixels.
            for (int j=0;j<2;j++)
            {
                sample.Clear();
                double tol=Math.Max(.045,5.0/result.B);
                foreach (var q in points)
                {
                    double x=(q.X-result.X)/result.A, y=(q.Y-result.Y)/result.B;
                    if (Math.Abs(x*x+y*y-1)<tol) sample.Add(q);
                }
                Oval refit;
                if (!Fit(sample,w,h,out refit) || result.Different(refit) || Score(refit,margin,w,h)<best*.87) break;
                result=refit;
            }
            return true;
        }

        internal static bool Try(BitmapSource image, out double cx, out double cy, out double rx, out double ry)
        {
            cx=cy=rx=ry=0;
            if (image==null) return false;
            int width=image.PixelWidth, height=image.PixelHeight;
            if (width<100 || height<100 || width>8192 || height>8192 || (long)width*height>21000000) return false;
            if (image.Format!=PixelFormats.Bgr32 && image.Format!=PixelFormats.Bgra32)
                image=new FormatConvertedBitmap(image,PixelFormats.Bgr32,null,0);
            int step=Math.Max(1,Math.Max((height+500)/1000,(width+1100)/2200));
            int w=(width+step-1)/step, h=(height+step-1)/step;
            var mask=new byte[w*h];
            var buffer=new byte[width*4*64];
            int count=0;
            for (int top=0;top<height;top+=64)
            {
                int rows=Math.Min(64,height-top);
                image.CopyPixels(new System.Windows.Int32Rect(0,top,width,rows),buffer,width*4,0);
                for (int y=0;y<rows;y++)
                {
                    int row=(top+y)/step*w, b=y*width*4;
                    for (int x=0;x<width;x++,b+=4)
                    {
                        int g=buffer[b+1];
                        if (g<112 || g-buffer[b+2]<23 || g-buffer[b]<32) continue;
                        int k=row+x/step;
                        if (mask[k]==0) { mask[k]=1; count++; }
                    }
                }
            }
            Oval oval;
            if (count<70 || count>w*h*.075 || !Find(mask,w,h,out oval)) return false;
            cx=oval.X*step+(step-1)*.5; cy=oval.Y*step+(step-1)*.5;
            rx=oval.A*step; ry=oval.B*step;
            return true;
        }
    }
}

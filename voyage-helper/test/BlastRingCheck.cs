using System;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Soundings
{
    internal static class BlastRingCheck
    {
        // Analytic fixtures vary image size, thickness, dash gaps, distractions and occlusion.
        static BitmapSource Frame(int w,int h,int cx,int cy,int rx,int ry,int mode)
        {
            var bits=new byte[w*h*4];
            var random=new Random(34);
            for (int y=0;y<h;y++)
            for (int x=0;x<w;x++)
            {
                int k=(y*w+x)*4;
                double dx=(x-cx)/(double)rx,dy=(y-cy)/(double)ry;
                double r=dx*dx+dy*dy, a=Math.Atan2(dy,dx);
                bool lit=Math.Abs(r-1)<Math.Max(.011,2.6/ry);
                if (mode==1) lit=lit && Math.Cos(a*29)>-.65 && (dx>0 || dy>-.6);
                if (mode==2) lit=r<1;
                if (mode==3) lit=lit && dy>.35;
                if (mode==4) lit=false;
                if (mode==5)
                {
                    double u=(x-w+cx)/(double)rx;
                    lit=lit||Math.Abs(u*u+dy*dy-1)<Math.Max(.011,2.6/ry);
                }
                if (mode==6) lit=lit && a>.3;
                if (mode==1 || mode==4)
                    lit=lit || random.Next(900)==0 || (x>w/2 && x<w/2+27 && y>h/3 && y<h/3+32);
                bits[k]=60; bits[k+1]=(byte)(lit?218:80); bits[k+2]=100;
            }
            var frame=BitmapSource.Create(w,h,96,96,PixelFormats.Bgr32,null,bits,w*4);
            frame.Freeze();
            return frame;
        }

        static void Verify(int w,int h,int x,int y,int a,int b,int mode,bool expected)
        {
            double cx,cy,rx,ry;
            bool ok=BlastRing.Try(Frame(w,h,x,y,a,b,mode),out cx,out cy,out rx,out ry);
            if (ok!=expected || !ok && (cx!=0 || cy!=0 || rx!=0 || ry!=0) ||
               ok && (Math.Abs(cx-x)>3 || Math.Abs(cy-y)>3 || Math.Abs(rx-a)>3 || Math.Abs(ry-b)>3))
                throw new Exception(String.Format("BlastRing {0}x{1} mode {2}: {3}, [{4},{5},{6},{7}]",w,h,mode,ok,cx,cy,rx,ry));
        }

        internal static void Run()
        {
            Verify(900,500,325,245,183,142,0,true);
            Verify(1280,720,752,385,208,159,1,true);
            Verify(1920,1080,725,550,362,242,1,true);
            Verify(2560,1440,1290,768,558,393,1,true);
            Verify(640,480,163,201,72,54,1,true);
            Verify(960,540,334,295,95,75,2,false);
            Verify(960,540,334,295,196,140,3,false);
            Verify(960,540,334,295,196,140,4,false);
            Verify(960,540,245,265,192,143,5,false);
            Verify(960,540,334,295,196,140,6,false);
            Verify(960,540,334,295,120,120,0,false);
            Console.WriteLine("BlastRing: 11 checks passed");
        }
    }
}

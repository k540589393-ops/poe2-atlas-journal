$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore,WindowsBase
$d = New-Object Windows.Media.DrawingVisual
$c = $d.RenderOpen()
function New-Ink([string]$hex){[Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString($hex))}
$night=New-Ink '#103941';$mint=New-Ink '#82DDC3';$sun=New-Ink '#FFDC92'
$c.DrawRoundedRectangle($night,$null,[Windows.Rect]::new(4,4,248,248),51,51)
$c.DrawEllipse($null,[Windows.Media.Pen]::new($mint,7),[Windows.Point]::new(128,128),83,83)
$c.DrawGeometry($sun,$null,[Windows.Media.Geometry]::Parse('M128 19 L154 128 L128 117 L102 128 Z M18 128 L87 119 L87 137 Z M238 128 L169 119 L169 137 Z'))
$c.DrawGeometry($mint,$null,[Windows.Media.Geometry]::Parse('M128 237 L114 168 L142 168 Z M66 149 L103 149 L128 158 L153 149 L190 149 L159 181 L97 181 Z'))
$c.DrawEllipse($sun,$null,[Windows.Point]::new(128,134),10,10)
$c.Close()
$image=[Windows.Media.Imaging.RenderTargetBitmap]::new(256,256,96,96,[Windows.Media.PixelFormats]::Pbgra32)
$image.Render($d)
$enc=New-Object Windows.Media.Imaging.PngBitmapEncoder
$enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($image))
$ms=New-Object IO.MemoryStream
$enc.Save($ms)
$writer=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot 'Compass.ico')))
try{
 $writer.Write([byte[]]@(0,0,1,0,1,0,0,0,0,0,1,0,32,0))
 $writer.Write([int]$ms.Length)
 $writer.Write([int]22)
 $writer.Write($ms.ToArray())
}finally{$writer.Close();$ms.Dispose()}

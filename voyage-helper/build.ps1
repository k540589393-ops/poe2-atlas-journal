param([switch]$Test)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
    $refs = @('WindowsBase','PresentationCore','PresentationFramework') | ForEach-Object { "/r:$framework\WPF\$_.dll" }
    $refs += "/r:$framework\System.Runtime.dll"
    $refs += "/r:$framework\System.Runtime.WindowsRuntime.dll"
    $refs += @('Foundation','Globalization','Graphics','Storage','Media') | ForEach-Object { "/r:$env:WINDIR\System32\WinMetadata\Windows.$_.winmd" }
    $icon = @()
    if (Test-Path .\Compass.ico) { $icon += '/win32icon:Compass.ico' }
    $target = @('/target:winexe', '/out:Voyage.exe')
    if ($Test) { $target = @('/target:exe', '/out:test\Smoke.exe', '/main:Soundings.Smoke', 'test\WindowSmoke.cs', 'test\ScanCheck.cs','test\ChainCheck.cs','test\PlacementCheck.cs','test\LootCheck.cs','test\SeaRankCheck.cs') }
    if ($Test) { $target += @('test\FrameMatchCheck.cs','test\BlastRingCheck.cs','test\ChargeCountCheck.cs','test\ScoutCheck.cs') }
    if ($Test) { $target += @('test\MotionTrackCheck.cs','test\AutoProgressCheck.cs','test\FollowCheck.cs','test\ZoneCheck.cs') }
    $target += 'PlacementZone.cs'
    $vision = @('MapFeatures.cs','MapVision.cs','IslandScan.cs','ScoutDesk.cs','ScanControls.cs','FrameMatch.cs','BlastRing.cs','ChargeCount.cs','Follow.cs','AutoProgress.cs','MotionTrack.cs')
    & "$framework\csc.exe" /nologo /codepage:65001 @target /platform:x64 /optimize+ /resource:Shell.xaml,Shell.xaml /resource:Runes.txt,Runes.txt /r:System.Xaml.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll @refs @icon @vision Window.cs VoyageData.cs Islands.cs Routes.cs Ledger.cs GameLog.cs LocalOcr.cs GameView.cs SailingScan.cs Live.cs Loot.cs SeaRank.cs Chain.cs Placement.cs ChartPage.cs ChartBoard.cs Chart.cs GuideOverlay.cs
    if ($LASTEXITCODE) {throw 'Build failed.'}
    if ($Test) { & .\test\Smoke.exe; if ($LASTEXITCODE) {throw 'Tests failed.'} }
} finally { Pop-Location }

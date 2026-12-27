# Windows PowerShell 5.1 / WPF. Only Read-VoyageImageText accesses the clipboard.
function Read-VoyageBitmapText {
    [CmdletBinding()]
    param([Parameter(Mandatory)][System.Windows.Media.Imaging.BitmapSource] $Image)

    $ErrorActionPreference = 'Stop'
    try {
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        $ocr = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
        $resultType = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType=WindowsRuntime]
        $languages = @($ocr::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -match '^zh(-|$)' })
    } catch {
        throw '无法加载 Windows 本地文字识别，请用 Windows PowerShell 5.1 启动。'
    }
    if (!$languages.Count) {
        throw '请在 Windows 语言设置中安装中文光学字符识别（OCR）功能。'
    }
    $language = $languages | Where-Object { $_.LanguageTag -match '^zh-(Hans|CN|SG)' } | Select-Object -First 1
    if (!$language) { $language = $languages[0] }

    $bitmap = $null
    try {
        $engine = $ocr::TryCreateFromLanguage($language)
        if (!$engine) { throw 'OCR' }
        # Keep 4K at native resolution. Bound both pixel count and the WinRT dimension.
        $limit = [Math]::Min(4096, [int]$ocr::MaxImageDimension)
        $longest = [Math]::Max($Image.PixelWidth, $Image.PixelHeight)
        if ($longest -gt $limit) {
            $scale = $limit / [double]$longest
            $transform = [System.Windows.Media.ScaleTransform]::new($scale, $scale)
            $Image = [System.Windows.Media.Imaging.TransformedBitmap]::new($Image, $transform)
        }
        $gray = [System.Windows.Media.Imaging.FormatConvertedBitmap]::new(
            $Image, [System.Windows.Media.PixelFormats]::Gray8, $null, 0)
        $width = $gray.PixelWidth
        $height = $gray.PixelHeight
        $pixels = [byte[]]::new($width * $height)
        $gray.CopyPixels($pixels, $width, 0)
        $buffer = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions]::AsBuffer($pixels)
        $format = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType=WindowsRuntime]::Gray8
        $bitmap = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]::CreateCopyFromBuffer(
            $buffer, $format, $width, $height)
        $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and
            $_.GetGenericArguments().Length -eq 1 -and $_.GetParameters().Length -eq 1 -and
            $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*'
        } | Select-Object -First 1
        $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($engine.RecognizeAsync($bitmap)))
        $result = $task.GetAwaiter().GetResult()
        $lines = foreach ($line in $result.Lines) {
            $line.Text.Trim() -replace '(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])', ''
        }
        $text = ($lines -join [Environment]::NewLine).Trim()
    } catch {
        throw '本地文字识别失败，请检查中文 OCR 功能或换一张清晰截图。'
    } finally {
        if ($bitmap -is [System.IDisposable]) { ([System.IDisposable]$bitmap).Dispose() }
    }
    if (!$text) { throw '未识别到文字，请框选清晰的文字区域后重试。' }
    return $text
}

function Read-VoyageImageText {
    [CmdletBinding()]
    param()

    if ([System.Threading.Thread]::CurrentThread.ApartmentState -ne 'STA') {
        throw '读取剪贴板需要 STA 模式，请用 powershell.exe -STA 启动。'
    }
    try {
        Add-Type -AssemblyName PresentationCore -ErrorAction Stop
        $image = [System.Windows.Clipboard]::GetImage()
    } catch {
        throw '剪贴板暂时无法读取，请稍后重试。'
    }
    if (!$image) { throw '剪贴板里没有图片，请先复制一张截图。' }
    Read-VoyageBitmapText -Image $image
}

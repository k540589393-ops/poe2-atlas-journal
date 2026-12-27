# Packages committed files only. Run in the repository with PowerShell 7.
param(
    [Parameter(Mandatory=$true)][string]$OutDir,
    [string]$NodeArchive
)
$ErrorActionPreference='Stop'
$version='22.24.0'
$zipHash='4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
$exeHash='f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825'
$source=Split-Path -Parent $PSScriptRoot
$out=[IO.Path]::GetFullPath($OutDir,$PWD.Path)
$asset=Join-Path $out 'poe2-atlas-journal-portable-x64.zip'
if(Test-Path -LiteralPath $asset){throw 'Portable archive already exists.'}
New-Item -ItemType Directory -Force -Path $out | Out-Null
$stage=Join-Path $out ('build-'+[guid]::NewGuid().ToString('N'))
$runtime=Join-Path $stage 'runtime'
New-Item -ItemType Directory -Path $runtime | Out-Null
$archive="node-v$version-win-x64"
if(!$NodeArchive){
    $NodeArchive=Join-Path $out "$archive.zip"
    if(!(Test-Path -LiteralPath $NodeArchive)){
        Invoke-WebRequest -Uri "https://nodejs.org/dist/v$version/$archive.zip" -OutFile $NodeArchive
    }
}
if((Get-FileHash -LiteralPath $NodeArchive).Hash -ne $zipHash){throw 'Unexpected Node.js archive digest.'}
$package=Join-Path $out 'poe2-atlas-journal-windows.zip'
if(Test-Path -LiteralPath $package){throw 'Source archive already exists.'}
git -C $source archive --format=zip -o $package HEAD -- . ':(exclude)test' ':(exclude).gitattributes' ':(exclude).gitignore' ':(exclude)AGENTS.md' ':(exclude)voyage-helper' ':(exclude)tools/verify-client'
if($LASTEXITCODE){throw 'git archive failed.'}
$entries=tar.exe -tf $package
if($LASTEXITCODE -or ($entries -match '(^|/)(profiles|engines|runtime|\.env|\.git|test|work)(/|$)|\.(log|zip|exe|dll|key|pem)$')){throw 'Invalid release content.'}
[IO.Compression.ZipFile]::ExtractToDirectory($package,$stage)
tar.exe -xf $NodeArchive -C $runtime --strip-components=1 "$archive/node.exe" "$archive/LICENSE"
if($LASTEXITCODE){throw 'Node.js extraction failed.'}
$exe=Join-Path $runtime 'node.exe'
if((Get-FileHash -LiteralPath $exe).Hash -ne $exeHash){throw 'Unexpected Node.js binary digest.'}
$sign=Get-AuthenticodeSignature -FilePath $exe
if($sign.Status -ne 'Valid' -or $sign.SignerCertificate.Subject -notmatch 'CN=OpenJS Foundation,'){throw 'Invalid Node.js Authenticode signature.'}
if(!(Test-Path -LiteralPath (Join-Path $runtime 'LICENSE'))){throw 'Missing Node.js license.'}
[IO.Compression.ZipFile]::CreateFromDirectory($stage,$asset)
Get-FileHash -LiteralPath $package,$asset
Write-Host "Staging folder $stage"

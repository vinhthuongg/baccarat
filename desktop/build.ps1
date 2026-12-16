param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../dist')
)

$ErrorActionPreference = 'Stop'
$root = (Get-Item -LiteralPath (Join-Path $PSScriptRoot '..')).FullName
$dist = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
$buildDir = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('baccarat-build-' + [Guid]::NewGuid()))).FullName
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

. (Join-Path $PSScriptRoot 'package.ps1')

$siteZip = Join-Path $buildDir 'site.zip'
$extensionZip = Join-Path $buildDir 'DOM-Bridge.zip'
$tool = Join-Path $buildDir 'Baccarat.exe'
try {
    New-SitePackage -Root $root -SiteZip $siteZip -ExtensionZip $extensionZip

    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    if (!(Test-Path -LiteralPath $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe' }
    & $compiler /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 "/out:$tool" "/resource:$siteZip,site.zip" `
        /reference:System.dll /reference:System.Core.dll /reference:System.IO.Compression.dll /reference:System.Drawing.dll `
        /reference:System.Windows.Forms.dll (Join-Path $PSScriptRoot 'BaccaratTool.cs') (Join-Path $PSScriptRoot 'WifiSession.cs')
    if ($LASTEXITCODE -ne 0) { throw "C# compiler returned $LASTEXITCODE" }
    [void][IO.Directory]::CreateDirectory($dist)
    Copy-Item -LiteralPath $tool -Destination $dist -Force
    Get-Item -LiteralPath (Join-Path $dist 'Baccarat.exe') | Select-Object Name,Length
} finally {
    foreach ($file in @($siteZip,$extensionZip,$tool)) { if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file } }
    [IO.Directory]::Delete($buildDir)
}

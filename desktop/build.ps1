param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../dist'),
    [string]$LicenseServer = 'http://127.0.0.1:8791',
    [string]$LicensePublicKey = (Join-Path $PSScriptRoot 'license-public.bin')
)

$ErrorActionPreference = 'Stop'
$LicensePublicKey = (Get-Item -LiteralPath $LicensePublicKey).FullName
if ((Get-Item -LiteralPath $LicensePublicKey).Length -ne 384) { throw 'Expected a 3072-bit RSA public modulus.' }
$uri = [Uri]$LicenseServer
if (!$uri.IsAbsoluteUri -or $uri.UserInfo -or $uri.Query -or $uri.Fragment -or $uri.AbsolutePath -ne '/' -or
    ($uri.Scheme -ne 'https' -and !($uri.Scheme -eq 'http' -and $uri.Host -eq '127.0.0.1'))) {
    throw 'Use an HTTPS origin or a local license server on 127.0.0.1.'
}
$root = (Get-Item -LiteralPath (Join-Path $PSScriptRoot '..')).FullName
$dist = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
$buildDir = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('baccarat-build-' + [Guid]::NewGuid()))).FullName
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

. (Join-Path $PSScriptRoot 'package.ps1')

$siteZip = Join-Path $buildDir 'site.zip'
$extensionZip = Join-Path $buildDir 'DOM-Bridge.zip'
$tool = Join-Path $buildDir 'Baccarat.exe'
$endpoint = Join-Path $buildDir 'license.endpoint'
try {
    [IO.File]::WriteAllText($endpoint,$uri.GetLeftPart([UriPartial]::Authority),[Text.UTF8Encoding]::new($false))
    New-SitePackage -Root $root -SiteZip $siteZip -ExtensionZip $extensionZip

    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    if (!(Test-Path -LiteralPath $compiler)) { $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe' }
    & $compiler /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 "/out:$tool" "/resource:$siteZip,site.zip" `
        /reference:System.dll /reference:System.Core.dll /reference:System.IO.Compression.dll /reference:System.Drawing.dll `
        "/resource:$LicensePublicKey,license.modulus" "/resource:$endpoint,license.endpoint" `
        /reference:System.Security.dll /reference:System.Runtime.Serialization.dll /reference:System.Xml.dll `
        /reference:System.Windows.Forms.dll (Join-Path $PSScriptRoot 'BaccaratTool.cs') (Join-Path $PSScriptRoot 'WifiSession.cs') `
        (Join-Path $PSScriptRoot 'BaccaratLicense.cs') (Join-Path $PSScriptRoot 'ActivationForm.cs')
    if ($LASTEXITCODE -ne 0) { throw "C# compiler returned $LASTEXITCODE" }
    [void][IO.Directory]::CreateDirectory($dist)
    Copy-Item -LiteralPath $tool -Destination $dist -Force
    Get-Item -LiteralPath (Join-Path $dist 'Baccarat.exe') | Select-Object Name,Length
} finally {
    foreach ($file in @($siteZip,$extensionZip,$tool,$endpoint)) { if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file } }
    [IO.Directory]::Delete($buildDir)
}

param(
    [string]$EsbuildPath,
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../dist')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

# The Windows PowerShell launched by build.bat may not have Get-FileHash.
function Get-BundleStreamHash([IO.Stream]$Stream) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($Stream)) }
    finally { $sha.Dispose() }
}

# A previous build is disposable only if every file is still in its original ZIP.
# Keep the entire folder for recovery if anyone added or changed a file.
function Test-OriginalBundle($Directory, $Archive) {
    if (!(Test-Path -LiteralPath $Archive -PathType Leaf)) { return $false }
    $zip = [IO.Compression.ZipFile]::OpenRead($Archive)
    try {
        foreach ($item in Get-ChildItem -LiteralPath $Directory -Force -Recurse) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { return $false }
            if ($item.PSIsContainer) { continue }
            $name = $item.FullName.Substring($Directory.Length + 1).Replace('\','/')
            $entry = $zip.GetEntry("V79-Mobile/$name")
            if (!$entry -or $entry.Length -ne $item.Length) { return $false }
            $stream = $entry.Open()
            try { $expected = Get-BundleStreamHash $stream }
            finally { $stream.Dispose() }
            $stream = [IO.File]::OpenRead($item.FullName)
            try {
                if ((Get-BundleStreamHash $stream) -ne $expected) { return $false }
            } finally { $stream.Dispose() }
        }
        return $true
    } finally { $zip.Dispose() }
}

function Publish-MobileBundle($Stage, $Destination) {
    $current = Join-Path $Destination 'V79-Mobile'
    $archive = Join-Path $Destination 'V79-Mobile.zip'
    $previous = Join-Path $Destination ('V79-Mobile.previous-' + [Guid]::NewGuid())
    $incoming = Join-Path $Stage 'V79-Mobile'
    $zip = Join-Path $Stage 'V79-Mobile.zip'
    $oldZip = Join-Path $Stage 'previous.zip'
    $hasCurrent = Test-Path -LiteralPath $current -PathType Container
    if ($hasCurrent) {
        # V79-Mobile and v79-mobile name the same folder on Windows when
        # someone passes the project root as -OutputDirectory.
        $existing = Get-Item -LiteralPath $current -Force
        if ($existing.FullName -eq $PSScriptRoot -or ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            (Test-Path -LiteralPath (Join-Path $current 'src'))) {
            throw "Refusing to replace a source or linked directory: $current"
        }
        [IO.Directory]::Move($current, $previous)
    }
    try {
        [IO.Directory]::Move($incoming, $current)
        try {
            if ([IO.File]::Exists($archive)) { [IO.File]::Replace($zip, $archive, $oldZip) }
            else { [IO.File]::Move($zip, $archive) }
        } catch {
            [IO.Directory]::Move($current, $incoming)
            throw
        }
    } catch {
        if ($hasCurrent) { [IO.Directory]::Move($previous, $current) }
        throw
    }
    if ($hasCurrent) {
        try {
            if ([IO.Path]::GetDirectoryName($previous) -eq $Destination -and (Test-OriginalBundle $previous $oldZip)) {
                Remove-Item -LiteralPath $previous -Recurse -Force
            } else { Write-Warning "Kept previous folder with unverified files: $previous" }
        } catch { Write-Warning "Kept previous folder at $previous. $_" }
    }
}

$outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
$dist = [IO.Directory]::CreateDirectory($outputPath).FullName
$stage = (New-Item -ItemType Directory -Path (Join-Path $dist ('.mobile-' + [Guid]::NewGuid()))).FullName
$bundle = [IO.Directory]::CreateDirectory((Join-Path $stage 'V79-Mobile')).FullName
Push-Location -LiteralPath $PSScriptRoot
try {
    $entry = Join-Path $bundle 'app.js'
    $options = @('src/app.js','--bundle','--platform=browser','--target=es2020','--charset=utf8',"--outfile=$entry")
    if ($EsbuildPath) { & $EsbuildPath @options }
    else { & npm.cmd exec --yes --package=esbuild@0.25.12 -- esbuild @options }
    if ($LASTEXITCODE) { throw 'JavaScript bundling failed' }

    $html = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'index.html'))
    $offline = $html.Replace('type="module" src="src/app.js', 'defer src="app.js')
    if ($offline -eq $html) { throw 'Missing mobile entry script' }
    [IO.File]::WriteAllText((Join-Path $bundle 'index.html'), $offline, [Text.UTF8Encoding]::new($false))
    $zip = [IO.Compression.ZipFile]::Open((Join-Path $stage 'V79-Mobile.zip'), 'Create')
    try {
        foreach ($name in 'index.html','app.js') {
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $bundle $name), "V79-Mobile/$name")
        }
        foreach ($file in Get-ChildItem -LiteralPath 'styles','media' -File -Recurse) {
            $name = $file.FullName.Substring($PSScriptRoot.Length + 1).Replace('\','/')
            if ($name -ne 'media/fonts/LICENSE' -and $file.Extension -notin
                '.css','.avif','.gif','.jpg','.jpeg','.png','.svg','.webp','.woff2') { continue }
            $dest = Join-Path $bundle $name
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
            Copy-Item -LiteralPath $file.FullName -Destination $dest -Force
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $dest, "V79-Mobile/$name")
        }
    } finally { $zip.Dispose() }
    Publish-MobileBundle $stage $dist
} finally {
    Pop-Location
    if ([IO.Path]::GetDirectoryName($stage) -eq $dist -and [IO.Path]::GetFileName($stage) -like '.mobile-*') {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}

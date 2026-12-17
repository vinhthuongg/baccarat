# Build away from dist/ and verify the files a clean checkout will ship.
param(
    [string]$EsbuildPath,
    [switch]$Ui
)
$ErrorActionPreference = 'Stop'
$root = (Get-Item -LiteralPath (Join-Path $PSScriptRoot '..')).FullName
$output = Join-Path $root '.artifacts/check'
$python = Join-Path $root 'key-server/.venv/Scripts/python.exe'

function Assert-PackagedFiles($Archive, $Directory, $Prefix) {
    $base = (Get-Item -LiteralPath $Directory).FullName
    foreach ($file in Get-ChildItem -File -Recurse -LiteralPath $base) {
        $name = $Prefix + $file.FullName.Substring($base.Length + 1).Replace('\','/')
        $entry = $Archive.GetEntry($name)
        if (!$entry) { throw "Missing in build: $name" }
        $stream = $entry.Open()
        try {
            if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) {
                throw "Built file differs from source: $name"
            }
        } finally { $stream.Dispose() }
    }
}

function Test-Packages {
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $exe = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Join-Path $output 'Baccarat.exe')))
    if (($exe.GetManifestResourceNames() -match '^license\.') -or
        $exe.GetType('BaccaratLicense') -or $exe.GetType('ActivationForm')) {
        throw 'Unexpected activation code or license resources in desktop build'
    }

    $site = [IO.Compression.ZipArchive]::new($exe.GetManifestResourceStream('site.zip'))
    $mobile = [IO.Compression.ZipFile]::OpenRead((Join-Path $output 'V79-Mobile.zip'))
    try {
        if (!$site.GetEntry('session-status.js') -or $site.GetEntry('license-status.js')) {
            throw 'Expected only the local session monitor'
        }
        Assert-PackagedFiles $site 'web' 'web/'
        Assert-PackagedFiles $site 'assets' 'assets/'
        $bundle = Join-Path $output 'V79-Mobile'
        Assert-PackagedFiles $mobile $bundle 'V79-Mobile/'
        if ($mobile.Entries.Count -ne @(Get-ChildItem -LiteralPath $bundle -File -Recurse).Count) {
            throw 'Mobile ZIP and unpacked folder have different file counts'
        }
        foreach ($dir in 'styles','media') {
            Assert-PackagedFiles $site "v79-mobile/$dir" "mobile/$dir/"
            Assert-PackagedFiles $mobile "v79-mobile/$dir" "V79-Mobile/$dir/"
        }
        $bridge = [IO.Compression.ZipArchive]::new($site.GetEntry('DOM-Bridge.zip').Open())
        try { Assert-PackagedFiles $bridge 'dom-bridge' '' } finally { $bridge.Dispose() }
        foreach ($zip in $site,$mobile) {
            $bad = $zip.Entries.FullName | Where-Object { $_ -match '(^|/)(tests|key-server|\.venv|__pycache__)/|\.(pem|bkr|sqlite3|pyc)$' }
            if ($bad) { throw "Unexpected files in release: $bad" }
        }
        Write-Host 'PASS packaged resources, unpacked Mobile, extension and desktop without activation'
    } finally {
        $mobile.Dispose()
        $site.Dispose()
    }
}

function Test-Integration {
    if (!(Test-Path -LiteralPath $python)) { throw 'Set up key-server/.venv first. See README.md.' }
    Push-Location -LiteralPath (Join-Path $root 'key-server')
    try {
        & $python -X utf8 -B start.py manage test portal
        if ($LASTEXITCODE) { throw 'Key server tests failed' }
        & $python -X utf8 -B smoke.py
        if ($LASTEXITCODE) { throw 'Key server UI and backup tests failed' }
    } finally { Pop-Location }

    $oldDist = $env:BACCARAT_DIST
    $oldOutput = $env:BACCARAT_TEST_OUTPUT
    try {
        $env:BACCARAT_DIST = $output
        $env:BACCARAT_TEST_OUTPUT = $output
        & $python -X utf8 -B -u desktop/tests/startup.py --ui --fixtures
        if ($LASTEXITCODE) { throw 'Desktop integration tests failed' }
        & node desktop/tests/withdraw.cjs
        if ($LASTEXITCODE) { throw 'Wallet UI tests failed' }
    } finally {
        $env:BACCARAT_DIST = $oldDist
        $env:BACCARAT_TEST_OUTPUT = $oldOutput
    }
}

Push-Location -LiteralPath $root
try {
    & node --test --test-isolation=none v79-mobile/tests/data.test.mjs
    if ($LASTEXITCODE) { throw 'Failed catalog validation' }

    & .\v79-mobile\build.ps1 -OutputDirectory $output -EsbuildPath $EsbuildPath
    & .\desktop\build.ps1 -OutputDirectory $output
    Test-Packages
    if ($Ui) { Test-Integration }
} finally {
    Pop-Location
}

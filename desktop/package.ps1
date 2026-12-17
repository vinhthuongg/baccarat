# Only build-time resources are included. Keep tests, local settings and the
# licensing service outside the web roots.
function Add-PackageFile($Zip, $Name, $Path) {
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip, $Path, $Name)
}

function Add-PackageText($Zip, $Name, $Text) {
    $writer = [IO.StreamWriter]::new($Zip.CreateEntry($Name).Open(), [Text.UTF8Encoding]::new($false))
    try { $writer.Write($Text) } finally { $writer.Dispose() }
}

function Add-PackageDirectory($Zip, $Directory, $Prefix, $Extensions) {
    $dir = (Get-Item -LiteralPath $Directory).FullName
    foreach ($file in Get-ChildItem -File -Recurse -LiteralPath $dir) {
        if ($file.Extension -notin $Extensions) { continue }
        $name = $Prefix + $file.FullName.Substring($dir.Length + 1).Replace('\','/')
        Add-PackageFile $Zip $name $file.FullName
    }
}

function Add-MobilePages($Zip, $Mobile) {
    $html = [IO.File]::ReadAllText((Join-Path $Mobile 'index.html'))
    $entry = '<script type="module"'
    if (!$html.Contains($entry) -or !$html.Contains('<body>')) { throw 'Missing mobile entry point' }

    # Same document, routes and entry point. Only the transport differs.
    $wifi = @('wifi-account.js', 'settlement.js', 'src/table/wire/result-wire.js', 'wagers.js') |
        ForEach-Object { '<script defer src="' + $_ + '"></script>' }
    $guest = $html.Replace("default-src 'self';", "default-src 'self'; img-src 'self' blob:;")
    $guest = $guest.Replace($entry, ($wifi -join ([char]10 + '  ')) + [char]10 + '  ' + $entry)
    Add-PackageText $Zip 'desktop/wifi-mobile.html' $guest

    $scripts = @(
        'web/shared/settlement.js', 'dom-bridge/result-wire.js', 'web/shared/wagers.js',
        'web/studio/studio-delay.js', 'web/studio/studio-dom.js', 'web/studio/studio-player.js',
        'desktop/mobile-host.js'
    ) | ForEach-Object { '<script defer src="/' + $_ + '"></script>' }
    $html = $html.Replace("default-src 'self';", "default-src 'self'; media-src 'self' blob:;")
    $html = $html.Replace($entry, ($scripts -join ([char]10 + '  ')) + [char]10 + '  ' + $entry)
    Add-PackageText $Zip 'mobile/index.html' $html
}

function Add-MobileScripts($Zip, $Mobile, $Bridge) {
    # The guest URL includes a private session prefix. All imports must stay
    # below it. Only the three public decoders may be loaded by a guest.
    $src = Join-Path $Mobile 'src'
    foreach ($file in Get-ChildItem -File -Recurse -LiteralPath $src -Filter '*.js') {
        $name = 'mobile/src/' + $file.FullName.Substring($src.Length + 1).Replace('\','/')
        if ($name -ne 'mobile/src/table/feed.js') {
            Add-PackageFile $Zip $name $file.FullName
            continue
        }
        $feed = [IO.File]::ReadAllText($file.FullName)
        foreach ($decoder in 'roads-wire.js','result-wire.js','statistics-wire.js') {
            $source = '../../../dom-bridge/' + $decoder
            if (!$feed.Contains($source)) { throw "Missing decoder import: $decoder" }
            $feed = $feed.Replace($source, './wire/' + $decoder)
            Add-PackageFile $Zip ('mobile/src/table/wire/' + $decoder) (Join-Path $Bridge $decoder)
        }
        Add-PackageText $Zip $name $feed
    }
}

function New-SitePackage($Root, $SiteZip, $ExtensionZip) {
    $bridge = Join-Path $Root 'dom-bridge'
    $mobile = Join-Path $Root 'v79-mobile'
    $media = @('.avif','.gif','.jpg','.jpeg','.png','.svg','.webp','.woff2','.txt')
    $extension = [IO.Compression.ZipFile]::Open($ExtensionZip, 'Create')
    try {
        Add-PackageDirectory $extension $bridge '' @('.js','.css','.json','.html')
    } finally { $extension.Dispose() }

    $zip = [IO.Compression.ZipFile]::Open($SiteZip, 'Create')
    try {
        $entries = @(
            'index.html','tool.html','desktop/mobile-host.js','desktop/mobile-controls.js',
            'desktop/wifi-host.js','desktop/wifi-view.js','desktop/wifi-view.html',
            'desktop/wifi-account.js','desktop/wifi-ledger.js','desktop/vendor/qr.js','desktop/vendor/qr.LICENSE.txt',
            'dom-bridge/roads-wire.js','dom-bridge/result-wire.js','dom-bridge/statistics-wire.js','dom-bridge/notice-wire.js'
        )
        foreach ($name in $entries) { Add-PackageFile $zip $name (Join-Path $Root $name) }
        Add-PackageDirectory $zip (Join-Path $Root 'web') 'web/' @('.js','.css')
        Add-PackageDirectory $zip (Join-Path $Root 'assets') 'assets/' $media
        Add-PackageFile $zip 'session-status.js' (Join-Path $Root 'desktop/session-status.js')
        Add-PackageFile $zip 'DOM-Bridge.zip' $ExtensionZip
        Add-PackageDirectory $zip (Join-Path $mobile 'styles') 'mobile/styles/' @('.css')
        Add-PackageDirectory $zip (Join-Path $mobile 'media') 'mobile/media/' $media
        Add-PackageFile $zip 'mobile/media/fonts/LICENSE' (Join-Path $mobile 'media/fonts/LICENSE')
        Add-MobileScripts $zip $mobile $bridge
        Add-MobilePages $zip $mobile
    } finally { $zip.Dispose() }
}

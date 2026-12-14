[CmdletBinding()]
param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
try {
    $markerName = '.codex-enhancement-install'
    $targetDir = Join-Path $PSScriptRoot 'installed'
    if ((Split-Path -Leaf $PSScriptRoot) -eq 'installed' -and
        (Test-Path -LiteralPath (Join-Path $PSScriptRoot $markerName) -PathType Leaf)) {
        $targetDir = $PSScriptRoot
    }

    if (-not (Test-Path -LiteralPath $targetDir)) {
        Write-Output '当前目录下没有已安装的增强插件。'
        exit 0
    }
    $directory = Get-Item -LiteralPath $targetDir -Force
    $markerPath = Join-Path $targetDir $markerName
    if (-not $directory.PSIsContainer -or $directory.FullName -ne [IO.Path]::GetFullPath($targetDir) -or
        ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        -not (Test-Path -LiteralPath $markerPath -PathType Leaf) -or
        (Get-Content -LiteralPath $markerPath -Raw) -ne 'CodexEnhancementPlugin') {
        throw "无法确认是插件安装目录：$targetDir"
    }
    if (Get-ChildItem -LiteralPath $targetDir -Recurse -Force -Attributes ReparsePoint | Select-Object -First 1) {
        throw "安装目录中存在链接或重解析点：$targetDir"
    }

    $shortcutPath = Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex Enhancement Plugin.lnk'
    $launcherPath = Join-Path $targetDir 'CodexEnhancementPlugin.exe'
    $ownsShortcut = (Test-Path -LiteralPath $shortcutPath -PathType Leaf) -and
        ((New-Object -ComObject WScript.Shell).CreateShortcut($shortcutPath).TargetPath -eq $launcherPath)
    if ($CheckOnly) {
        Write-Output "UNINSTALL_CHECK_OK path=$targetDir startMenuLink=$ownsShortcut"
        exit 0
    }

    $injectPattern = '(?:^|\s)"?' + [regex]::Escape((Join-Path $targetDir 'inject.cjs')) + '"?\s+\d+\s*$'
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { $_.CommandLine -match $injectPattern } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction Stop }

    if ($ownsShortcut) {
        $backup = Join-Path $targetDir 'start-original.lnk'
        if (Test-Path -LiteralPath $backup -PathType Leaf) {
            Copy-Item -LiteralPath $backup -Destination $shortcutPath -Force
        } else {
            Remove-Item -LiteralPath $shortcutPath
        }
    }
    if ((Get-Location).Provider.Name -eq 'FileSystem' -and
        ([IO.Path]::GetFullPath((Get-Location).Path) + '\').StartsWith($targetDir + '\', [StringComparison]::OrdinalIgnoreCase)) {
        Set-Location -LiteralPath (Split-Path -Parent $targetDir)
    }
    $videos = Join-Path $targetDir 'videos'
    if (Test-Path -LiteralPath $videos -PathType Container) {
        $bundled = @{}
        $manifest = Join-Path $targetDir 'SHA256SUMS.txt'
        if (Test-Path -LiteralPath $manifest -PathType Leaf) {
            foreach ($line in Get-Content -LiteralPath $manifest -Encoding UTF8) {
                if ($line -match '^([a-f0-9]{64})  videos/(baili(?:-awake)?\.mp4)$') { $bundled[$Matches[2]] = $Matches[1] }
            }
        }
        $personal = @(Get-ChildItem -LiteralPath $videos -Force | Where-Object {
            $_.PSIsContainer -or -not $bundled.ContainsKey($_.Name) -or (Get-FileHash -LiteralPath $_.FullName).Hash -ne $bundled[$_.Name]
        })
        if ($personal.Count) {
            $savedVideos = Join-Path (Split-Path -Parent $targetDir) ('videos-backup-' + [Guid]::NewGuid().ToString('N'))
            New-Item -ItemType Directory -Path $savedVideos | Out-Null
            foreach ($item in $personal) { Move-Item -LiteralPath $item.FullName -Destination $savedVideos }
            Write-Output "个人视频已保留在 $savedVideos"
        }
    }
    Remove-Item -LiteralPath $targetDir -Recurse -Force
    Write-Output "UNINSTALL_OK path=$targetDir"
} catch {
    Write-Error $_.Exception.Message
    exit 1
}

param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$bundleDir = $PSScriptRoot
if ((Split-Path -Leaf $bundleDir) -eq 'installed' -and
    (Test-Path -LiteralPath (Join-Path $bundleDir '.codex-enhancement-install') -PathType Leaf)) {
    $bundleDir = Split-Path -Parent $bundleDir
}
$installer = Join-Path $bundleDir 'Install-CodexEnhancementPlugin.ps1'
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) { Write-Error '缺少 Install-CodexEnhancementPlugin.ps1。'; exit 1 }
try {
    & $installer @PSBoundParameters
    if (-not $?) { exit 1 }
} catch {
    Write-Error $_.Exception.Message
    exit 1
}

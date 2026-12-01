$ErrorActionPreference='Stop'
try {
    $targetDir=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'CodexEnhancementPlugin'))
    if([IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') -ne $targetDir.TrimEnd('\')){throw '请运行安装目录 %LOCALAPPDATA%\CodexEnhancementPlugin 中的卸载程序。'}
    if(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue){throw '请先完全退出 Codex。'}
    $shell=New-Object -ComObject WScript.Shell
    foreach($entry in @(@{Path=(Join-Path ([Environment]::GetFolderPath('Desktop')) 'Codex Enhancement Plugin.lnk');Backup='desktop-original.lnk'},@{Path=(Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex Enhancement Plugin.lnk');Backup='start-original.lnk'})){
        if(Test-Path -LiteralPath $entry.Path){
            if($shell.CreateShortcut($entry.Path).TargetPath -eq (Join-Path $targetDir 'CodexEnhancementPlugin.exe')){
                Remove-Item -LiteralPath $entry.Path
                $backup=Join-Path $targetDir $entry.Backup
                if(Test-Path -LiteralPath $backup){Copy-Item -LiteralPath $backup -Destination $entry.Path;Remove-Item -LiteralPath $backup}
            }
        }
    }
    foreach($name in @('CodexEnhancementPlugin.exe','Launcher.cs','launcher.config','sidebar-toggle.js','inject.cjs','native-list-loader.cjs','dashboard-data.cjs','dashboard-ui.js','dashboard.css','package.json','安装.cmd','安装.ps1','Install-CodexEnhancementPlugin.ps1','verify-live-update.cjs','SHA256SUMS.txt','卸载.cmd','README.md','probe.log','卸载.ps1')){
        $file=Join-Path $targetDir $name
        if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}
    }
    Write-Host '卸载完成，原快捷方式已恢复，Codex 和聊天数据保留。' -ForegroundColor Green
} catch {Write-Host $_.Exception.Message -ForegroundColor Red}
Read-Host '按回车关闭'

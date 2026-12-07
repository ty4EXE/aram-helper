$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

Write-Host "[1/6] Stopping any running AramHelper / backend processes..."
Get-Process AramHelper -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -like "*dist-server*index.js*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Write-Host "[2/6] Running npm run build (frontend + backend)..."
npm run build
if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE" }

$releaseRoot = Join-Path $projectRoot "release"
$bundleDir = Join-Path $releaseRoot "ARAM-Helper-Portable"
$zipPath = Join-Path $releaseRoot "ARAM-Helper-Portable-win-x64.zip"

if (Test-Path $bundleDir) { Remove-Item -Recurse -Force $bundleDir }
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
New-Item -ItemType Directory -Path $bundleDir | Out-Null

Write-Host "[3/6] Publishing self-contained AramHelper.exe (.NET 8 win-x64)..."
# Use an isolated NuGet package cache for self-contained runtime packs to avoid corrupted default cache blocks
$isolatedNugetCache = Join-Path $env:LOCALAPPDATA "aram-helper\publish-nuget"
New-Item -ItemType Directory -Force -Path $isolatedNugetCache | Out-Null
$prevNugetPackages = $env:NUGET_PACKAGES
$env:NUGET_PACKAGES = $isolatedNugetCache
try {
    dotnet publish (Join-Path $projectRoot "native-shell\AramHelperShell.csproj") `
        -c Release `
        -r win-x64 `
        --self-contained true `
        -p:PublishSingleFile=true `
        -p:IncludeNativeLibrariesForSelfExtract=true `
        -p:EnableCompressionInSingleFile=true `
        -p:DebugType=None `
        -p:DebugSymbols=false `
        -o $bundleDir
    if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed with exit code $LASTEXITCODE" }
}
finally {
    $env:NUGET_PACKAGES = $prevNugetPackages
}

# Remove any leftover pdb files just in case
Get-ChildItem $bundleDir -Filter "*.pdb" -ErrorAction SilentlyContinue | Remove-Item -Force

Write-Host "[4/6] Bundling dist/, dist-server/, package.json, and portable node.exe..."
Copy-Item -Recurse -Force (Join-Path $projectRoot "dist") (Join-Path $bundleDir "dist")
Copy-Item -Recurse -Force (Join-Path $projectRoot "dist-server") (Join-Path $bundleDir "dist-server")

$runtimeDir = Join-Path $bundleDir "runtime"
New-Item -ItemType Directory -Path $runtimeDir | Out-Null
$nodeCmd = Get-Command node -ErrorAction Stop
Copy-Item -Force $nodeCmd.Source (Join-Path $runtimeDir "node.exe")

# Minimal ESM package descriptor for dist-server (uses Node built-ins only)
$pkgObj = Get-Content (Join-Path $projectRoot "package.json") -Raw | ConvertFrom-Json
$minimalPkg = @{
    name = $pkgObj.name
    private = $true
    version = $pkgObj.version
    type = "module"
} | ConvertTo-Json
[System.IO.File]::WriteAllText((Join-Path $bundleDir "package.json"), $minimalPkg + "`r`n", [System.Text.UTF8Encoding]::new($false))

Write-Host "[5/6] Writing friend-friendly readme (使用說明.txt)..."
$readmeText = @"
============================================================
  ARAM 助手 (LoL 隨機單中 / ARAM: Mayhem 即時戰術助手)
  免安裝綠色試玩版 v$($pkgObj.version)
============================================================

【如何啟動】
1. 將整個資料夾解壓縮到任意路徑（建議不要放在需要系統管理員權限的 C:\Program Files）。
2. 直接雙擊執行 `AramHelper.exe`。
   （無需安裝 Node.js、無需安裝 .NET Runtime）

【Vanguard 合規與安全性】
- 絕不讀取 League of Legends.exe 記憶體、不注入 DLL、不掛鉤畫面。
- 僅透過官方本機唯讀介面（LCU lockfile 與 127.0.0.1:2999 Live Client Data API）
  搭配 Windows 純 OS 層置頂透明視窗與螢幕區域文字辨識運作。

【預設快捷鍵（可在右上角「⚙ 設定」自由修改）】
- Alt+E ：顯示 / 隱藏主視窗（或遊戲中顯隱 HUD）
- Alt+H ：切換遊戲模式透明穿透 HUD / 完整戰況視窗
- F2    ：遊戲模式中切換「滑鼠穿透」與「可觸碰滾動」（可查看詳情與調整流派）
- F3    ：手動立即掃描畫面上的「增幅裝置三選一 / 四選一」卡片
- F4    ：隨時召喚 / 切換完整戰況詳細面板（1600×980）
- F5    ：遊戲中／詳細面板即時切換出裝流派（如 AP 趙信、AP/坦墨菲特等）

【給朋友的小提醒】
- 還沒開遊戲前，可點主視窗內的「免開遊戲・立即體驗模擬模式」先試用選角與對局分析。
- 若進入遊戲想在畫面上使用「自動掃描大亂鬥增幅裝置」，建議遊戲使用「無邊框視窗」或視窗化，
  並確認 Windows 已安裝繁體中文（台灣）語音/OCR 語言套件。
- 完整關閉程式：請在右下角系統匣圖示上按右鍵 → 「結束 ARAM Helper」。
"@
[System.IO.File]::WriteAllText((Join-Path $bundleDir "使用說明.txt"), $readmeText, [System.Text.UTF8Encoding]::new($true))

Write-Host "[6/6] Creating portable & lightweight update zip archives..."
Compress-Archive -Path (Join-Path $bundleDir "*") -DestinationPath $zipPath -CompressionLevel Optimal -Force

$updateStageDir = Join-Path $releaseRoot "_update_stage"
$updateZipPath = Join-Path $releaseRoot "ARAM-Helper-Update-win-x64.zip"
if (Test-Path $updateStageDir) { Remove-Item -Recurse -Force $updateStageDir }
if (Test-Path $updateZipPath) { Remove-Item -Force $updateZipPath }
New-Item -ItemType Directory -Path $updateStageDir | Out-Null

Copy-Item -Force (Join-Path $bundleDir "AramHelper.exe") (Join-Path $updateStageDir "AramHelper.exe")
Copy-Item -Force (Join-Path $bundleDir "package.json") (Join-Path $updateStageDir "package.json")
Copy-Item -Force (Join-Path $bundleDir "使用說明.txt") (Join-Path $updateStageDir "使用說明.txt")
Copy-Item -Recurse -Force (Join-Path $bundleDir "dist") (Join-Path $updateStageDir "dist")
Copy-Item -Recurse -Force (Join-Path $bundleDir "dist-server") (Join-Path $updateStageDir "dist-server")
Compress-Archive -Path (Join-Path $updateStageDir "*") -DestinationPath $updateZipPath -CompressionLevel Optimal -Force
Remove-Item -Recurse -Force $updateStageDir

$zipSizeMb = [Math]::Round((Get-Item $zipPath).Length / 1MB, 1)
$updSizeMb = [Math]::Round((Get-Item $updateZipPath).Length / 1MB, 1)
Write-Host "Portable bundle ready:"
Write-Host "  Folder:     $bundleDir"
Write-Host "  Full Zip:   $zipPath ($zipSizeMb MB)"
Write-Host "  Update Zip: $updateZipPath ($updSizeMb MB)"

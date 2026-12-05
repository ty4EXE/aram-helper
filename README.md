# ARAM Helper — 隨機單中／大亂鬥戰術助手

Windows 專用、完全合規 Vanguard 的輕量即時 ARAM／ARAM: Mayhem 助手。

## 核心功能
- **100% Vanguard 安全**：不讀取遊戲記憶體、不注入 DLL、不 Hook DirectX；僅存取官方本機唯讀介面（LCU `lockfile` 與 `127.0.0.1:2999` Live Client API）、Windows 原生圖層置頂穿透 HUD，以及螢幕區域 WinRT `zh-Hant-TW` OCR。
- **選角階段**：英雄 ARAM 平衡係數、我方傷害／前排陣容警示、雙流派轉型提示、備選池補位標籤、一鍵同步 `[ARAM助手]` 商店裝備頁與一鍵寫入符文。
- **對局中即時追蹤**：動態偵測敵方 5 人實裝流派（識別 AP 墨菲特等非主流出裝）、7 項敵方威脅條、自動依敵陣調整針對裝備與買裝進度，以及 **OP.GG ARAM: Mayhem 增幅裝置三選一 / 四選一**辨識與推薦。
- **GitHub Releases 一鍵線上更新**：標題列與設定面板提供「檢查更新」按鈕，發現新版可直接自動下載差量更新包並重啟。

## 開發環境建置
```powershell
npm install
npm test
npm run build
dotnet build native-shell/AramHelperShell.csproj -c Release
```

## 打包與發佈新版本給朋友（GitHub Releases 自動更新流程）
1. 修改程式後，執行發佈腳本（自動更新版號、跑測試、建置完整版 + 輕量更新包、推送 GitHub 並建立 Release）：
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/release.ps1 -Version 0.1.1 -Notes "說明本次更新內容"
   ```
   或直接透過 npm script：
   ```powershell
   npm run release -- -Version 0.1.1 -Notes "修復問題與優化推薦"
   ```
2. 發佈完成後，朋友只需在自己的 **ARAM Helper** 視窗點擊上方「**檢查更新**」→「**立即更新**」，程式就會自動從 GitHub Releases 下載更新包、覆蓋新版檔案並重啟，無需每次手動傳壓縮檔。

# 試算表行動檢視器 (Sheet Mobile Viewer)

專為手機 Chrome 設計的 Google 試算表檢視網頁，透過 **Google OAuth 2.0** 驗證身分，確保**僅限原試算表共用名單內的有權限帳號**才能讀取與觀看資料。

- **目標試算表 ID**：`1cADT3YKhyb2y1Kk86zolOvCevWzlXLTtOHDDZTWAfLI`
- **目標工作表 GID**：`2110360699`
- **線上網址**：`https://domochennew.github.io/sheet-mobile-viewer/`

## 主要功能

- **權限嚴格控管**：使用 Google Identity Services（唯讀權限 `spreadsheets.readonly`），直接以登入者的 Google 帳號向 Google Sheets API 讀取；無權限者會被 Google 拒絕存取。
- **手機優先操作**：大按鈕、深色/淺色模式自動跟隨系統、支援手機返回鍵切換回列表。
- **快速搜尋與標題切換**：即時搜尋所有欄位，並可自由切換列表卡片的主標題欄位。
- **長欄位獨立捲動閱讀**：
  - 自動偵測長文字或多行欄位，放入**獨立可捲動區塊**（支援手勢滑動且不誤觸整頁下拉重整）。
  - 提供**欄位快速跳轉列**、**展開/收合**、**全螢幕閱讀**、**字體大小（A-/A+）**、**一鍵複製**與**上一筆/下一筆**快速切換。

---

## 初次啟用：設定 Google OAuth Client ID（約 3 分鐘）

由於此試算表為「限制存取」，瀏覽器需要一個免費的 Google Cloud OAuth Client ID 才能讓有權限的使用者在手機 Chrome 登入 Google 帳號：

1. 前往 [Google Cloud Console](https://console.cloud.google.com/) 並建立（或選擇）一個專案。
2. 啟用 **Google Sheets API**：
   - 左側選單 → **API 和服務** → **程式庫** → 搜尋 `Google Sheets API` → 點選 **啟用**。
3. 設定 **OAuth 同意畫面**（Google Auth Platform → 對象 / Audience）：
   - 選擇 **外部 (External)**。
   - 填寫應用程式名稱與電子郵件即可。
   - **重要**：在「測試使用者 (Test users)」加入所有需要觀看此試算表的 Gmail 帳號（或將發布狀態切換為「正式環境」即可免逐一加入測試名單，仍受試算表本身共用權限控管）。
4. 建立 **OAuth 2.0 用戶端 ID**：
   - 左側選單 → **API 和服務** → **憑證** → **建立憑證** → **OAuth 用戶端 ID**。
   - 應用程式類型選擇：**網頁應用程式 (Web application)**。
   - 在 **已授權的 JavaScript 來源 (Authorized JavaScript origins)** 新增：
     ```
     https://domochennew.github.io
     ```
   - 點選 **建立**，複製產生的 **用戶端 ID**（結尾為 `.apps.googleusercontent.com`）。
5. 填入 Client ID（二選一）：
   - **推薦（永久生效，所有人開啟即用）**：直接在此 GitHub 專案編輯 `config.js`，將用戶端 ID 貼到 `GOOGLE_CLIENT_ID: '你的ID'` 並 Commit，等待約 30 秒 GitHub Pages 即會自動更新。
   - **本機測試**：直接開啟網頁 → 點「設定 Client ID」貼上儲存即可立即測試。

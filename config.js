/**
 * 設定檔：Google 試算表與 OAuth 登入設定
 *
 * 請將您在 Google Cloud Console 建立的「OAuth 2.0 用戶端 ID」貼到下方的 GOOGLE_CLIENT_ID。
 * 範例：'123456789012-abcdefghijklmnopqrstuvwxyz123456.apps.googleusercontent.com'
 */
window.APP_CONFIG = {
  // 目標 Google 試算表 ID（已依您的連結預先填好）
  SPREADSHEET_ID: '1cADT3YKhyb2y1Kk86zolOvCevWzlXLTtOHDDZTWAfLI',

  // 目標工作表 GID（已依您的連結預先填好）
  TARGET_GID: 2110360699,

  // 請填入您的 Google Cloud OAuth 2.0 Web Client ID
  // （若留空，網頁仍可開啟設定畫面手動輸入，或使用範例模式預覽介面）
  GOOGLE_CLIENT_ID: '',

  // 頁面標題
  APP_TITLE: '試算表行動檢視器',

  // 判定為「長文字（可捲動區塊）」的字數門檻
  LONG_TEXT_THRESHOLD: 70,
};

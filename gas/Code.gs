/**
 * 試算表行動檢視器 — Google Apps Script 後端 (Code.gs)
 *
 * 部署設定建議：
 * 1. 執行身分：存取網頁應用程式的使用者 (User accessing the web app)
 * 2. 誰可以存取：所有使用者（或「任何登入 Google 帳號的使用者」）
 *    ※ 實際資料權限由下方 SpreadsheetApp.openById() 嚴格驗證，
 *       僅原試算表共用名單內的帳號能成功讀取資料。
 */

const SPREADSHEET_ID = '1cADT3YKhyb2y1Kk86zolOvCevWzlXLTtOHDDZTWAfLI';
const TARGET_GID = 2110360699;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('試算表行動檢視器')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * 讀取試算表內容（會自動以「目前存取網頁的 Google 帳號」驗證權限）
 * @param {number=} requestedGid 指定要讀取的工作表 GID，預設為 TARGET_GID
 */
function getSheetData(requestedGid) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const allSheets = ss.getSheets();

    if (!allSheets || allSheets.length === 0) {
      return {
        ok: false,
        code: 'EMPTY',
        message: '此試算表內沒有任何工作表。',
      };
    }

    const gidToFind =
      requestedGid !== undefined && requestedGid !== null
        ? Number(requestedGid)
        : TARGET_GID;

    const sheetsMeta = allSheets.map((s) => ({
      sheetId: s.getSheetId(),
      title: s.getName(),
    }));

    const targetSheet =
      allSheets.find((s) => s.getSheetId() === gidToFind) || allSheets[0];

    const lastRow = targetSheet.getLastRow();
    const lastCol = targetSheet.getLastColumn();

    const values =
      lastRow > 0 && lastCol > 0
        ? targetSheet.getRange(1, 1, lastRow, lastCol).getDisplayValues()
        : [];

    let userEmail = '';
    try {
      userEmail = Session.getActiveUser().getEmail() || '';
    } catch (e) {
      userEmail = '';
    }

    return {
      ok: true,
      spreadsheetTitle: ss.getName(),
      sheets: sheetsMeta,
      activeSheet: {
        sheetId: targetSheet.getSheetId(),
        title: targetSheet.getName(),
      },
      values: values,
      userEmail: userEmail,
    };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    const isPerm =
      msg.indexOf('permission') !== -1 ||
      msg.indexOf('存取') !== -1 ||
      msg.indexOf('權限') !== -1 ||
      msg.indexOf('Access denied') !== -1;

    return {
      ok: false,
      code: isPerm ? 'FORBIDDEN' : 'ERROR',
      message: isPerm
        ? '您目前登入的 Google 帳號沒有此試算表的檢視權限。請確認手機 Chrome 預設登入的帳號是否在試算表共用名單內。'
        : '讀取試算表失敗：' + msg,
    };
  }
}

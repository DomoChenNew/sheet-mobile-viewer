(() => {
  'use strict';

  const STORAGE_KEYS = {
    CLIENT_ID: 'smv_google_client_id',
    LONG_THRESHOLD: 'smv_long_threshold',
    FONT_SIZE: 'smv_font_size',
    SORT_ORDER: 'smv_sort_order',
  };

  const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';

  const state = {
    spreadsheetId: window.APP_CONFIG?.SPREADSHEET_ID || '',
    targetGid: Number(window.APP_CONFIG?.TARGET_GID ?? 0),
    clientId: '',
    longThreshold: Number(window.APP_CONFIG?.LONG_TEXT_THRESHOLD ?? 70),
    fontSize: 15,
    sortOrder: 'desc', // 'desc' = 新→舊, 'asc' = 舊→新
    sortColIndex: -1,  // -1 = 自動偵測, -2 = 試算表列順序, >=0 = 指定欄位
    detectedTimeColIndex: -1,
    accessToken: null,
    tokenClient: null,
    isDemo: false,
    sheetTitle: '',
    sheets: [],
    activeSheet: null,
    headers: [],
    rows: [], // { rowIndex, values: string[] }
    filteredRows: [],
    titleColIndex: 0,
    searchQuery: '',
    selectedFilteredIdx: -1,
    readerText: '',
  };

  // ==================== DOM Elements ====================
  const el = {
    viewAuth: document.getElementById('view-auth'),
    viewList: document.getElementById('view-list'),
    viewDetail: document.getElementById('view-detail'),

    authTitle: document.getElementById('auth-title'),
    authSetupNotice: document.getElementById('auth-setup-notice'),
    authErrorBox: document.getElementById('auth-error-box'),
    metaSheetId: document.getElementById('meta-sheet-id'),
    metaGid: document.getElementById('meta-gid'),
    btnGoogleLogin: document.getElementById('btn-google-login'),
    btnSwitchAccount: document.getElementById('btn-switch-account'),
    btnOpenSettingsAuth: document.getElementById('btn-open-settings-auth'),
    btnDemoMode: document.getElementById('btn-demo-mode'),

    listSheetTitle: document.getElementById('list-sheet-title'),
    listTabName: document.getElementById('list-tab-name'),
    listCountBadge: document.getElementById('list-count-badge'),
    demoBadge: document.getElementById('demo-badge'),
    btnRefresh: document.getElementById('btn-refresh'),
    btnListSettings: document.getElementById('btn-list-settings'),
    searchInput: document.getElementById('search-input'),
    btnClearSearch: document.getElementById('btn-clear-search'),
    titleColSelect: document.getElementById('title-col-select'),
    btnSortOrder: document.getElementById('btn-sort-order'),
    listContainer: document.getElementById('list-container'),

    btnBackList: document.getElementById('btn-back-list'),
    detailRowBadge: document.getElementById('detail-row-badge'),
    detailHeaderTitle: document.getElementById('detail-header-title'),
    btnFontDec: document.getElementById('btn-font-dec'),
    btnFontInc: document.getElementById('btn-font-inc'),
    fieldJumpBar: document.getElementById('field-jump-bar'),
    detailContainer: document.getElementById('detail-container'),
    btnPrevRow: document.getElementById('btn-prev-row'),
    btnNextRow: document.getElementById('btn-next-row'),
    detailNavPos: document.getElementById('detail-nav-pos'),

    readerOverlay: document.getElementById('reader-overlay'),
    readerTitle: document.getElementById('reader-title'),
    readerCharCount: document.getElementById('reader-char-count'),
    readerBody: document.getElementById('reader-body'),
    btnReaderCopy: document.getElementById('btn-reader-copy'),
    btnReaderClose: document.getElementById('btn-reader-close'),

    settingsModal: document.getElementById('settings-modal'),
    btnSettingsClose: document.getElementById('btn-settings-close'),
    inputClientId: document.getElementById('input-client-id'),
    inputLongThreshold: document.getElementById('input-long-threshold'),
    sheetTabsGroup: document.getElementById('sheet-tabs-group'),
    selectSheetTab: document.getElementById('select-sheet-tab'),
    selectSortCol: document.getElementById('select-sort-col'),
    btnSaveSettings: document.getElementById('btn-save-settings'),
    btnLogout: document.getElementById('btn-logout'),

    loadingOverlay: document.getElementById('loading-overlay'),
    loadingText: document.getElementById('loading-text'),
    toast: document.getElementById('toast'),
  };

  // ==================== Init ====================
  function init() {
    loadSavedPreferences();
    applyFontSize();
    updateSortButtonUI();

    if (window.APP_CONFIG?.APP_TITLE) {
      document.title = window.APP_CONFIG.APP_TITLE;
      el.authTitle.textContent = window.APP_CONFIG.APP_TITLE;
    }

    el.metaSheetId.textContent = state.spreadsheetId;
    el.metaGid.textContent = String(state.targetGid);

    updateAuthSetupNotice();
    bindEvents();
  }

  function loadSavedPreferences() {
    // 支援 URL 參數 ?clientId=... 快速帶入
    const params = new URLSearchParams(window.location.search);
    const urlClientId = params.get('clientId')?.trim();
    if (urlClientId) {
      localStorage.setItem(STORAGE_KEYS.CLIENT_ID, urlClientId);
    }

    const configClientId = (window.APP_CONFIG?.GOOGLE_CLIENT_ID || '').trim();
    const savedClientId = (localStorage.getItem(STORAGE_KEYS.CLIENT_ID) || '').trim();
    state.clientId = configClientId || savedClientId;

    const savedThreshold = Number(localStorage.getItem(STORAGE_KEYS.LONG_THRESHOLD));
    if (savedThreshold >= 20 && savedThreshold <= 500) {
      state.longThreshold = savedThreshold;
    }

    const savedFont = Number(localStorage.getItem(STORAGE_KEYS.FONT_SIZE));
    if (savedFont >= 12 && savedFont <= 24) {
      state.fontSize = savedFont;
    }

    const savedSort = localStorage.getItem(STORAGE_KEYS.SORT_ORDER);
    if (savedSort === 'asc' || savedSort === 'desc') {
      state.sortOrder = savedSort;
    }
  }

  function updateAuthSetupNotice() {
    if (!state.clientId) {
      el.authSetupNotice.classList.remove('hidden');
    } else {
      el.authSetupNotice.classList.add('hidden');
    }
  }

  function bindEvents() {
    el.btnGoogleLogin.addEventListener('click', () => startGoogleLogin(false));
    el.btnSwitchAccount.addEventListener('click', () => startGoogleLogin(true));
    el.btnOpenSettingsAuth.addEventListener('click', openSettingsModal);
    el.btnDemoMode.addEventListener('click', loadDemoData);

    el.btnRefresh.addEventListener('click', () => {
      if (state.isDemo) {
        showToast('目前為範例模式');
        return;
      }
      if (state.activeSheet) {
        fetchSheetValues(state.activeSheet.title);
      } else {
        fetchSpreadsheetMetadata();
      }
    });

    el.btnListSettings.addEventListener('click', openSettingsModal);

    el.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value.trim();
      el.btnClearSearch.classList.toggle('hidden', !state.searchQuery);
      applyFilterAndRenderList();
    });

    el.btnClearSearch.addEventListener('click', () => {
      el.searchInput.value = '';
      state.searchQuery = '';
      el.btnClearSearch.classList.add('hidden');
      applyFilterAndRenderList();
      el.searchInput.focus();
    });

    el.titleColSelect.addEventListener('change', (e) => {
      state.titleColIndex = Number(e.target.value);
      renderList();
    });

    el.btnSortOrder.addEventListener('click', () => {
      state.sortOrder = state.sortOrder === 'desc' ? 'asc' : 'desc';
      localStorage.setItem(STORAGE_KEYS.SORT_ORDER, state.sortOrder);
      updateSortButtonUI();
      applyFilterAndRenderList();
      const colLabel = getEffectiveSortLabel();
      showToast(
        state.sortOrder === 'desc'
          ? `排序：新 → 舊（${colLabel}）`
          : `排序：舊 → 新（${colLabel}）`
      );
    });

    el.btnBackList.addEventListener('click', () => {
      if (history.state?.view === 'detail') {
        history.back();
      } else {
        showListView();
      }
    });

    el.btnFontDec.addEventListener('click', () => changeFontSize(-1));
    el.btnFontInc.addEventListener('click', () => changeFontSize(1));

    el.btnPrevRow.addEventListener('click', () => {
      if (state.selectedFilteredIdx > 0) {
        openDetailByFilteredIndex(state.selectedFilteredIdx - 1, false);
      }
    });

    el.btnNextRow.addEventListener('click', () => {
      if (state.selectedFilteredIdx < state.filteredRows.length - 1) {
        openDetailByFilteredIndex(state.selectedFilteredIdx + 1, false);
      }
    });

    // 全螢幕閱讀器
    el.btnReaderClose.addEventListener('click', closeReader);
    el.readerOverlay.addEventListener('click', (e) => {
      if (e.target === el.readerOverlay) closeReader();
    });
    el.btnReaderCopy.addEventListener('click', () => copyText(state.readerText));

    // 設定 Modal
    el.btnSettingsClose.addEventListener('click', closeSettingsModal);
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettingsModal();
    });
    el.btnSaveSettings.addEventListener('click', saveSettings);
    el.btnLogout.addEventListener('click', logoutAndReset);

    // 支援手機瀏覽器返回鍵（從詳細頁回到列表頁）
    window.addEventListener('popstate', () => {
      if (!el.readerOverlay.classList.contains('hidden')) {
        closeReader();
        return;
      }
      if (!el.viewDetail.classList.contains('hidden')) {
        showListView();
      }
    });
  }

  // ==================== Google OAuth 2.0 (GIS) ====================
  function startGoogleLogin(forceSelectAccount) {
    hideAuthError();

    if (!state.clientId) {
      showAuthError('尚未設定 Google OAuth Client ID。請先點擊「設定 Client ID」填入，或於 config.js 中設定。');
      return;
    }

    if (!window.google?.accounts?.oauth2) {
      showAuthError('Google 登入元件仍在載入中，請稍候 1 秒再點擊一次，或確認網路連線正常。');
      return;
    }

    try {
      state.tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: state.clientId,
        scope: SHEETS_SCOPE,
        callback: (tokenResponse) => {
          if (tokenResponse.error) {
            showAuthError(`Google 登入未完成：${tokenResponse.error_description || tokenResponse.error}`);
            return;
          }
          state.accessToken = tokenResponse.access_token;
          state.isDemo = false;
          fetchSpreadsheetMetadata();
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            showToast('已取消登入');
          } else if (err?.type === 'popup_failed_to_open') {
            showAuthError('瀏覽器封鎖了登入視窗，請允許此網站開啟彈出視窗後再試一次。');
          } else {
            showAuthError(`登入發生錯誤：${err?.message || err?.type || '未知錯誤'}`);
          }
        },
      });

      state.tokenClient.requestAccessToken({
        prompt: forceSelectAccount ? 'select_account' : '',
      });
    } catch (err) {
      showAuthError(`初始化 Google 登入失敗：${err.message}`);
    }
  }

  // ==================== Google Sheets API v4 ====================
  async function apiFetch(url) {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${state.accessToken}`,
      },
    });

    if (res.status === 401) {
      state.accessToken = null;
      throw new Error('AUTH_EXPIRED');
    }
    if (res.status === 403) {
      throw new Error('FORBIDDEN');
    }
    if (res.status === 404) {
      throw new Error('NOT_FOUND');
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${body.slice(0, 160)}`);
    }
    return res.json();
  }

  async function fetchSpreadsheetMetadata() {
    showLoading('正在驗證權限並讀取試算表…');
    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        state.spreadsheetId
      )}?fields=properties.title,sheets(properties(sheetId,title))`;

      const data = await apiFetch(url);
      state.sheetTitle = data.properties?.title || 'Google 試算表';
      state.sheets = (data.sheets || []).map((s) => ({
        sheetId: s.properties.sheetId,
        title: s.properties.title,
      }));

      if (state.sheets.length === 0) {
        throw new Error('此試算表內沒有任何工作表。');
      }

      const matched =
        state.sheets.find((s) => Number(s.sheetId) === Number(state.targetGid)) ||
        state.sheets[0];

      state.activeSheet = matched;
      populateSheetTabsSelect();
      await fetchSheetValues(matched.title);
    } catch (err) {
      hideLoading();
      handleApiError(err);
    }
  }

  async function fetchSheetValues(sheetName) {
    showLoading(`正在載入「${sheetName}」…`);
    try {
      const range = encodeURIComponent(`'${sheetName.replace(/'/g, "''")}'`);
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        state.spreadsheetId
      )}/values/${range}?valueRenderOption=FORMATTED_VALUE`;

      const data = await apiFetch(url);
      const rawValues = data.values || [];

      parseTableData(rawValues);
      hideLoading();
      showListView();
      showToast(`已載入 ${state.rows.length} 筆資料`);
    } catch (err) {
      hideLoading();
      handleApiError(err);
    }
  }

  function handleApiError(err) {
    if (err.message === 'FORBIDDEN') {
      showAuthView();
      el.btnSwitchAccount.classList.remove('hidden');
      showAuthError(
        '您的 Google 帳號沒有此試算表的檢視權限（403）。請確認此帳號已被加入試算表共用名單，或點擊下方「切換其他 Google 帳號」。'
      );
      return;
    }
    if (err.message === 'AUTH_EXPIRED') {
      showAuthView();
      showAuthError('登入憑證已過期，請重新點擊「使用 Google 帳號登入」。');
      return;
    }
    if (err.message === 'NOT_FOUND') {
      showAuthView();
      showAuthError('找不到指定的試算表，請確認網址或試算表 ID 是否正確。');
      return;
    }
    showAuthView();
    showAuthError(`讀取試算表失敗：${err.message}`);
  }

  // ==================== Data Parsing ====================
  function parseTableData(rawValues) {
    if (!rawValues || rawValues.length === 0) {
      state.headers = [];
      state.rows = [];
      state.filteredRows = [];
      renderListHeader();
      renderList();
      return;
    }

    const headerRow = rawValues[0];
    const maxCols = rawValues.reduce((m, r) => Math.max(m, r.length), headerRow.length);

    state.headers = Array.from({ length: maxCols }, (_, i) => {
      const name = (headerRow[i] ?? '').toString().trim();
      return name || `欄位 ${i + 1}`;
    });

    state.rows = rawValues
      .slice(1)
      .map((r, idx) => {
        const normalized = Array.from({ length: maxCols }, (_, c) =>
          (r[c] ?? '').toString()
        );
        return {
          rowIndex: idx + 2, // 對應 Google Sheet 實際列號（第 1 列為標題）
          values: normalized,
        };
      })
      .filter((row) => row.values.some((v) => v.trim() !== ''));

    // 自動挑選最適合當標題的欄位（第一個非空欄位）
    state.titleColIndex = 0;
    populateTitleColumnSelect();

    state.detectedTimeColIndex = detectTimeColumn(state.headers, state.rows);
    populateSortColSelect();

    state.searchQuery = '';
    el.searchInput.value = '';
    el.btnClearSearch.classList.add('hidden');

    renderListHeader();
    applyFilterAndRenderList();
  }

  function parseDateValue(str) {
    if (!str) return NaN;
    const s = str.trim();
    if (!s) return NaN;

    const zhMatch = s.match(
      /^(\d{4})[\/\-年](\d{1,2})[\/\-月](\d{1,2})日?(?:\s*(上午|下午|AM|PM)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?/i
    );
    if (zhMatch) {
      const y = Number(zhMatch[1]);
      const mo = Number(zhMatch[2]) - 1;
      const d = Number(zhMatch[3]);
      let hh = zhMatch[5] !== undefined ? Number(zhMatch[5]) : 0;
      const mm = zhMatch[6] !== undefined ? Number(zhMatch[6]) : 0;
      const ss = zhMatch[7] !== undefined ? Number(zhMatch[7]) : 0;
      const ampm = (zhMatch[4] || zhMatch[8] || '').toUpperCase();
      if ((ampm === '下午' || ampm === 'PM') && hh < 12) hh += 12;
      if ((ampm === '上午' || ampm === 'AM') && hh === 12) hh = 0;
      const dt = new Date(y, mo, d, hh, mm, ss);
      if (!Number.isNaN(dt.getTime())) return dt.getTime();
    }

    const usMatch = s.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i
    );
    if (usMatch) {
      const mo = Number(usMatch[1]) - 1;
      const d = Number(usMatch[2]);
      const y = Number(usMatch[3]);
      let hh = usMatch[4] !== undefined ? Number(usMatch[4]) : 0;
      const mm = usMatch[5] !== undefined ? Number(usMatch[5]) : 0;
      const ss = usMatch[6] !== undefined ? Number(usMatch[6]) : 0;
      const ampm = (usMatch[7] || '').toUpperCase();
      if (ampm === 'PM' && hh < 12) hh += 12;
      if (ampm === 'AM' && hh === 12) hh = 0;
      const dt = new Date(y, mo, d, hh, mm, ss);
      if (!Number.isNaN(dt.getTime())) return dt.getTime();
    }

    if (/[\/\-:]/.test(s)) {
      const t = Date.parse(s);
      if (!Number.isNaN(t)) return t;
    }
    return NaN;
  }

  function detectTimeColumn(headers, rows) {
    const keywordRe = /(時間戳記|時間|日期|建立|更新|timestamp|date|time|created|updated)/i;
    const sampleRows = rows.slice(0, 20);

    for (let c = 0; c < headers.length; c++) {
      if (keywordRe.test(headers[c])) {
        const validCount = sampleRows.filter((r) => !Number.isNaN(parseDateValue(r.values[c]))).length;
        if (validCount > 0) return c;
      }
    }
    for (let c = 0; c < headers.length; c++) {
      const nonEmpty = sampleRows.filter((r) => (r.values[c] || '').trim() !== '');
      if (nonEmpty.length === 0) continue;
      const validCount = nonEmpty.filter((r) => !Number.isNaN(parseDateValue(r.values[c]))).length;
      if (validCount / nonEmpty.length >= 0.6) return c;
    }
    return -1;
  }

  function populateSortColSelect() {
    el.selectSortCol.innerHTML = '';
    const autoLabel =
      state.detectedTimeColIndex >= 0
        ? `自動偵測（${state.headers[state.detectedTimeColIndex]}）`
        : '自動偵測（依試算表列順序）';

    const optAuto = document.createElement('option');
    optAuto.value = '-1';
    optAuto.textContent = autoLabel;
    el.selectSortCol.appendChild(optAuto);

    const optRow = document.createElement('option');
    optRow.value = '-2';
    optRow.textContent = '試算表列順序';
    el.selectSortCol.appendChild(optRow);

    state.headers.forEach((h, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `欄位：${h}`;
      el.selectSortCol.appendChild(opt);
    });

    el.selectSortCol.value = String(state.sortColIndex);
  }

  function getEffectiveSortColIndex() {
    if (state.sortColIndex === -2) return -2;
    if (state.sortColIndex >= 0 && state.sortColIndex < state.headers.length) {
      return state.sortColIndex;
    }
    return state.detectedTimeColIndex;
  }

  function getEffectiveSortLabel() {
    const idx = getEffectiveSortColIndex();
    return idx >= 0 ? `依 ${state.headers[idx]}` : '依試算表順序';
  }

  function updateSortButtonUI() {
    el.btnSortOrder.textContent = state.sortOrder === 'desc' ? '↓ 新→舊' : '↑ 舊→新';
  }

  function populateTitleColumnSelect() {
    el.titleColSelect.innerHTML = '';
    state.headers.forEach((h, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `標題：${h}`;
      el.titleColSelect.appendChild(opt);
    });
    el.titleColSelect.value = String(state.titleColIndex);
  }

  function populateSheetTabsSelect() {
    if (state.sheets.length <= 1) {
      el.sheetTabsGroup.classList.add('hidden');
      return;
    }
    el.sheetTabsGroup.classList.remove('hidden');
    el.selectSheetTab.innerHTML = '';
    state.sheets.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = String(s.sheetId);
      opt.textContent = s.title;
      if (state.activeSheet && s.sheetId === state.activeSheet.sheetId) {
        opt.selected = true;
      }
      el.selectSheetTab.appendChild(opt);
    });
  }

  // ==================== List View Rendering ====================
  function renderListHeader() {
    el.listSheetTitle.textContent = state.sheetTitle || '試算表資料';
    el.listTabName.textContent = state.activeSheet?.title || '';
    el.demoBadge.classList.toggle('hidden', !state.isDemo);
    el.btnLogout.classList.toggle('hidden', !state.accessToken && !state.isDemo);
  }

  function applyFilterAndRenderList() {
    const q = state.searchQuery.toLowerCase();
    const base = !q
      ? state.rows.slice()
      : state.rows.filter((row) =>
          row.values.some((val) => val.toLowerCase().includes(q))
        );

    const sortCol = getEffectiveSortColIndex();
    const dir = state.sortOrder === 'desc' ? -1 : 1;

    base.sort((a, b) => {
      if (sortCol >= 0) {
        const ta = parseDateValue(a.values[sortCol]);
        const tb = parseDateValue(b.values[sortCol]);
        const aValid = !Number.isNaN(ta);
        const bValid = !Number.isNaN(tb);
        if (aValid && bValid && ta !== tb) {
          return (ta - tb) * dir;
        }
        if (aValid !== bValid) {
          return aValid ? -1 : 1;
        }
        const sa = (a.values[sortCol] || '').trim();
        const sb = (b.values[sortCol] || '').trim();
        if (sa !== sb) {
          return sa.localeCompare(sb, 'zh-Hant') * dir;
        }
      }
      return (a.rowIndex - b.rowIndex) * dir;
    });

    state.filteredRows = base;

    el.listCountBadge.textContent = state.searchQuery
      ? `${state.filteredRows.length} / ${state.rows.length} 筆`
      : `${state.rows.length} 筆`;

    renderList();
  }

  function renderList() {
    el.listContainer.innerHTML = '';

    if (state.filteredRows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = state.searchQuery
        ? `找不到包含「${state.searchQuery}」的資料`
        : '此工作表目前沒有資料列';
      el.listContainer.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();

    state.filteredRows.forEach((row, filteredIdx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'row-card';
      card.addEventListener('click', () => openDetailByFilteredIndex(filteredIdx, true));

      const rawTitle = (row.values[state.titleColIndex] || '').trim();
      const titleText =
        rawTitle ||
        row.values.find((v) => v.trim() !== '') ||
        `第 ${row.rowIndex} 列`;

      const top = document.createElement('div');
      top.className = 'row-card-top';

      const titleEl = document.createElement('div');
      titleEl.className = 'row-card-title';
      titleEl.textContent = titleText;

      const numEl = document.createElement('span');
      numEl.className = 'row-card-num';
      numEl.textContent = `第 ${row.rowIndex} 列`;

      top.append(titleEl, numEl);
      card.appendChild(top);

      // 顯示最多 2 個非空的預覽欄位
      const meta = document.createElement('div');
      meta.className = 'row-card-meta';
      let shown = 0;
      let longCount = 0;

      row.values.forEach((val, colIdx) => {
        const trimmed = val.trim();
        if (!trimmed) return;
        if (isLongText(trimmed)) longCount += 1;
        if (colIdx === state.titleColIndex || shown >= 2) return;

        const p = document.createElement('div');
        p.className = 'row-card-preview';

        const strong = document.createElement('strong');
        strong.textContent = `${state.headers[colIdx]}：`;
        p.appendChild(strong);
        p.appendChild(document.createTextNode(trimmed.replace(/\s+/g, ' ')));
        meta.appendChild(p);
        shown += 1;
      });

      if (shown > 0) {
        card.appendChild(meta);
      }

      const footer = document.createElement('div');
      footer.className = 'row-card-footer';

      const leftHint = document.createElement('span');
      leftHint.textContent =
        longCount > 0 ? `含 ${longCount} 個長文欄位可捲動閱讀` : '點擊查看完整欄位';

      const arrow = document.createElement('span');
      arrow.textContent = '詳情 →';

      footer.append(leftHint, arrow);
      card.appendChild(footer);

      frag.appendChild(card);
    });

    el.listContainer.appendChild(frag);
  }

  // ==================== Detail View Rendering ====================
  function openDetailByFilteredIndex(filteredIdx, pushHistory) {
    if (filteredIdx < 0 || filteredIdx >= state.filteredRows.length) return;
    state.selectedFilteredIdx = filteredIdx;

    const row = state.filteredRows[filteredIdx];
    const titleText =
      (row.values[state.titleColIndex] || '').trim() || `第 ${row.rowIndex} 列`;

    el.detailRowBadge.textContent = `第 ${row.rowIndex} 列`;
    el.detailHeaderTitle.textContent = titleText;

    el.detailNavPos.textContent = `${filteredIdx + 1} / ${state.filteredRows.length}`;
    el.btnPrevRow.disabled = filteredIdx <= 0;
    el.btnNextRow.disabled = filteredIdx >= state.filteredRows.length - 1;

    renderDetailFields(row);

    if (pushHistory) {
      history.pushState({ view: 'detail', idx: filteredIdx }, '');
    }

    el.viewAuth.classList.add('hidden');
    el.viewList.classList.add('hidden');
    el.viewDetail.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderDetailFields(row) {
    el.fieldJumpBar.innerHTML = '';
    el.detailContainer.innerHTML = '';

    const jumpFrag = document.createDocumentFragment();
    const detailFrag = document.createDocumentFragment();

    state.headers.forEach((headerName, colIdx) => {
      const value = row.values[colIdx] ?? '';
      const trimmed = value.trim();
      const longField = isLongText(trimmed);
      const cardId = `field-card-${colIdx}`;

      // 快速跳轉 Pill（僅針對有內容的欄位）
      if (trimmed) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `jump-pill${longField ? ' is-long' : ''}`;
        pill.textContent = longField ? `☰ ${headerName}` : headerName;
        pill.addEventListener('click', () => {
          const target = document.getElementById(cardId);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
        jumpFrag.appendChild(pill);
      }

      // 欄位卡片
      const card = document.createElement('article');
      card.className = 'field-card';
      card.id = cardId;

      const header = document.createElement('div');
      header.className = 'field-header';

      const labelWrap = document.createElement('div');
      labelWrap.className = 'field-label-wrap';

      const label = document.createElement('span');
      label.className = 'field-label';
      label.textContent = headerName;
      labelWrap.appendChild(label);

      if (longField) {
        const countBadge = document.createElement('span');
        countBadge.className = 'field-char-badge';
        countBadge.textContent = `${trimmed.length.toLocaleString()} 字`;
        labelWrap.appendChild(countBadge);
      }

      const tools = document.createElement('div');
      tools.className = 'field-tools';

      if (trimmed) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'chip-btn';
        copyBtn.textContent = '複製';
        copyBtn.addEventListener('click', () => copyText(value));
        tools.appendChild(copyBtn);
      }

      header.append(labelWrap, tools);
      card.appendChild(header);

      if (!trimmed) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'field-empty';
        emptyEl.textContent = '（無資料）';
        card.appendChild(emptyEl);
      } else if (longField) {
        // 長欄位：可獨立捲動區塊 + 展開/收合 + 全螢幕閱讀
        const wrap = document.createElement('div');
        wrap.className = 'long-scroll-wrap';

        const scrollBox = document.createElement('div');
        scrollBox.className = 'long-scroll-box';
        appendLinkedText(scrollBox, value);

        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.className = 'chip-btn';
        expandBtn.textContent = '展開';
        expandBtn.addEventListener('click', () => {
          const isExpanded = scrollBox.classList.toggle('expanded');
          expandBtn.textContent = isExpanded ? '收合' : '展開';
        });

        const fullBtn = document.createElement('button');
        fullBtn.type = 'button';
        fullBtn.className = 'chip-btn';
        fullBtn.textContent = '全螢幕';
        fullBtn.addEventListener('click', () => openReader(headerName, value));

        tools.append(expandBtn, fullBtn);

        const hint = document.createElement('div');
        hint.className = 'scroll-hint';
        hint.innerHTML = '<span>↕ 可直接在框內上下滑動閱讀</span><span>點擊「全螢幕」放大閱讀</span>';

        wrap.append(scrollBox, hint);
        card.appendChild(wrap);
      } else {
        const valEl = document.createElement('div');
        valEl.className = 'field-short-value';
        appendLinkedText(valEl, value);
        card.appendChild(valEl);
      }

      detailFrag.appendChild(card);
    });

    el.fieldJumpBar.appendChild(jumpFrag);
    el.fieldJumpBar.classList.toggle('hidden', el.fieldJumpBar.children.length === 0);
    el.detailContainer.appendChild(detailFrag);
  }

  function isLongText(text) {
    if (!text) return false;
    const lineCount = text.split('\n').length;
    return text.length >= state.longThreshold || lineCount >= 3;
  }

  // 自動將網址轉為可點擊連結（安全使用 DOM node，無 XSS 風險）
  function appendLinkedText(container, text) {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    let lastIndex = 0;
    let match;

    while ((match = urlRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        container.appendChild(
          document.createTextNode(text.slice(lastIndex, match.index))
        );
      }
      const a = document.createElement('a');
      a.href = match[0];
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'field-link';
      a.textContent = match[0];
      container.appendChild(a);
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      container.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  // ==================== Fullscreen Reader ====================
  function openReader(title, text) {
    state.readerText = text;
    el.readerTitle.textContent = title;
    el.readerCharCount.textContent = `共 ${text.trim().length.toLocaleString()} 字`;
    el.readerBody.innerHTML = '';
    appendLinkedText(el.readerBody, text);
    el.readerOverlay.classList.remove('hidden');
    el.readerBody.scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }

  function closeReader() {
    el.readerOverlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  // ==================== Settings Modal ====================
  function openSettingsModal() {
    el.inputClientId.value = state.clientId;
    el.inputLongThreshold.value = String(state.longThreshold);
    el.selectSortCol.value = String(state.sortColIndex);
    el.btnLogout.classList.toggle('hidden', !state.accessToken && !state.isDemo);
    el.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    el.settingsModal.classList.add('hidden');
  }

  function saveSettings() {
    const newClientId = el.inputClientId.value.trim();
    const newThreshold = Math.min(500, Math.max(20, Number(el.inputLongThreshold.value) || 70));

    state.clientId = newClientId;
    state.longThreshold = newThreshold;

    const nextSortCol = Number(el.selectSortCol.value);
    if (!Number.isNaN(nextSortCol)) {
      state.sortColIndex = nextSortCol;
    }

    localStorage.setItem(STORAGE_KEYS.CLIENT_ID, newClientId);
    localStorage.setItem(STORAGE_KEYS.LONG_THRESHOLD, String(newThreshold));
    updateAuthSetupNotice();

    // 若已登入且切換了工作表分頁
    if (
      !state.isDemo &&
      state.accessToken &&
      state.sheets.length > 1 &&
      el.selectSheetTab.value
    ) {
      const targetId = Number(el.selectSheetTab.value);
      const nextSheet = state.sheets.find((s) => s.sheetId === targetId);
      if (nextSheet && nextSheet.sheetId !== state.activeSheet?.sheetId) {
        state.activeSheet = nextSheet;
        closeSettingsModal();
        fetchSheetValues(nextSheet.title);
        return;
      }
    }

    closeSettingsModal();
    if (state.rows.length > 0) {
      applyFilterAndRenderList();
    }
    if (!el.viewDetail.classList.contains('hidden') && state.selectedFilteredIdx >= 0) {
      renderDetailFields(state.filteredRows[state.selectedFilteredIdx]);
    }
    showToast('設定已儲存');
  }

  function logoutAndReset() {
    if (state.accessToken && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(state.accessToken, () => {});
    }
    state.accessToken = null;
    state.isDemo = false;
    state.rows = [];
    state.filteredRows = [];
    closeSettingsModal();
    showAuthView();
    showToast('已登出');
  }

  // ==================== View Switching & Helpers ====================
  function showAuthView() {
    el.viewAuth.classList.remove('hidden');
    el.viewList.classList.add('hidden');
    el.viewDetail.classList.add('hidden');
  }

  function showListView() {
    el.viewAuth.classList.add('hidden');
    el.viewDetail.classList.add('hidden');
    el.viewList.classList.remove('hidden');
  }

  function showAuthError(msg) {
    el.authErrorBox.textContent = msg;
    el.authErrorBox.classList.remove('hidden');
  }

  function hideAuthError() {
    el.authErrorBox.classList.add('hidden');
    el.authErrorBox.textContent = '';
  }

  function showLoading(text) {
    el.loadingText.textContent = text || '載入中…';
    el.loadingOverlay.classList.remove('hidden');
  }

  function hideLoading() {
    el.loadingOverlay.classList.add('hidden');
  }

  function changeFontSize(delta) {
    state.fontSize = Math.min(24, Math.max(12, state.fontSize + delta));
    localStorage.setItem(STORAGE_KEYS.FONT_SIZE, String(state.fontSize));
    applyFontSize();
    showToast(`字體大小：${state.fontSize}px`);
  }

  function applyFontSize() {
    document.documentElement.style.setProperty(
      '--font-size-content',
      `${state.fontSize}px`
    );
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製到剪貼簿');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('已複製到剪貼簿');
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2200);
  }

  // ==================== Demo Mode ====================
  function loadDemoData() {
    state.isDemo = true;
    state.sheetTitle = '範例試算表（預覽介面）';
    state.sheets = [{ sheetId: state.targetGid, title: '範例工作表' }];
    state.activeSheet = state.sheets[0];

    const demoRaw = [
      ['標題', '分類', '更新日期', '摘要重點', '詳細內容（長文字可捲動測試）', '參考連結'],
      [
        '專案會議紀錄 — 行動端介面優化',
        '產品設計',
        '2026-12-12',
        '針對手機 Chrome 閱讀長文字欄位的操作體驗改善方案。',
        '1. 背景說明：\n使用者常在手機上透過 Google 試算表查看長段文字或筆記，但原生試算表在手機螢幕上需要不斷左右縮放，閱讀長欄位非常吃力。\n\n2. 解決方案：\n- 透過 Google OAuth 2.0 登入驗證，僅限原試算表共用名單內的使用者可以讀取資料，無需公開試算表。\n- 列表頁支援即時關鍵字搜尋與自訂主標題欄位。\n- 點進任一筆資料後，系統會自動偵測文字較多的欄位，並將其放入獨立的可捲動閱讀框中，避免整頁過長。\n- 同時提供「展開/收合」、「一鍵複製」、「A-/A+ 調整字體大小」以及「全螢幕閱讀」模式。\n\n3. 後續追蹤事項：\n- 完成 Google Cloud Console OAuth Client ID 設定並填入 config.js。\n- 測試 Android Chrome 與 iOS Chrome 的登入流程與返回鍵切換。\n- 確認多位共用名單內的成員皆可順利登入檢視，非名單帳號會顯示無權限提示。',
        'https://docs.google.com/spreadsheets/d/1cADT3YKhyb2y1Kk86zolOvCevWzlXLTtOHDDZTWAfLI/edit?gid=2110360699',
      ],
      [
        '長篇資料閱讀測試範例',
        '測試資料',
        '2026-12-11',
        '示範當單一欄位超過數百字時，如何在手機上流暢捲動。',
        '這是一段用來示範長文字捲動效果的內容。\n\n第一段：在行動裝置上操作時，最怕捲動內部區塊卻不小心觸發整個頁面的下拉重新整理。因此我們在捲動容器加上了 overscroll-behavior: contain 與 -webkit-overflow-scrolling: touch，讓手指在文字框內滑動時更加順手。\n\n第二段：上方也提供了「欄位快速跳轉列」，當一筆資料有十幾個欄位時，只要輕點欄位名稱就能平滑捲動到該欄位。\n\n第三段：底部的「上一筆 / 下一筆」按鈕讓您可以像翻書一樣快速瀏覽多筆資料，不需要一直回到列表頁。\n\n第四段：如果這段文字還是很長，歡迎點擊右上角的「全螢幕」按鈕，享受無干擾的滿版閱讀體驗！',
        'https://github.com',
      ],
    ];

    parseTableData(demoRaw);
    showListView();
    showToast('已進入範例預覽模式');
  }

  init();
})();

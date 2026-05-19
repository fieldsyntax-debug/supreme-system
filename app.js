// CSVテーブルビューアの動作を定義します。
const csvInput = document.getElementById('csvInput');
const resetBtn = document.getElementById('resetBtn');
const noticeSection = document.getElementById('noticeSection');
const controlsSection = document.getElementById('controlsSection');
const tableSection = document.getElementById('tableSection');
const searchInput = document.getElementById('searchInput');
const searchPanelSummary = document.getElementById('searchPanelSummary');
const tablePanelSummary = document.getElementById('tablePanelSummary');
const searchColumnButton = document.getElementById('searchColumnButton');
const searchColumnDropdown = document.getElementById('searchColumnDropdown');
const stickyColumnButton = document.getElementById('stickyColumnButton');
const stickyColumnDropdown = document.getElementById('stickyColumnDropdown');
const stickyColumnChips = document.getElementById('stickyColumnChips');
const saveStickyPresetBtn = document.getElementById('saveStickyPresetBtn');
const applyStickyPresetBtn = document.getElementById('applyStickyPresetBtn');
const stickyPresetMessage = document.getElementById('stickyPresetMessage');
const clearStickyColumnsBtn = document.getElementById('clearStickyColumnsBtn');
const displayResetBtn = document.getElementById('displayResetBtn');
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const filterRow = document.getElementById('filterRow');
const resultCount = document.getElementById('resultCount');
const fileNameLabel = document.getElementById('fileNameLabel');
const operationSummary = document.getElementById('operationSummary');
const dataTable = document.getElementById('dataTable');
const dataTableHead = dataTable.querySelector('thead');
const dataTableBody = dataTable.querySelector('tbody');

let rawData = [];
let headers = [];
let activeFilters = {};
let selectedSearchCols = [];
let detectedEncoding = '';
let currentFileName = '';
const COLUMN_WIDTH_STORAGE_KEY = 'csvTableColumnWidths';
const ROW_HEIGHT_STORAGE_KEY = 'csvTableRowHeights';
const STICKY_COLUMNS_KEY = 'csvTableStickyColumns';
const STICKY_COLUMN_PRESET_KEY = 'csvTableStickyColumnPreset';
const MAX_FILTER_VALUES = 12;
let columnWidths = loadColumnWidths();
let rowHeights = loadRowHeights();
let stickyColumns = loadStickyColumns();

function loadColumnWidths() {
  try {
    const saved = localStorage.getItem(COLUMN_WIDTH_STORAGE_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
}

function saveColumnWidths() {
  try {
    localStorage.setItem(COLUMN_WIDTH_STORAGE_KEY, JSON.stringify(columnWidths));
  } catch {
    // 保存失敗時は無視します。
  }
}

function loadRowHeights() {
  try {
    const saved = localStorage.getItem(ROW_HEIGHT_STORAGE_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
}

function saveRowHeights() {
  try {
    localStorage.setItem(ROW_HEIGHT_STORAGE_KEY, JSON.stringify(rowHeights));
  } catch {
    // 保存失敗時は無視します。
  }
}

// 固定表示する列の永続化
function loadStickyColumns() {
  try {
    const saved = localStorage.getItem(STICKY_COLUMNS_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function saveStickyColumns() {
  try {
    localStorage.setItem(STICKY_COLUMNS_KEY, JSON.stringify(stickyColumns || []));
  } catch {
    // ignore
  }
}

function loadStickyColumnPreset() {
  try {
    const saved = localStorage.getItem(STICKY_COLUMN_PRESET_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function showPresetMessage(message) {
  if (!stickyPresetMessage) return;
  stickyPresetMessage.textContent = message;
  window.clearTimeout(showPresetMessage.timer);
  showPresetMessage.timer = window.setTimeout(() => {
    stickyPresetMessage.textContent = '';
  }, 1800);
}

function saveStickyColumnPreset() {
  try {
    localStorage.setItem(STICKY_COLUMN_PRESET_KEY, JSON.stringify(stickyColumns || []));
    showPresetMessage('現在の固定列を保存しました');
  } catch {
    alert('固定列の保存に失敗しました。ブラウザの設定を確認してください。');
  }
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightText(value, keyword) {
  const escaped = escapeHtml(value);
  if (!keyword) {
    return escaped;
  }
  const regex = new RegExp(escapeRegExp(keyword), 'gi');
  return escaped.replace(regex, (match) => `<span class="highlight">${match}</span>`);
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function updateClearFiltersButton() {
  const hasFilters = Object.keys(activeFilters).some((key) => activeFilters[key] && activeFilters[key].size > 0);
  if (clearFiltersBtn) {
    clearFiltersBtn.disabled = !hasFilters;
  }
}

function getActiveFilterCount() {
  return Object.values(activeFilters).reduce((total, values) => total + values.size, 0);
}

function getCurrentResultCount() {
  return rawData.length > 0 ? applySearchAndFilters().length : 0;
}

function getSearchTargetLabel() {
  if (headers.length === 0 || selectedSearchCols.length === headers.length) {
    return '全列';
  }
  return `${selectedSearchCols.length}列`;
}

function updateSearchSummary() {
  const count = getCurrentResultCount();
  const filterCount = getActiveFilterCount();
  const isSearching = searchInput.value.trim().length > 0;
  const searchState = isSearching ? '検索中' : '未検索';
  searchPanelSummary.textContent = `検索・絞り込み（${searchState} / フィルタ${filterCount}件 / ${count}件表示）`;
}

function updateOperationSummary() {
  const count = getCurrentResultCount();
  const filterCount = getActiveFilterCount();
  const encodingLabel = detectedEncoding ? ` / 文字コード: ${detectedEncoding}` : '';
  operationSummary.textContent = `表示件数: ${count}件 / 固定列: ${stickyColumns.length}列 / フィルタ: ${filterCount}件${encodingLabel}`;
  tablePanelSummary.textContent = `テーブル表示設定（固定列${stickyColumns.length}列 / 検索対象${getSearchTargetLabel()}）`;
}

function updateFileNameLabel() {
  if (!fileNameLabel) return;
  fileNameLabel.textContent = currentFileName
    ? `読み込み中のCSV: ${currentFileName}`
    : '読み込み中のCSV: -';
}

function updateSummaries() {
  updateSearchSummary();
  updateOperationSummary();
}

function clearDisplaySettings() {
  columnWidths = {};
  rowHeights = {};
  localStorage.removeItem(COLUMN_WIDTH_STORAGE_KEY);
  localStorage.removeItem(ROW_HEIGHT_STORAGE_KEY);
  localStorage.removeItem(STICKY_COLUMNS_KEY);
  localStorage.removeItem(STICKY_COLUMN_PRESET_KEY);
  stickyColumns = [];
  closeStickyDropdown();
  syncStickyCheckboxes();
  updateStickyColumnDisplay();
  showPresetMessage('保存済みの表示設定をリセットしました');
  if (rawData.length > 0) {
    renderTable();
  }
  updateStatus();
}

function clearAllFilters() {
  activeFilters = {};
  updateFilterChips();
  updateClearFiltersButton();
  renderTable();
  updateStatus();
}

function getRowKey(item) {
  if (item.id) {
    return `id:${item.id}`;
  }
  return `idx:${item._rowIndex}`;
}

function getDefaultColumnWidth(header) {
  const longColumns = /説明|内容|本文|メモ|備考|詳細|コメント|文章|観点/;
  const shortColumns = /^(id|重要度|操作)$/;
  if (shortColumns.test(header)) return 90;
  if (longColumns.test(header)) return 320;
  return 160;
}

// CSV解析を行い、配列オブジェクトとして返す
function parseCSV(text) {
  const rows = [];
  let current = '';
  let row = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1; // 連続した引用符は1つとして扱う
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(current);
      current = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        i += 1;
      }
      row.push(current);
      current = '';
      if (row.length > 1 || row[0] !== '') {
        rows.push(row);
      }
      row = [];
    } else {
      current += char;
    }
  }
  if (current !== '' || row.length > 0) {
    row.push(current);
    rows.push(row);
  }
  return rows;
}

function hasUtf8Bom(buffer) {
  const bytes = new Uint8Array(buffer);
  return bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf;
}

function decodeText(buffer, encoding) {
  try {
    return new TextDecoder(encoding, { fatal: false }).decode(buffer);
  } catch {
    return '';
  }
}

function scoreMojibake(text) {
  if (!text) return Number.POSITIVE_INFINITY;
  const replacementCount = (text.match(/\uFFFD/g) || []).length;
  const mojibakeLikeCount = (text.match(/[�縺繧譁蜿髱]/g) || []).length;
  const controlCount = (text.match(/[\x00-\x08\x0E-\x1F\x7F]/g) || []).length;
  return replacementCount * 10 + mojibakeLikeCount * 3 + controlCount * 5;
}

function decodeCSVBuffer(buffer) {
  if (hasUtf8Bom(buffer)) {
    return {
      text: decodeText(buffer, 'utf-8').replace(/^\uFEFF/, ''),
      encoding: 'UTF-8 BOM'
    };
  }

  const utf8Text = decodeText(buffer, 'utf-8');
  const sjisText = decodeText(buffer, 'shift_jis');
  const candidates = [
    {
      text: utf8Text.replace(/^\uFEFF/, ''),
      encoding: 'UTF-8',
      score: scoreMojibake(utf8Text)
    },
    {
      text: sjisText,
      encoding: 'Shift_JIS / CP932',
      score: scoreMojibake(sjisText)
    }
  ];

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0];
}

// テキストからCSVを読み込み、ヘッダーとデータに変換する
function loadDataFromText(text) {
  const rows = parseCSV(text.trim());
  if (rows.length === 0) {
    alert('CSVが空です。正しいCSVを選択してください。');
    return;
  }

  headers = rows[0].map((value) => value.trim());
  rawData = rows.slice(1).map((row, rowIndex) => {
    const item = {};
    headers.forEach((header, index) => {
      item[header] = row[index] !== undefined ? row[index].trim() : '';
    });
    item._rowIndex = rowIndex;
    return item;
  });

  activeFilters = {};
  selectedSearchCols = [...headers];
  // 初期の固定列は保存された値を優先する
  stickyColumns = loadStickyColumns().filter((header) => headers.includes(header));
  columnWidths = loadColumnWidths();
  rowHeights = loadRowHeights();

  renderControls();
  renderTable();
  updateStatus();
  noticeSection.hidden = true;
  controlsSection.removeAttribute('aria-hidden');
  tableSection.removeAttribute('aria-hidden');
}

// テーブルヘッダー、検索オプション、コピー列オプションをセットアップ
function renderControls() {
  // 検索対象列の選択肢を更新
  searchColumnDropdown.innerHTML = '';
  headers.forEach((header, index) => {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'dropdown-checklist-item';

    const checkbox = document.createElement('input');
    checkbox.id = `searchColumn-${index}`;
    checkbox.type = 'checkbox';
    checkbox.value = header;
    checkbox.checked = selectedSearchCols.includes(header);
    checkbox.addEventListener('change', handleSearchColumnChange);

    const label = document.createElement('label');
    label.htmlFor = checkbox.id;
    label.textContent = header;

    itemDiv.appendChild(checkbox);
    itemDiv.appendChild(label);
    searchColumnDropdown.appendChild(itemDiv);
  });
  updateSearchButtonLabel();

  // 固定列ドロップダウンを生成する
  stickyColumnDropdown.innerHTML = '';
  headers.forEach((header, index) => {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'dropdown-checklist-item';
    
    const checkbox = document.createElement('input');
    checkbox.id = `stickyColumn-${index}`;
    checkbox.type = 'checkbox';
    checkbox.value = header;
    checkbox.checked = stickyColumns.includes(header);
    checkbox.addEventListener('change', handleStickyColumnChange);
    
    const label = document.createElement('label');
    label.htmlFor = checkbox.id;
    label.textContent = header;
    
    itemDiv.appendChild(checkbox);
    itemDiv.appendChild(label);
    stickyColumnDropdown.appendChild(itemDiv);
  });
  
  updateStickyButtonLabel();
  updateStickyColumnDisplay();
  updateSummaries();

  // カテゴリ列フィルタを自動生成
  const filterColumns = headers.filter((header) => /大分類|小分類|カテゴリ|区分|重要度/.test(header));
  let generatedFilterCount = 0;
  filterRow.innerHTML = '';
  filterColumns.forEach((filterKey) => {
    const values = [...new Set(rawData.map((item) => item[filterKey]).filter(Boolean))].sort();
    if (values.length === 0) return;
    if (values.length > MAX_FILTER_VALUES) return;

    values.forEach((value) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'filter-chip';
      chip.dataset.key = filterKey;
      chip.dataset.value = value;
      chip.dataset.active = 'false';
      chip.innerHTML = `<span>${filterKey}: ${value}</span>`;
      chip.addEventListener('click', () => toggleFilter(filterKey, value));
      filterRow.appendChild(chip);
      generatedFilterCount += 1;
    });
  });
  if (generatedFilterCount === 0) {
    const empty = document.createElement('p');
    empty.className = 'filter-empty';
    empty.textContent = '自動生成されたフィルタはありません';
    filterRow.appendChild(empty);
  }
  updateClearFiltersButton();
}

// フィルタ選択の切り替えを行う
function toggleFilter(key, value) {
  if (!activeFilters[key]) {
    activeFilters[key] = new Set();
  }
  if (activeFilters[key].has(value)) {
    activeFilters[key].delete(value);
    if (activeFilters[key].size === 0) delete activeFilters[key];
  } else {
    activeFilters[key].add(value);
  }
  updateFilterChips();
  updateClearFiltersButton();
  renderTable();
  updateStatus();
}

// フィルタチップの表示状態を更新する
function updateFilterChips() {
  filterRow.querySelectorAll('.filter-chip').forEach((chip) => {
    const key = chip.dataset.key;
    const value = chip.dataset.value;
    chip.dataset.active = activeFilters[key] && activeFilters[key].has(value) ? 'true' : 'false';
  });
}

function handleSearchColumnChange(event) {
  const checked = Array.from(searchColumnDropdown.querySelectorAll('input[type="checkbox"]:checked')).map((cb) => cb.value);
  if (checked.length === 0) {
    event.target.checked = true;
    updateSearchButtonLabel();
    return;
  }
  selectedSearchCols = headers.filter((h) => checked.includes(h));
  updateSearchButtonLabel();
  renderTable();
  updateStatus();
}

function updateSearchButtonLabel() {
  const count = selectedSearchCols.length;
  const label = headers.length === 0 || count === headers.length ? '全列' : `${count}列`;
  searchColumnButton.textContent = `検索対象列: ${label} ▼`;
  searchColumnButton.setAttribute('aria-expanded', searchColumnDropdown.classList.contains('open') ? 'true' : 'false');
}

function openSearchDropdown() {
  searchColumnDropdown.classList.add('open');
  searchColumnButton.setAttribute('aria-expanded', 'true');
}

function closeSearchDropdown() {
  searchColumnDropdown.classList.remove('open');
  searchColumnButton.setAttribute('aria-expanded', 'false');
}

function toggleSearchDropdown() {
  if (searchColumnDropdown.classList.contains('open')) {
    closeSearchDropdown();
  } else {
    openSearchDropdown();
  }
}

// 固定列チェックボックスの変更を処理
function handleStickyColumnChange() {
  const checked = Array.from(stickyColumnDropdown.querySelectorAll('input[type="checkbox"]:checked')).map((cb) => cb.value);
  stickyColumns = headers.filter((h) => checked.includes(h));
  saveStickyColumns();
  updateStickyButtonLabel();
  updateStickyColumnDisplay();
  renderTable();
  updateStatus();
}

function syncStickyCheckboxes() {
  const stickySet = new Set(stickyColumns);
  stickyColumnDropdown.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
    checkbox.checked = stickySet.has(checkbox.value);
  });
}

function clearStickyColumns() {
  stickyColumns = [];
  saveStickyColumns();
  syncStickyCheckboxes();
  updateStickyColumnDisplay();
  renderTable();
  updateStatus();
}

function applyStickyColumnPreset() {
  const preset = loadStickyColumnPreset();
  if (!preset || preset.length === 0) {
    showPresetMessage('保存された固定列はありません');
    return;
  }

  const matchedColumns = preset.filter((header) => headers.includes(header));
  if (matchedColumns.length === 0) {
    stickyColumns = [];
    saveStickyColumns();
    syncStickyCheckboxes();
    updateStickyColumnDisplay();
    renderTable();
    updateStatus();
    showPresetMessage('現在のCSVに一致する保存列がありません');
    return;
  }

  stickyColumns = headers.filter((header) => matchedColumns.includes(header));
  saveStickyColumns();
  syncStickyCheckboxes();
  updateStickyColumnDisplay();
  renderTable();
  updateStatus();
  showPresetMessage('保存した固定列を適用しました');
}

// 固定中の列をチップで表示する
function updateStickyColumnDisplay() {
  updateStickyButtonLabel();
  stickyColumnChips.innerHTML = '';
  if (stickyColumns && stickyColumns.length > 0) {
    const label = document.createElement('span');
    label.style.marginRight = '8px';
    label.style.fontSize = '0.9rem';
    label.style.color = '#666';
    label.textContent = '固定中：';
    stickyColumnChips.appendChild(label);

    stickyColumns.forEach((col) => {
      const chip = document.createElement('span');
      chip.className = 'sticky-chip';
      chip.textContent = col;
      stickyColumnChips.appendChild(chip);
    });
  } else {
    const none = document.createElement('div');
    none.className = 'sticky-chip-none';
    none.textContent = '固定列なし';
    stickyColumnChips.appendChild(none);
  }
}

function updateStickyButtonLabel() {
  const count = stickyColumns.length;
  const countLabel = count > 0 ? `（${count}）` : '';
  stickyColumnButton.textContent = `固定列を選択${countLabel} ▼`;
  stickyColumnButton.setAttribute('aria-expanded', stickyColumnDropdown.classList.contains('open') ? 'true' : 'false');
}

function openStickyDropdown() {
  stickyColumnDropdown.classList.add('open');
  stickyColumnButton.setAttribute('aria-expanded', 'true');
}

function closeStickyDropdown() {
  stickyColumnDropdown.classList.remove('open');
  stickyColumnButton.setAttribute('aria-expanded', 'false');
}

function toggleStickyDropdown() {
  if (stickyColumnDropdown.classList.contains('open')) {
    closeStickyDropdown();
  } else {
    openStickyDropdown();
  }
}

function handleDocumentClick(event) {
  if (!stickyColumnDropdown.contains(event.target) && !stickyColumnButton.contains(event.target)) {
    closeStickyDropdown();
  }
  if (!searchColumnDropdown.contains(event.target) && !searchColumnButton.contains(event.target)) {
    closeSearchDropdown();
  }
}

function handleDocumentKeydown(event) {
  if (event.key === 'Escape') {
    closeStickyDropdown();
    closeSearchDropdown();
  }
}

// 検索・フィルタに応じてテーブルを再描画する
function renderTable() {
  const filteredData = applySearchAndFilters();

  dataTableHead.innerHTML = '';
  dataTableBody.innerHTML = '';

  // 表示順を作る: 固定列を先頭に移動してから描画する
  const stickySet = new Set(stickyColumns || []);
  const leading = headers.filter((h) => stickySet.has(h)); // CSV順で並べる
  const trailing = headers.filter((h) => !stickySet.has(h));
  const displayHeaders = [...leading, ...trailing];
  const lastSticky = leading[leading.length - 1] || null;

  // 各列の幅を決定し、固定列の left を計算する
  const widths = {};
  displayHeaders.forEach((h) => {
    widths[h] = columnWidths[h] || getDefaultColumnWidth(h);
  });
  const lefts = {};
  let accum = 0;
  leading.forEach((h) => {
    lefts[h] = accum;
    accum += widths[h];
  });

  // ヘッダー行を描画（固定列は先頭に寄せた状態で left を指定）
  const headerRow = document.createElement('tr');
  displayHeaders.forEach((header) => {
    const th = document.createElement('th');
    th.textContent = header;
    th.dataset.header = header;
    const width = widths[header];
    th.style.minWidth = '90px';
    th.style.width = `${width}px`;

    const resizer = document.createElement('div');
    resizer.className = 'col-resizer';
    resizer.addEventListener('mousedown', (event) => startColumnResize(event, th));
    th.appendChild(resizer);

    if (stickySet.has(header)) {
      th.classList.add('sticky-left');
      if (header === lastSticky) {
        th.classList.add('sticky-edge');
      }
      th.style.left = `${lefts[header]}px`;
      th.style.top = '0px';
      th.style.zIndex = 7; // ヘッダーは上に出す
    }
    headerRow.appendChild(th);
  });
  dataTableHead.appendChild(headerRow);

  // データ行を描画（displayHeaders の順序で）
  filteredData.forEach((item) => {
    const tr = document.createElement('tr');
    const rowKey = getRowKey(item);
    tr.dataset.rowKey = rowKey;
    if (rowHeights[rowKey]) {
      tr.style.height = `${rowHeights[rowKey]}px`;
    }
    const searchKeyword = searchInput.value.trim();

    displayHeaders.forEach((header) => {
      const td = document.createElement('td');
      if (stickySet.has(header)) {
        td.classList.add('sticky-left');
        if (header === lastSticky) {
          td.classList.add('sticky-edge');
        }
        td.style.left = `${lefts[header]}px`;
        td.style.zIndex = 5;
      }
      const value = item[header] || '';
      const inner = document.createElement('div');
      inner.className = 'cell-inner';

      const text = document.createElement('div');
      text.className = 'cell-text';
      text.dataset.copyHint = 'クリックでコピー';
      if (value) {
        text.innerHTML = highlightText(value, searchKeyword);
        text.addEventListener('click', () => {
          copyText(value, text, 'コピー済み');
        });
        text.setAttribute('title', 'クリックでコピー');
      } else {
        text.textContent = '';
      }

      if (value.length > 120) {
        text.classList.add('short-text');
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'collapse-toggle';
        toggle.textContent = '全文表示';
        toggle.addEventListener('click', () => {
          if (text.classList.contains('short-text')) {
            text.classList.remove('short-text');
            toggle.textContent = '省略表示';
          } else {
            text.classList.add('short-text');
            toggle.textContent = '全文表示';
          }
        });
        inner.appendChild(text);
        inner.appendChild(toggle);
      } else {
        inner.appendChild(text);
      }

      const rowResizer = document.createElement('div');
      rowResizer.className = 'row-resizer';
      rowResizer.addEventListener('mousedown', (event) => startRowResize(event, tr, rowKey));
      td.appendChild(inner);
      td.appendChild(rowResizer);
      tr.appendChild(td);
    });

    dataTableBody.appendChild(tr);
  });
}

// 検索・フィルタリングを配列データに対して行う
function applySearchAndFilters() {
  const keyword = searchInput.value.trim().toLowerCase();

  return rawData.filter((item) => {
    // フィルタ条件を確認
    const filterMatched = Object.entries(activeFilters).every(([key, values]) => {
      return values.size === 0 || values.has(item[key]);
    });
    if (!filterMatched) return false;

    // 検索キーワードがない場合は結果として残す
    if (!keyword) return true;

    // 検索対象列を絞る。万一0件になっても全列検索に戻す。
    const columns = selectedSearchCols.length > 0 ? selectedSearchCols : headers;
    return columns.some((header) => {
      const cellValue = (item[header] || '').toString().toLowerCase();
      return cellValue.includes(keyword);
    });
  });
}

// コピー処理と一時メッセージ表示
async function copyText(text, feedbackTarget, copiedLabel = 'コピー済み') {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showCopyFeedback(feedbackTarget, copiedLabel);
  } catch (error) {
    alert('コピーに失敗しました。ブラウザの許可を確認してください。');
  }
}

function showCopyFeedback(target, label) {
  if (!target) return;
  if (target.tagName === 'BUTTON') {
    const originalText = target.textContent;
    target.textContent = label;
    target.disabled = true;
    setTimeout(() => {
      target.textContent = originalText;
      target.disabled = false;
    }, 1000);
    return;
  }

  const existing = target.querySelector('.copy-feedback');
  if (existing) existing.remove();

  const badge = document.createElement('span');
  badge.className = 'copy-feedback';
  badge.textContent = label;
  target.appendChild(badge);
  setTimeout(() => {
    badge.remove();
  }, 1000);
}

// 結果件数と表示メッセージを更新する
function updateStatus() {
  const count = applySearchAndFilters().length;
  resultCount.textContent = `表示件数: ${count}件 / 固定列: ${stickyColumns.length}列 / フィルタ: ${getActiveFilterCount()}件`;
  updateSummaries();
}

// CSVファイル要素の変化を処理する
csvInput.addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  currentFileName = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    const decoded = decodeCSVBuffer(reader.result);
    detectedEncoding = decoded.encoding;
    loadDataFromText(decoded.text);
    updateFileNameLabel();
  };
  reader.onerror = () => {
    alert('CSVファイルの読み込みに失敗しました。');
  };
  reader.readAsArrayBuffer(file);
});

let currentResizer = null;
let currentResizerHeader = '';
let startPageX = 0;
let startWidth = 0;

function startColumnResize(event, th) {
  event.preventDefault();
  currentResizer = th;
  currentResizerHeader = th.dataset.header || '';
  startPageX = event.pageX;
  startWidth = th.offsetWidth;
  document.body.style.cursor = 'col-resize';
  document.addEventListener('mousemove', onColumnResize);
  document.addEventListener('mouseup', stopColumnResize);
}

function onColumnResize(event) {
  if (!currentResizer) return;
  const delta = event.pageX - startPageX;
  const newWidth = Math.max(80, startWidth + delta);
  currentResizer.style.width = `${newWidth}px`;
  if (currentResizerHeader) {
    columnWidths[currentResizerHeader] = newWidth;
  }
}

function stopColumnResize() {
  if (currentResizerHeader) {
    saveColumnWidths();
    // 列幅が変わったら固定列の left 再計算のため再描画する
    renderTable();
  }
  currentResizer = null;
  currentResizerHeader = '';
  document.body.style.cursor = '';
  document.removeEventListener('mousemove', onColumnResize);
  document.removeEventListener('mouseup', stopColumnResize);
}

let currentRow = null;
let currentRowKey = '';
let startPageY = 0;
let startRowHeight = 0;

function startRowResize(event, tr, rowKey) {
  event.preventDefault();
  currentRow = tr;
  currentRowKey = rowKey;
  startPageY = event.pageY;
  startRowHeight = tr.offsetHeight;
  document.body.style.cursor = 'row-resize';
  document.addEventListener('mousemove', onRowResize);
  document.addEventListener('mouseup', stopRowResize);
}

function onRowResize(event) {
  if (!currentRow) return;
  const delta = event.pageY - startPageY;
  const newHeight = Math.max(36, startRowHeight + delta);
  currentRow.style.height = `${newHeight}px`;
  if (currentRowKey) {
    rowHeights[currentRowKey] = newHeight;
  }
}

function stopRowResize() {
  if (currentRowKey) {
    saveRowHeights();
  }
  currentRow = null;
  currentRowKey = '';
  document.body.style.cursor = '';
  document.removeEventListener('mousemove', onRowResize);
  document.removeEventListener('mouseup', stopRowResize);
}

// 再読み込み / 初期化
resetBtn.addEventListener('click', () => {
  rawData = [];
  headers = [];
  activeFilters = {};
  selectedSearchCols = [];
  stickyColumns = [];
  detectedEncoding = '';
  currentFileName = '';
  searchInput.value = '';
  searchColumnDropdown.innerHTML = '';
  stickyColumnDropdown.innerHTML = '';
  stickyColumnChips.innerHTML = '';
  stickyPresetMessage.textContent = '';
  filterRow.innerHTML = '';
  resultCount.textContent = '読み込み待ち';
  operationSummary.textContent = '表示件数: 0件 / 固定列: 0列 / フィルタ: 0件';
  searchPanelSummary.textContent = '検索・絞り込み';
  tablePanelSummary.textContent = 'テーブル表示設定';
  searchColumnButton.textContent = '検索対象列を選択 ▼';
  stickyColumnButton.textContent = '固定列を選択 ▼';
  dataTableHead.innerHTML = '';
  dataTableBody.innerHTML = '';
  closeStickyDropdown();
  closeSearchDropdown();
  updateFileNameLabel();
  noticeSection.hidden = false;
  controlsSection.setAttribute('aria-hidden', 'true');
  tableSection.setAttribute('aria-hidden', 'true');
});

displayResetBtn.addEventListener('click', () => {
  clearDisplaySettings();
});

clearFiltersBtn.addEventListener('click', () => {
  clearAllFilters();
});

stickyColumnButton.addEventListener('click', () => {
  toggleStickyDropdown();
});

searchColumnButton.addEventListener('click', () => {
  toggleSearchDropdown();
});

clearStickyColumnsBtn.addEventListener('click', () => {
  clearStickyColumns();
});

saveStickyPresetBtn.addEventListener('click', () => {
  saveStickyColumnPreset();
});

applyStickyPresetBtn.addEventListener('click', () => {
  applyStickyColumnPreset();
});

document.addEventListener('click', handleDocumentClick);
document.addEventListener('keydown', handleDocumentKeydown);

// 検索文字の入力でテーブルを更新する
searchInput.addEventListener('input', () => {
  renderTable();
  updateStatus();
});

// ページ読み込み時に初期状態を設定
document.addEventListener('DOMContentLoaded', () => {
  updateFileNameLabel();
  controlsSection.setAttribute('aria-hidden', 'true');
  tableSection.setAttribute('aria-hidden', 'true');
});

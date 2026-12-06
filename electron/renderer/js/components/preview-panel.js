// Mirrors docai/app/ui/preview.py's PreviewPanel: given an open file, render
// its pages. Virtualization is simpler than the Qt version (no manual buffer
// window) because the browser already only decodes <img> bytes it actually
// paints; IntersectionObserver just avoids requesting a page's PNG path
// over RPC before it's near the viewport.
//
// Header actions (preview.py): "Mở thư mục" (shell.showItemInFolder),
// "Mở bằng …" (shell.openPath — os.startfile's equivalent), "Trích xuất văn
// bản" (PDF only) and "Chuyển đổi định dạng". PDFs also get a keyword search
// bar over the per-page text (rpc `pdf.pageTexts`, loaded once per file).
//
// createPreviewPanel({ onConvert, onExtractText })
function createPreviewPanel({ onConvert, onExtractText } = {}) {
  const S = window.DOCAI_STRINGS;
  const C = window.DOCAI_CONSTANTS;
  const log = window.docaiLog;
  log.debug('createPreviewPanel()');

  const el = document.createElement('div');
  el.className = 'preview-panel';

  const header = document.createElement('div');
  header.className = 'preview-header';
  const badge = document.createElement('span');
  badge.className = 'badge';
  const name = document.createElement('span');
  name.className = 'name';

  const actions = document.createElement('div');
  actions.className = 'preview-actions';
  const makeBtn = (cls, text, handler) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preview-btn ${cls}`;
    btn.textContent = text;
    btn.addEventListener('click', handler);
    return btn;
  };
  const openFolderBtn = makeBtn('preview-open-folder', S.Preview.OPEN_FOLDER, () => {
    log.debug('previewPanel: open folder clicked');
    if (currentPath) window.docai.showItemInFolder(currentPath);
  });
  const openWithBtn = makeBtn('preview-open-with', '', async () => {
    log.debug('previewPanel: open with clicked');
    if (!currentPath) return;
    const error = await window.docai.openPath(currentPath);
    if (error) log.warn('previewPanel: openPath failed', { error });
  });
  const extractBtn = makeBtn('preview-extract', S.Preview.EXTRACT_TEXT, () => {
    log.debug('previewPanel: extract text clicked');
    if (onExtractText) onExtractText();
  });
  const convertBtn = makeBtn('preview-convert', S.Preview.CONVERT, () => {
    log.debug('previewPanel: convert clicked');
    if (onConvert) onConvert();
  });
  actions.append(openFolderBtn, openWithBtn, extractBtn, convertBtn);
  header.append(badge, name, actions);

  // ── PDF keyword search (preview.py's _search_bar) ───────────────────────
  const searchBar = document.createElement('div');
  searchBar.className = 'preview-search hidden';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.placeholder = S.Preview.SEARCH_PLACEHOLDER;
  const searchCount = document.createElement('span');
  searchCount.className = 'search-count';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'search-nav';
  prevBtn.title = S.Preview.SEARCH_PREV;
  prevBtn.setAttribute('aria-label', S.Preview.SEARCH_PREV);
  prevBtn.innerHTML = window.DOCAI_ICONS.CHEVRON_UP;
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'search-nav';
  nextBtn.title = S.Preview.SEARCH_NEXT;
  nextBtn.setAttribute('aria-label', S.Preview.SEARCH_NEXT);
  nextBtn.innerHTML = window.DOCAI_ICONS.CHEVRON_DOWN;
  searchBar.append(searchInput, searchCount, prevBtn, nextBtn);

  const pages = document.createElement('div');
  pages.className = 'pages';

  const footer = document.createElement('div');
  footer.className = 'preview-footer';
  footer.textContent = S.Preview.FOOTER;

  el.append(header, searchBar, pages, footer);

  let activePreviewId = null;
  let observer = null;
  let currentPath = null;
  let generation = 0; // discards late results for a file that's since been replaced
  let pageTexts = [];
  let matches = [];
  let matchPos = -1;

  async function loadPage(container, index) {
    if (container.dataset.loaded === '1') return;
    container.dataset.loaded = '1';
    log.debug('previewPanel.loadPage()', { index });
    try {
      const { path } = await window.docaiApi.previewPagePath(activePreviewId, index);
      const img = document.createElement('img');
      img.src = window.docai.toFileUrl(path);
      container.textContent = '';
      container.appendChild(img);
    } catch (err) {
      log.error('previewPanel.loadPage: failed', { index, message: err.message });
      container.textContent = S.Preview.pageLoadFailed(index + 1, err.message);
    }
  }

  function setHeader(fileName, fileType) {
    log.debug('previewPanel.setHeader()');
    badge.textContent = (C.FILE_BADGE[fileType] || fileType || '').toUpperCase();
    badge.style.visibility = fileType ? 'visible' : 'hidden';
    name.textContent = fileName || '';
    name.title = fileName || '';
  }

  function showMessage(text) {
    log.debug('previewPanel.showMessage()');
    pages.textContent = '';
    const msg = document.createElement('div');
    msg.className = 'empty';
    msg.textContent = text;
    pages.appendChild(msg);
  }

  // Generation in progress (7.4) — no real file yet, just a status message
  // under the target file's name.
  async function showStatus(text, { fileName = null, fileType = null } = {}) {
    log.debug('previewPanel.showStatus()');
    if (fileName !== null) {
      await close();
      currentPath = null;
      setHeader(fileName, fileType);
      setFileActions(null);
    }
    showMessage(text);
  }

  function setFileActions(fileType) {
    log.debug('previewPanel.setFileActions()');
    const hasFile = Boolean(currentPath);
    openFolderBtn.hidden = !hasFile;
    openWithBtn.hidden = !hasFile;
    openWithBtn.textContent = S.Preview.openWith(fileType);
    const isPdf = hasFile && fileType === C.FILE_TYPES.PDF;
    extractBtn.hidden = !isPdf;
    convertBtn.hidden = !hasFile;
    searchBar.classList.toggle('hidden', !isPdf);
  }

  async function open(path, fileType, fileName) {
    log.debug('previewPanel.open()', { fileType });
    await close();
    const gen = ++generation;
    currentPath = path;
    setHeader(fileName, fileType);
    setFileActions(fileType);
    resetSearch();
    showMessage(S.Common.LOADING);

    if (fileType === C.FILE_TYPES.PDF) loadPdfTexts(path, gen);

    let result;
    try {
      result = await window.docaiApi.previewOpen(path, fileType);
    } catch (err) {
      log.error('previewPanel.open: preview.open failed', { message: err.message });
      if (gen === generation) showMessage(S.Preview.openFailed(err.message));
      return;
    }
    if (gen !== generation) {
      // Replaced while opening — release the session we just got.
      window.docaiApi.previewClose(result.previewId).catch(() => {});
      return;
    }
    activePreviewId = result.previewId;
    pages.textContent = '';
    if (!result.pageCount) {
      showMessage(S.Preview.NO_PAGES);
      return;
    }

    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) loadPage(entry.target, Number(entry.target.dataset.index));
      }
    }, { root: pages, rootMargin: `${C.PREVIEW_PRELOAD_MARGIN_PX}px 0px` });

    for (let i = 0; i < result.pageCount; i++) {
      const container = document.createElement('div');
      container.className = 'page';
      container.dataset.index = String(i);
      container.innerHTML = `<div class="placeholder">${S.Preview.PAGE_PLACEHOLDER}</div>`;
      pages.appendChild(container);
      observer.observe(container);
    }
  }

  async function close() {
    log.debug('previewPanel.close()', { hasActivePreview: Boolean(activePreviewId) });
    generation += 1;
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (activePreviewId) {
      const id = activePreviewId;
      activePreviewId = null;
      try {
        await window.docaiApi.previewClose(id);
      } catch (err) {
        log.error('previewPanel.close: preview.close failed', { message: err.message });
      }
    }
  }

  // ── Search ──────────────────────────────────────────────────────────────
  async function loadPdfTexts(path, gen) {
    try {
      const texts = await window.docaiApi.pdfPageTexts(path);
      if (gen !== generation) return;
      pageTexts = (texts || []).map((t) => (t || '').toLowerCase());
      if (searchInput.value.trim()) runSearch();
    } catch (err) {
      // preview.py only logs this — search just finds nothing.
      log.warn('previewPanel: pdf.pageTexts failed', { message: err.message });
    }
  }

  function resetSearch() {
    log.debug('previewPanel.resetSearch()');
    pageTexts = [];
    matches = [];
    matchPos = -1;
    searchInput.value = '';
    searchCount.textContent = '';
  }

  function gotoPage(index) {
    const target = pages.querySelector(`.page[data-index="${index}"]`);
    if (target) target.scrollIntoView({ block: 'start' });
  }

  function updateCount() {
    if (!matches.length) {
      searchCount.textContent = searchInput.value.trim() ? S.Preview.NOT_FOUND : '';
      return;
    }
    searchCount.textContent = S.Preview.searchResult(matches[matchPos] + 1, matchPos + 1, matches.length);
  }

  function runSearch() {
    const query = searchInput.value.trim().toLowerCase();
    log.debug('previewPanel.runSearch()', { queryLength: query.length });
    matches = query ? pageTexts.flatMap((text, i) => (text.includes(query) ? [i] : [])) : [];
    matchPos = matches.length ? 0 : -1;
    updateCount();
    if (matches.length) gotoPage(matches[0]);
  }

  function step(delta) {
    log.debug('previewPanel.step()');
    if (!matches.length) {
      if (delta > 0) runSearch();
      return;
    }
    matchPos = (matchPos + delta + matches.length) % matches.length;
    updateCount();
    gotoPage(matches[matchPos]);
  }

  searchInput.addEventListener('input', runSearch);
  searchInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') step(ev.shiftKey ? -1 : 1);
  });
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));

  setFileActions(null);

  return { el, open, close, showStatus, currentPath: () => currentPath };
}

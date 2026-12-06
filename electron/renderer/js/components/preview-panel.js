// Mirrors docai/app/ui/preview.py's role: given an open file, render its
// pages. Virtualization is simpler than the Qt version (no manual buffer
// window) because the browser already only decodes <img> bytes it actually
// paints; IntersectionObserver just avoids requesting a page's PNG path
// over RPC before it's near the viewport.
// createPreviewPanel({ onConvert }) — onConvert() fires from the header's
// "Chuyển đổi định dạng" button (preview.py's convert_requested signal).
function createPreviewPanel({ onConvert } = {}) {
  const S = window.DOCAI_STRINGS;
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
  const convertBtn = document.createElement('button');
  convertBtn.type = 'button';
  convertBtn.className = 'preview-convert';
  convertBtn.textContent = S.Preview.CONVERT;
  convertBtn.addEventListener('click', () => {
    log.debug('previewPanel: convert clicked');
    if (onConvert) onConvert();
  });
  header.append(badge, name, convertBtn);

  const pages = document.createElement('div');
  pages.className = 'pages';

  el.append(header, pages);

  let activePreviewId = null;
  let observer = null;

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

  async function open(path, fileType, fileName) {
    log.debug('previewPanel.open()', { fileType });
    await close();
    badge.textContent = (window.DOCAI_CONSTANTS.FILE_BADGE[fileType] || fileType || '').toUpperCase();
    badge.style.visibility = fileType ? 'visible' : 'hidden';
    name.textContent = fileName;
    pages.textContent = '';
    pages.innerHTML = `<div class="empty">${S.Common.LOADING}</div>`;

    let result;
    try {
      result = await window.docaiApi.previewOpen(path, fileType);
    } catch (err) {
      log.error('previewPanel.open: preview.open failed', { message: err.message });
      pages.innerHTML = `<div class="empty">${S.Preview.openFailed(err.message)}</div>`;
      return;
    }
    activePreviewId = result.previewId;
    pages.textContent = '';

    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) loadPage(entry.target, Number(entry.target.dataset.index));
      }
    }, { root: pages, rootMargin: `${window.DOCAI_CONSTANTS.PREVIEW_PRELOAD_MARGIN_PX}px 0px` });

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

  return { el, open, close };
}

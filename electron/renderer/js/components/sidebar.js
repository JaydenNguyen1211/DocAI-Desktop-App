// Sidebar — mirrors docai/app/ui/sidebar.py's "File" body (segmented
// File/Folder control, "New chat", recent history list, plan/usage card)
// plus Folder mode's 3 sub-states (empty → scanning → ready), ported from
// docai/app/ui/folder_tree.py (the file list itself: filter chips, grouped
// by top-level subfolder, remove-from-list) and folder_scan.py (the scan,
// now a single `folder.scan` rpc call instead of a QThread with a live
// per-file progress signal — see docai/rpc_server.py's `_h_folder_scan`).
//
// Folder mode here is only a REFERENCE LIST for the Chat Panel, same as the
// Python version: no checkbox-selection concept, which file is the input is
// decided by what the user says in chat.
// Colors keyed off css/tokens.css — no bare hex here so a token rename
// can't silently desync this map from the stylesheet. Two different
// "unknown file type" fallbacks are kept distinct on purpose (folder-tree
// badges vs. recent-list badges used slightly different shades already):
// FILE_ACCENT_FALLBACK for the former, RECENT_ACCENT_FALLBACK for the latter.
const FILE_ACCENT = {
  word: 'var(--accent-word)',
  excel: 'var(--accent-excel)',
  ppt: 'var(--accent-ppt)',
  pdf: 'var(--accent-pdf)',
  image: 'var(--text-500)',
  xml: 'var(--text-500)',
};
const FILE_ACCENT_FALLBACK = 'var(--text-500)';
const RECENT_ACCENT_FALLBACK = 'var(--text-400)';

function createSidebar({ onNewChat, onFileSelected, onRecentDeleted, onOpenFolder, onChangeFolder, onFolderFileRemoved }) {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;
  log.debug('createSidebar()');

  const el = document.createElement('div');
  el.className = 'sidebar';

  // ── Segmented control: File / Folder ──────────────────────────────────
  const seg = document.createElement('div');
  seg.className = 'seg';
  const fileTab = document.createElement('button');
  fileTab.type = 'button';
  fileTab.className = 'seg-btn on';
  fileTab.textContent = S.Sidebar.TAB_FILE;
  const folderTab = document.createElement('button');
  folderTab.type = 'button';
  folderTab.className = 'seg-btn';
  folderTab.textContent = S.Sidebar.TAB_FOLDER;
  seg.append(fileTab, folderTab);

  // ── New chat ────────────────────────────────────────────────────────────
  const newBtn = document.createElement('button');
  newBtn.type = 'button';
  newBtn.className = 'btn-new';
  newBtn.innerHTML = `<span class="plus">+</span><span>${S.Sidebar.NEW_CHAT}</span>`;
  newBtn.addEventListener('click', () => {
    log.debug('sidebar: new chat clicked');
    onNewChat();
  });

  // ── "File" body: recent history ──────────────────────────────────────
  const fileBody = document.createElement('div');
  fileBody.className = 'sidebar-body';
  const recentLabel = document.createElement('div');
  recentLabel.className = 'recent-label';
  recentLabel.textContent = S.Sidebar.RECENT_LABEL;
  const recentList = document.createElement('div');
  recentList.className = 'recent-list';
  fileBody.append(recentLabel, recentList);

  // ── "Folder" body: empty → scanning → ready, content rebuilt per state
  // (same pattern as preview-panel.js's `pages.innerHTML` rebuild) ────────
  const folderBody = document.createElement('div');
  folderBody.className = 'sidebar-body folder-body';
  folderBody.hidden = true;

  let folderActiveFilter = null; // null = "All"

  function renderFolderEmpty() {
    folderActiveFilter = null;
    folderBody.textContent = '';
    folderBody.className = 'sidebar-body folder-body folder-empty';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'folder-open-btn';
    btn.innerHTML = `${ICON_FOLDER_OUTLINE}<span>${S.Sidebar.OPEN_FOLDER_BTN}</span>`;
    btn.addEventListener('click', () => {
      log.debug('sidebar: open folder clicked');
      onOpenFolder();
    });

    const icon = document.createElement('div');
    icon.className = 'folder-empty-icon';
    icon.innerHTML = ICON_FOLDER_OUTLINE;

    const hint = document.createElement('div');
    hint.className = 'folder-empty-hint';
    hint.textContent = S.Sidebar.FOLDER_EMPTY_HINT;

    folderBody.append(btn, icon, hint);
  }

  function renderFolderScanning(folderPath) {
    log.debug('sidebar.renderFolderScanning()');
    folderBody.textContent = '';
    folderBody.className = 'sidebar-body folder-body folder-scanning';

    folderBody.appendChild(makePathBadge(folderPath, null));

    const spinner = document.createElement('div');
    spinner.className = 'folder-spinner';
    const status = document.createElement('div');
    status.className = 'folder-scan-status';
    status.textContent = S.Sidebar.SCANNING;

    folderBody.append(spinner, status);
  }

  function renderFolderReady(folderName, files, counts) {
    folderActiveFilter = null;
    folderBody.textContent = '';
    folderBody.className = 'sidebar-body folder-body folder-ready';

    folderBody.appendChild(makePathBadge(folderName, () => {
      log.debug('sidebar: change folder clicked');
      onChangeFolder();
    }));

    const chips = document.createElement('div');
    chips.className = 'folder-chips';
    folderBody.appendChild(chips);

    const scroll = document.createElement('div');
    scroll.className = 'folder-tree-scroll';
    const listHost = document.createElement('div');
    listHost.className = 'folder-tree-list';
    scroll.appendChild(listHost);
    folderBody.appendChild(scroll);

    const footer = document.createElement('div');
    footer.className = 'folder-footer';
    footer.textContent = S.Sidebar.folderFileCount(files.length);
    folderBody.appendChild(footer);

    // Group by top-level subfolder, preserving first-seen order — mirrors
    // folder_tree.py's FolderTree.set_files.
    const order = [];
    const byGroup = new Map();
    for (const f of files) {
      if (!byGroup.has(f.group)) {
        byGroup.set(f.group, []);
        order.push(f.group);
      }
      byGroup.get(f.group).push(f);
    }

    function applyFilter() {
      // Root-level rows (group === "") sit directly under listHost; grouped
      // ones sit inside a sibling `.folder-group-rows` wrap — walked
      // straight off the DOM (not the original `files` list) so a row
      // removed via the ✕ button is never counted again.
      for (const row of listHost.querySelectorAll(':scope > .folder-file-row')) {
        row.hidden = folderActiveFilter !== null && row.dataset.extType !== folderActiveFilter;
      }
      for (const header of listHost.querySelectorAll('.folder-group')) {
        const wrap = header.nextElementSibling;
        const collapsed = wrap && wrap.dataset.collapsed === '1';
        const rows = wrap ? Array.from(wrap.children) : [];
        let anyMatch = false;
        for (const row of rows) {
          const matches = folderActiveFilter === null || row.dataset.extType === folderActiveFilter;
          if (matches) anyMatch = true;
          row.hidden = !matches || collapsed;
        }
        header.hidden = !anyMatch;
      }
    }

    function makeChip(label, extType) {
      log.debug('sidebar.makeChip()', { extType });
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'folder-chip' + (extType === folderActiveFilter ? ' on' : '');
      chip.textContent = label;
      chip.addEventListener('click', () => {
        folderActiveFilter = extType;
        for (const c of chips.children) c.classList.toggle('on', c === chip);
        applyFilter();
      });
      return chip;
    }

    const allChip = makeChip(S.Sidebar.FILTER_ALL, null);
    allChip.classList.add('on');
    chips.appendChild(allChip);
    for (const extType of Object.keys(counts).sort()) {
      chips.appendChild(makeChip(window.DOCAI_CONSTANTS.FOLDER_BADGE[extType] || extType.toUpperCase(), extType));
    }

    for (const group of order) {
      const rows = byGroup.get(group);
      let rowsWrap = listHost;
      if (group) {
        const header = document.createElement('div');
        header.className = 'folder-group';
        header.dataset.group = group;
        const wrap = document.createElement('div');
        wrap.className = 'folder-group-rows';
        header.addEventListener('click', () => {
          const collapsed = wrap.dataset.collapsed === '1';
          wrap.dataset.collapsed = collapsed ? '0' : '1';
          chevron.innerHTML = collapsed ? ICON_CHEVRON_DOWN : ICON_CHEVRON_RIGHT;
          applyFilter();
        });
        const chevron = document.createElement('span');
        chevron.className = 'folder-group-chevron';
        chevron.innerHTML = ICON_CHEVRON_DOWN;
        const folderIcon = document.createElement('span');
        folderIcon.className = 'folder-group-icon';
        folderIcon.innerHTML = ICON_FOLDER_FILLED;
        const name = document.createElement('span');
        name.className = 'folder-group-name';
        name.textContent = group;
        const count = document.createElement('span');
        count.className = 'folder-group-count';
        count.textContent = `(${rows.length})`;
        header.append(chevron, folderIcon, name, count);
        listHost.append(header, wrap);
        rowsWrap = wrap;
      }
      for (const f of rows) {
        rowsWrap.appendChild(makeFileRow(f));
      }
    }

    function makeFileRow(f) {
      const row = document.createElement('div');
      row.className = 'folder-file-row';
      row.dataset.extType = f.extType;
      row.title = f.path;

      const badge = document.createElement('span');
      badge.className = 'folder-file-badge';
      badge.style.color = FILE_ACCENT[f.extType] || FILE_ACCENT_FALLBACK;
      badge.textContent = window.DOCAI_CONSTANTS.FOLDER_BADGE[f.extType] || f.extType.toUpperCase();

      const name = document.createElement('span');
      name.className = 'folder-file-name';
      name.textContent = f.name;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'folder-file-remove';
      removeBtn.textContent = '✕';
      removeBtn.title = S.Common.REMOVE_FROM_LIST;
      removeBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        log.debug('sidebar: folder file removed', { path: f.path });
        // Mirrors folder_tree.py's _remove_row: drop the row, then either
        // shrink its group's count or — if that was the group's last file —
        // remove the (now-empty) group header entirely.
        const wrap = row.parentElement;
        row.remove();
        onFolderFileRemoved(f.path);
        if (wrap && wrap.classList.contains('folder-group-rows')) {
          const header = wrap.previousElementSibling;
          const remaining = wrap.children.length;
          if (remaining === 0) {
            if (header) header.remove();
            wrap.remove();
          } else if (header) {
            const countEl = header.querySelector('.folder-group-count');
            if (countEl) countEl.textContent = `(${remaining})`;
          }
        }
      });

      row.append(badge, name, removeBtn);
      return row;
    }
  }

  function makePathBadge(pathText, onChange) {
    log.debug('sidebar.makePathBadge()');
    const badge = document.createElement('div');
    badge.className = 'folder-path-badge';
    const icon = document.createElement('span');
    icon.className = 'folder-path-icon';
    icon.innerHTML = ICON_FOLDER_OUTLINE;
    const text = document.createElement('span');
    text.className = 'folder-path-text';
    text.textContent = pathText;
    text.title = pathText;
    badge.append(icon, text);
    if (onChange) {
      const change = document.createElement('button');
      change.type = 'button';
      change.className = 'folder-change-btn';
      change.textContent = S.Sidebar.CHANGE;
      change.addEventListener('click', onChange);
      badge.appendChild(change);
    }
    return badge;
  }

  renderFolderEmpty();

  // ── Plan / usage card ────────────────────────────────────────────────────
  const usage = document.createElement('div');
  usage.className = 'usage';
  const usageTop = document.createElement('div');
  usageTop.className = 'usage-top';
  const planName = document.createElement('span');
  const planCount = document.createElement('span');
  planCount.className = 'plan-count';
  usageTop.append(planName, planCount);
  const bar = document.createElement('div');
  bar.className = 'usage-bar';
  const barFill = document.createElement('i');
  bar.appendChild(barFill);
  const usageSub = document.createElement('div');
  usageSub.className = 'usage-sub';
  usageSub.textContent = S.Sidebar.PLAN_HINT;
  usage.append(usageTop, bar, usageSub);

  el.append(seg, newBtn, fileBody, folderBody, usage);

  function setMode(mode) {
    log.debug('sidebar.setMode()', { mode });
    const isFolder = mode === 'folder';
    fileTab.classList.toggle('on', !isFolder);
    folderTab.classList.toggle('on', isFolder);
    fileBody.hidden = isFolder;
    folderBody.hidden = !isFolder;
  }
  fileTab.addEventListener('click', () => setMode('file'));
  folderTab.addEventListener('click', () => setMode('folder'));

  function refresh(recentPaths, activePath) {
    log.debug('sidebar.refresh()', { count: (recentPaths || []).length });
    recentList.textContent = '';
    if (!recentPaths || recentPaths.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'recent-empty';
      empty.textContent = S.Sidebar.RECENT_EMPTY;
      recentList.appendChild(empty);
      return;
    }
    for (const path of recentPaths) {
      const fileName = window.DOCAI_CONSTANTS.baseName(path);
      const dotIdx = fileName.lastIndexOf('.');
      const stem = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
      const fileType = window.DOCAI_CONSTANTS.fileTypeFor(path);

      const item = document.createElement('div');
      item.className = 'recent-item' + (path === activePath ? ' active' : '');
      item.title = path;

      const badge = document.createElement('span');
      badge.className = 'ft';
      badge.style.background = FILE_ACCENT[fileType] || RECENT_ACCENT_FALLBACK;
      badge.textContent = window.DOCAI_CONSTANTS.FILE_BADGE[fileType] || 'FILE';

      const text = document.createElement('div');
      text.className = 'tx';
      const title = document.createElement('div');
      title.className = 'tt';
      title.textContent = stem;
      const sub = document.createElement('div');
      sub.className = 'ss';
      sub.textContent = fileName;
      text.append(title, sub);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = '✕';
      removeBtn.title = S.Common.REMOVE_FROM_LIST;
      removeBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        log.debug('sidebar: recent item removed', { path });
        onRecentDeleted(path);
      });

      item.append(badge, text, removeBtn);
      item.addEventListener('click', () => {
        log.debug('sidebar: recent item selected', { path });
        onFileSelected(path);
      });
      recentList.appendChild(item);
    }
  }

  function setPlan(planLabel, remaining, limit) {
    log.debug('sidebar.setPlan()', { planLabel, remaining, limit });
    planName.textContent = S.Sidebar.planLabel(planLabel);
    if (remaining == null || limit == null) {
      planCount.textContent = '';
      barFill.style.width = '0%';
    } else {
      planCount.textContent = `${remaining}/${limit}`;
      const pct = limit > 0 ? Math.max(0, Math.min(100, (remaining / limit) * 100)) : 0;
      barFill.style.width = `${pct}%`;
    }
  }

  refresh([], null);
  setPlan('Free', null, null);

  return {
    el, refresh, setPlan, setMode,
    showFolderEmpty: renderFolderEmpty,
    showFolderScanning: renderFolderScanning,
    showFolderReady: renderFolderReady,
  };
}

// Inline SVGs — ports of docai/app/ui/icons.py's folder_icon/folder_icon_filled/
// chevron_icon (same paths, currentColor instead of a baked-in fill so CSS
// controls color per use site).
const ICON_FOLDER_OUTLINE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
const ICON_FOLDER_FILLED = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H2v16h20V6H12z"/></svg>';
const ICON_CHEVRON_DOWN = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
const ICON_CHEVRON_RIGHT = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>';

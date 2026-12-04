// Sidebar — mirrors docai/app/ui/sidebar.py's "File" body: segmented
// File/Folder control, "New chat", recent history list, plan/usage card.
//
// Folder mode (folder_tree.py + folder_scan.py's scan worker) is not
// migrated yet, so the Folder tab here is a placeholder — switching to it
// does not attempt any backend folder-scan call.
const FILE_ACCENT = {
  word: 'var(--accent-word)',
  excel: 'var(--accent-excel)',
  ppt: 'var(--accent-ppt)',
  pdf: 'var(--accent-pdf)',
  image: '#64748B',
};

function createSidebar({ onNewChat, onFileSelected, onRecentDeleted }) {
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

  // ── "Folder" body: placeholder until folder_tree.py/folder_scan.py are
  // migrated ───────────────────────────────────────────────────────────
  const folderBody = document.createElement('div');
  folderBody.className = 'sidebar-body folder-placeholder';
  folderBody.hidden = true;
  folderBody.innerHTML = `<div class="folder-hint">${S.Sidebar.FOLDER_PLACEHOLDER_HINT}</div>`;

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
      badge.style.background = FILE_ACCENT[fileType] || '#94A3B8';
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

  return { el, refresh, setPlan, setMode };
}

(function () {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;

  const root = document.getElementById('root');

  const topbar = document.createElement('div');
  topbar.className = 'topbar';
  topbar.innerHTML = `<div class="logo"></div><div class="title">${S.App.APP_NAME}</div>`;

  // Right-hand cluster: settings gear (main_window.py's _build_topbar
  // gearBtn; design's `.tb-r .capb` "Cài đặt" button).
  const topbarRight = document.createElement('div');
  topbarRight.className = 'tb-r';
  const gearBtn = document.createElement('button');
  gearBtn.type = 'button';
  gearBtn.className = 'capb';
  gearBtn.title = S.Topbar.SETTINGS_TOOLTIP;
  gearBtn.setAttribute('aria-label', S.Topbar.SETTINGS_TOOLTIP);
  gearBtn.innerHTML = window.DOCAI_ICONS.GEAR;
  gearBtn.addEventListener('click', openSettings);
  topbarRight.appendChild(gearBtn);
  topbar.appendChild(topbarRight);

  const layout = document.createElement('div');
  layout.className = 'layout';

  const workspace = document.createElement('div');
  workspace.className = 'workspace';

  const sidebar = createSidebar({
    onNewChat: resetToEmptyState,
    onFileSelected: (path) => openFile(path, window.DOCAI_CONSTANTS.fileTypeFor(path)),
    onRecentDeleted: removeRecent,
    onOpenFolder: openFolder,
    onChangeFolder: openFolder,
    onFolderFileRemoved: (path) => {
      // Mirrors main_window.py's _on_folder_file_removed: only drops it from
      // the in-memory reference list, the file on disk is untouched.
      log.debug('onFolderFileRemoved()', { path });
      window.docaiState.folderFiles = window.docaiState.folderFiles.filter((f) => f.path !== path);
    },
  });
  const emptyState = createEmptyState({ onSend: sendFromEmptyState, onAttach: attachFile });
  const cacheToast = createCacheToast();
  const settingsDialog = createSettingsDialog({
    // main_window.py's _open_settings: refresh the account display once the
    // dialog closes (plan/quota may have changed, business info saved).
    onClosed: loadSidebarData,
    // main_window.py's _handle_logout -> bootstrap.restart_to_login.
    onLoggedOut: () => {
      log.info('settings: logged out — returning to login screen');
      window.location.href = window.DOCAI_CONSTANTS.SPLASH_PAGE;
    },
  });

  const convertDialog = createConvertDialog({ onConverted });
  let chatPanel = null;
  let previewPanel = null;

  layout.append(sidebar.el, workspace);
  root.append(topbar, layout, cacheToast.el, settingsDialog.el, convertDialog.el);
  showEmptyState();
  loadSidebarData();

  // ── Sidebar data: recent files + plan/usage (docai/app/ui/main_window.py's
  // _refresh_sidebar / _update_quota_label) ─────────────────────────────────
  async function loadSidebarData() {
    log.debug('loadSidebarData()');
    try {
      const cfg = await window.docaiApi.accountLoadConfig();
      sidebar.refresh(cfg.recent_files || [], window.docaiState.currentPath);
    } catch (err) {
      log.error('loadSidebarData: failed to load recent files', { message: err.message });
    }
    try {
      const me = await window.docaiApi.accountMe();
      window.docaiState.plan = me.plan || window.DOCAI_CONSTANTS.PLAN.FREE;
      window.docaiState.quotaLimit = me.quota_limit;
      sidebar.setPlan(window.docaiState.planLabel(), me.quota_remaining, me.quota_limit);
    } catch (err) {
      // Stays silent on network/auth errors, same as the Qt app.
      log.debug('loadSidebarData: account.me unavailable', { message: err.message });
    }
  }

  async function pushRecent(path) {
    log.debug('pushRecent()', { path });
    try {
      const cfg = await window.docaiApi.accountLoadConfig();
      const limit = window.DOCAI_CONSTANTS.RECENT_FILES_LIMIT;
      const recent = [path, ...(cfg.recent_files || []).filter((p) => p !== path)].slice(0, limit);
      cfg.recent_files = recent;
      await window.docaiApi.accountSaveConfig(cfg);
      sidebar.refresh(recent, window.docaiState.currentPath);
    } catch (err) {
      log.error('pushRecent: failed to update recent files', { message: err.message });
    }
  }

  async function removeRecent(path) {
    log.debug('removeRecent()', { path });
    try {
      const cfg = await window.docaiApi.accountLoadConfig();
      const recent = (cfg.recent_files || []).filter((p) => p !== path);
      cfg.recent_files = recent;
      await window.docaiApi.accountSaveConfig(cfg);
      sidebar.refresh(recent, window.docaiState.currentPath);
    } catch (err) {
      log.error('removeRecent: failed to remove recent file', { message: err.message });
    }
  }

  function openSettings() {
    log.debug('openSettings()');
    settingsDialog.open();
  }

  // main_window.py's _open_convert / _on_converted.
  function openConvert() {
    const { currentPath, currentType } = window.docaiState;
    log.debug('openConvert()', { currentType });
    if (!currentPath) return;
    convertDialog.open(currentPath, currentType || window.DOCAI_CONSTANTS.DEFAULT_FILE_TYPE);
  }

  function onConverted(result) {
    log.debug('onConverted()', { isDir: result.isDir });
    if (!chatPanel) return;
    // TODO(chat.py migration): the Qt app also adds a clickable file card
    // here; chat-panel.js has no file cards yet, so the output name is
    // reported in the message text instead.
    chatPanel.addMessage('assistant', result.isDir
      ? S.App.exportedImages(result.imageCount, result.name)
      : S.App.convertDone(result.name));
  }

  function showEmptyState() {
    log.debug('showEmptyState()');
    workspace.className = 'workspace';
    workspace.textContent = '';
    workspace.appendChild(emptyState.el);
  }

  function ensureChatPanel() {
    if (chatPanel) return chatPanel;
    log.debug('ensureChatPanel() — creating chat panel');
    chatPanel = createChatPanel({ onSend: sendFromChatPanel });
    return chatPanel;
  }

  function showChatOnly() {
    log.debug('showChatOnly()');
    ensureChatPanel();
    workspace.className = 'workspace';
    workspace.textContent = '';
    workspace.appendChild(chatPanel.el);
    chatPanel.focus();
  }

  function showSplit() {
    log.debug('showSplit()');
    ensureChatPanel();
    if (!previewPanel) previewPanel = createPreviewPanel({ onConvert: openConvert });
    workspace.className = 'workspace split';
    workspace.textContent = '';
    workspace.append(chatPanel.el, previewPanel.el);
    chatPanel.focus();
  }

  function resetToEmptyState() {
    log.debug('resetToEmptyState()');
    window.docaiState.setCurrentFile(null, null);
    delete document.body.dataset.doctype;
    if (previewPanel) previewPanel.close();
    showEmptyState();
    window.docaiApi.accountLoadConfig()
      .then((cfg) => sidebar.refresh(cfg.recent_files || [], null))
      .catch((err) => log.error('resetToEmptyState: failed to refresh recent files', { message: err.message }));
  }

  async function attachFile(pathArg) {
    log.debug('attachFile()', { hasPathArg: Boolean(pathArg) });
    const path = pathArg || await window.docai.openFile({ filters: window.DOCAI_CONSTANTS.OPEN_DIALOG_FILTERS });
    if (!path) return;
    const fileType = window.DOCAI_CONSTANTS.fileTypeFor(path);
    if (!fileType) {
      alert(S.App.FORMAT_UNSUPPORTED);
      return;
    }
    await openFile(path, fileType);
  }

  async function openFile(path, fileType) {
    log.debug('openFile()', { fileType });
    if (!fileType) {
      alert(S.App.FORMAT_UNSUPPORTED);
      return;
    }
    const fileName = window.DOCAI_CONSTANTS.baseName(path);
    window.docaiState.setCurrentFile(path, fileType);
    showSplit();
    document.body.dataset.doctype = fileType;
    workspace.dataset.doctype = fileType;
    chatPanel.addMessage('assistant', S.App.openedFile(fileName));
    await previewPanel.open(path, fileType, fileName);
    await pushRecent(path);
  }

  // ── Folder mode — open/re-open a working folder, scan it, then chat is
  // ready right away (docai/app/ui/main_window.py's _open_folder /
  // _on_folder_scan_done, via rpc `folder.scan` instead of folder_scan.py's
  // QThread — see docai/rpc_server.py's `_h_folder_scan` for why there's no
  // live per-file progress count here, just an indeterminate "scanning"
  // state for the one request's duration). ─────────────────────────────────
  async function openFolder() {
    log.debug('openFolder()');
    const path = await window.docai.openDirectory();
    if (!path) return;

    sidebar.showFolderScanning(path);
    let files = [];
    let counts = {};
    try {
      const result = await window.docaiApi.folderScan(path);
      files = result.files || [];
      counts = result.counts || {};
    } catch (err) {
      log.error('openFolder: folder.scan failed', { message: err.message });
      alert(S.Common.errorPrefix(err.message));
      sidebar.showFolderEmpty();
      return;
    }

    const folderName = window.DOCAI_CONSTANTS.baseName(path.replace(/[\\/]+$/, '')) || path;
    sidebar.showFolderReady(folderName, files, counts);
    window.docaiState.setFolder(path, files);

    window.docaiState.setCurrentFile(null, null);
    delete document.body.dataset.doctype;
    if (previewPanel) previewPanel.close();
    showChatOnly();
    chatPanel.addMessage('assistant', S.App.folderOpened(folderName, files.length));
  }

  async function sendFromEmptyState(text) {
    log.debug('sendFromEmptyState()');
    showChatOnly();
    await sendMessage(text);
  }

  async function sendFromChatPanel(text) {
    log.debug('sendFromChatPanel()');
    await sendMessage(text);
  }

  async function sendMessage(text) {
    log.debug('sendMessage()');
    chatPanel.addMessage('user', text);
    window.docaiState.pushHistory('user', text);
    chatPanel.setSending(true);
    const pendingMsg = chatPanel.addMessage('assistant', S.App.PENDING_REPLY, { pending: true });
    try {
      const { currentPath, currentType, history } = window.docaiState;
      const fileName = currentPath ? window.DOCAI_CONSTANTS.baseName(currentPath) : '';
      let attachment = null;
      if (currentPath && (currentType === window.DOCAI_CONSTANTS.FILE_TYPES.PDF
        || currentType === window.DOCAI_CONSTANTS.FILE_TYPES.IMAGE)) {
        attachment = await window.docaiApi.chatBuildAttachment({ path: currentPath, fileType: currentType });
      }
      log.debug('sendMessage: chat.send request', { fileName, fileType: currentType || '' });
      const result = await window.docaiApi.chatSend({
        message: text, fileName, fileType: currentType || '', history, attachment,
      });
      log.debug('sendMessage: chat.send result received');
      pendingMsg.remove();
      chatPanel.addMessage('assistant', result.text);
      window.docaiState.pushHistory('assistant', result.text);

      // Mirrors main_window.py's _on_chat_result: refresh the quota label
      // from the server's response, then flash the prompt-cache usage toast.
      if (result.quota_remaining !== undefined && result.quota_remaining !== null) {
        window.docaiState.plan = result.plan || window.docaiState.plan;
        sidebar.setPlan(window.docaiState.planLabel(), result.quota_remaining, window.docaiState.quotaLimit);
      }
      cacheToast.showUsage(result.usage);
    } catch (err) {
      log.error('sendMessage: chat.send failed', { message: err.message });
      pendingMsg.remove();
      chatPanel.addMessage('assistant', S.Common.errorPrefix(err.message), { error: true });
    } finally {
      chatPanel.setSending(false);
    }
  }
})();

// App shell + conversation routing — the Electron port of
// docai/app/ui/main_window.py's MainWindow. Layout: topbar · sidebar ·
// workspace (empty state, or chat [+ preview]). All document logic runs in
// Python behind `window.docaiApi` (see docai/rpc_server.py and
// docai/app/workflows.py); this file only decides which flow a chat message
// goes to and renders the results.
(function () {
  const S = window.DOCAI_STRINGS;
  const C = window.DOCAI_CONSTANTS;
  const api = window.docaiApi;
  const state = window.docaiState;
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
    onFileSelected: (path) => openFile(path, C.fileTypeFor(path)),
    onRecentDeleted: removeRecent,
    onOpenFolder: openFolder,
    onChangeFolder: openFolder,
    onFolderFileRemoved: (path) => {
      // Mirrors main_window.py's _on_folder_file_removed: only drops it from
      // the in-memory reference list, the file on disk is untouched.
      log.debug('onFolderFileRemoved()', { path });
      state.folderFiles = state.folderFiles.filter((f) => f.path !== path);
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
      window.location.href = C.SPLASH_PAGE;
    },
  });
  const convertDialog = createConvertDialog({ onConverted });
  const overwriteDialog = createOverwriteDialog();
  const newDocDialog = createNewDocumentDialog();

  const chatPanel = createChatPanel({
    onSend: sendMessage,
    onAttach: pickFileFromChat,
    onFileCard,
  });
  const previewPanel = createPreviewPanel({ onConvert: openConvert, onExtractText });

  layout.append(sidebar.el, workspace);
  root.append(topbar, layout, cacheToast.el, settingsDialog.el, convertDialog.el,
    overwriteDialog.el, newDocDialog.el);
  showEmptyState();
  loadSidebarData();

  // Drag a supported file anywhere onto the window -> open it
  // (main_window.py's dragEnterEvent/dropEvent). The empty state handles
  // its own drops and stops propagation.
  document.addEventListener('dragover', (ev) => ev.preventDefault());
  document.addEventListener('drop', (ev) => {
    ev.preventDefault();
    const file = ev.dataTransfer.files[0];
    const path = file ? window.docai.pathForFile(file) : null;
    log.debug('window drop', { hasPath: Boolean(path) });
    if (path && C.fileTypeFor(path)) openFile(path, C.fileTypeFor(path));
  });

  // main_window.py's closeEvent -> preview.cleanup().
  window.addEventListener('beforeunload', () => { previewPanel.close(); });

  // ── Sidebar data: recent files + plan/usage (main_window.py's
  // _refresh_sidebar / _update_quota_label) ──────────────────────────────
  async function loadSidebarData() {
    log.debug('loadSidebarData()');
    try {
      const cfg = await api.accountLoadConfig();
      sidebar.refresh(cfg.recent_files || [], state.currentPath);
    } catch (err) {
      log.error('loadSidebarData: failed to load recent files', { message: err.message });
    }
    try {
      const me = await api.accountMe();
      state.plan = me.plan || C.PLAN.FREE;
      state.quotaRemaining = me.quota_remaining;
      state.quotaLimit = me.quota_limit;
      sidebar.setPlan(state.planLabel(), me.quota_remaining, me.quota_limit);
    } catch (err) {
      // Stays silent on network/auth errors, same as the Qt app.
      log.debug('loadSidebarData: account.me unavailable', { message: err.message });
    }
  }

  // Server responses (chat/edit/docset/generation) carry the fresh quota.
  function applyQuota(data) {
    log.debug('applyQuota()', { hasQuota: Boolean(data && data.quota_remaining != null) });
    if (!data || data.quota_remaining === undefined || data.quota_remaining === null) return;
    state.quotaRemaining = data.quota_remaining;
    state.plan = data.plan || state.plan;
    sidebar.setPlan(state.planLabel(), state.quotaRemaining, state.quotaLimit);
  }

  async function pushRecent(path) {
    log.debug('pushRecent()', { path });
    try {
      const cfg = await api.accountLoadConfig();
      const recent = [path, ...(cfg.recent_files || []).filter((p) => p !== path)]
        .slice(0, C.RECENT_FILES_LIMIT);
      cfg.recent_files = recent;
      await api.accountSaveConfig(cfg);
      sidebar.refresh(recent, state.currentPath);
    } catch (err) {
      log.error('pushRecent: failed to update recent files', { message: err.message });
    }
  }

  async function removeRecent(path) {
    log.debug('removeRecent()', { path });
    try {
      const cfg = await api.accountLoadConfig();
      const recent = (cfg.recent_files || []).filter((p) => p !== path);
      cfg.recent_files = recent;
      await api.accountSaveConfig(cfg);
      sidebar.refresh(recent, state.currentPath);
    } catch (err) {
      log.error('removeRecent: failed to remove recent file', { message: err.message });
    }
  }

  function openSettings() {
    log.debug('openSettings()');
    settingsDialog.open();
  }

  // ── Workspace views ────────────────────────────────────────────────────
  function showEmptyState() {
    log.debug('showEmptyState()');
    workspace.className = 'workspace';
    workspace.textContent = '';
    workspace.appendChild(emptyState.el);
  }

  function showChatOnly() {
    log.debug('showChatOnly()');
    workspace.className = 'workspace';
    workspace.textContent = '';
    workspace.appendChild(chatPanel.el);
    chatPanel.focus();
  }

  function showSplit() {
    log.debug('showSplit()');
    workspace.className = 'workspace split';
    if (!workspace.contains(previewPanel.el)) {
      workspace.textContent = '';
      workspace.append(chatPanel.el, previewPanel.el);
    }
    chatPanel.focus();
  }

  function clearDoctype() {
    delete document.body.dataset.doctype;
    delete workspace.dataset.doctype;
  }

  // main_window.py's _new_chat.
  function resetToEmptyState() {
    log.debug('resetToEmptyState()');
    state.setCurrentFile(null, null);
    state.resetConversation();
    chatPanel.clear();
    clearDoctype();
    previewPanel.close();
    showEmptyState();
    api.accountLoadConfig()
      .then((cfg) => sidebar.refresh(cfg.recent_files || [], null))
      .catch((err) => log.error('resetToEmptyState: failed to refresh recent files', { message: err.message }));
  }

  // ── Opening files ──────────────────────────────────────────────────────
  // Empty state's paperclip / drop (CentralChat.file_chosen -> _open_file).
  async function attachFile(pathArg) {
    log.debug('attachFile()', { hasPathArg: Boolean(pathArg) });
    const path = pathArg || await window.docai.openFile({ filters: C.OPEN_DIALOG_FILTERS });
    if (!path) return;
    await openFile(path, C.fileTypeFor(path));
  }

  // Chat panel's paperclip (main_window.py's _pick_file): in a Folder-mode
  // conversation it only adds the file to the multi-file candidates;
  // otherwise it becomes the current file without clearing the chat.
  async function pickFileFromChat() {
    log.debug('pickFileFromChat()');
    const path = await window.docai.openFile({ filters: C.OPEN_DIALOG_FILTERS });
    if (!path) return;
    if (state.folderContextName && !state.currentPath) {
      if (!state.attachedFiles.includes(path)) state.attachedFiles.push(path);
      chatPanel.addSystem(S.App.attachedToContext(C.baseName(path)));
      return;
    }
    await openFile(path, C.fileTypeFor(path), { fresh: false });
  }

  // main_window.py's _open_file.
  async function openFile(path, fileType, { fresh = true } = {}) {
    log.debug('openFile()', { fileType, fresh });
    let info;
    try {
      info = await api.fileInfo(path);
    } catch (err) {
      log.error('openFile: file.info failed', { message: err.message });
      info = { exists: true };
    }
    if (!info.exists) {
      alert(S.App.fileNotFound(path));
      await removeRecent(path);
      return;
    }
    if (!fileType) {
      alert(S.App.FORMAT_UNSUPPORTED);
      return;
    }
    if (fresh) {
      chatPanel.clear();
      state.resetConversation();
    }
    await adoptCurrentFile(path, fileType, { keepHistory: !fresh });
    const name = C.baseName(path);
    chatPanel.addSystem(fresh ? S.App.openedFile(name) : S.App.attachedFile(name));
    chatPanel.focus();
  }

  // main_window.py's _adopt_current_file: a real file becomes the current
  // context — state, recent list, preview, chips.
  async function adoptCurrentFile(path, fileType, { keepHistory = true } = {}) {
    log.debug('adoptCurrentFile()', { fileType, keepHistory });
    state.setCurrentFile(path, fileType, { keepHistory });
    document.body.dataset.doctype = fileType;
    workspace.dataset.doctype = fileType;
    showSplit();
    chatPanel.setChips(C.CONTEXT_CHIPS[fileType] || C.CONTEXT_CHIPS.none);
    const pending = previewPanel.open(path, fileType, C.baseName(path));
    await pushRecent(path);
    await pending;
  }

  // ── Folder mode — open/re-open a working folder, scan it, then chat is
  // ready right away (main_window.py's _open_folder / _on_folder_scan_done /
  // _start_folder_chat, via rpc `folder.scan` — see docai/rpc_server.py's
  // `_h_folder_scan` for why there's no live per-file progress count here,
  // just an indeterminate "scanning" state). ────────────────────────────
  async function openFolder() {
    log.debug('openFolder()');
    const path = await window.docai.openDirectory();
    if (!path) return;

    sidebar.showFolderScanning(path);
    let files = [];
    let counts = {};
    try {
      const result = await api.folderScan(path);
      files = result.files || [];
      counts = result.counts || {};
    } catch (err) {
      log.error('openFolder: folder.scan failed', { message: err.message });
      alert(S.Common.errorPrefix(err.message));
      sidebar.showFolderEmpty();
      return;
    }

    const folderName = folderDisplayName(path);
    sidebar.showFolderReady(folderName, files, counts);
    state.setFolder(path, files);

    state.setCurrentFile(null, null);
    state.resetConversation();
    state.folderContextName = `${folderName} (${files.length} file)`;
    clearDoctype();
    previewPanel.close();
    chatPanel.clear();
    chatPanel.setChips(C.CONTEXT_CHIPS.none);
    showChatOnly();
    chatPanel.addSystem(S.App.folderOpened(folderName, files.length));
  }

  function folderDisplayName(path) {
    return C.baseName(path.replace(/[\\/]+$/, '')) || path;
  }

  // main_window.py's _refresh_folder_sidebar.
  function refreshFolderSidebar() {
    log.debug('refreshFolderSidebar()', { fileCount: state.folderFiles.length });
    const counts = {};
    for (const f of state.folderFiles) counts[f.extType] = (counts[f.extType] || 0) + 1;
    sidebar.showFolderReady(folderDisplayName(state.folderPath), state.folderFiles, counts);
  }

  // ── Sending a message ──────────────────────────────────────────────────
  // main_window.py's _start_chat: a command typed in the central chat
  // enters the workspace with no file.
  async function sendFromEmptyState(text) {
    log.debug('sendFromEmptyState()');
    state.setCurrentFile(null, null);
    chatPanel.clear();
    chatPanel.setChips(C.CONTEXT_CHIPS.none);
    showChatOnly();
    await sendMessage(text);
  }

  // main_window.py's _on_message — decides which flow handles the text.
  async function sendMessage(text) {
    log.debug('sendMessage()');
    chatPanel.addUser(text);
    state.pushHistory('user', text);
    chatPanel.setSending(true);
    try {
      // A Word/Excel/PPT/image file is open -> edit command (images still go
      // through /edit so non-edit questions about the image get answered).
      if (state.currentPath && C.EDITABLE_TYPES.includes(state.currentType)) {
        await startEdit(text);
        return;
      }
      // Folder-mode conversation with no single file adopted yet.
      if (state.folderContextName && !state.currentPath) {
        await handleFolderMessage(text);
        return;
      }
      // Possibly a request to CREATE a new document (7.1–7.6).
      const create = await api.createDetect({
        text, hasOpenFile: Boolean(state.currentPath),
        plan: state.plan, quotaRemaining: state.quotaRemaining,
      });
      if (create.intent) {
        handleCreateIntent(create, text);
        return;
      }
      await startChat(text);
    } catch (err) {
      reportError(err);
    } finally {
      if (!state.gen || !state.gen.running) chatPanel.setSending(false);
      chatPanel.focus();
    }
  }

  // main_window.py's _on_chat_error.
  function reportError(err) {
    log.error('chat flow failed', { message: err && err.message });
    chatPanel.dropAi();
    chatPanel.addSystem(S.App.systemError((err && err.message) || String(err)));
  }

  // History sent to the server excludes the message just added (it's sent
  // as the request itself) — main_window.py's `self._history[:-1]`.
  const priorHistory = () => state.history.slice(0, -1);

  // Plain chat (no file, or a PDF open).
  async function startChat(text) {
    log.debug('startChat()', { fileType: state.currentType });
    const { currentPath, currentType } = state;
    const fileName = currentPath ? C.baseName(currentPath) : '';
    // Which (mock) result card / overwrite prompt to show after the reply.
    const meta = await api.chatClassifyIntent({ text, fileName, fileType: currentType || '' });
    chatPanel.startAi();
    chatPanel.streamAi(S.App.PROCESSING);

    let attachment = null;
    if (currentPath && (currentType === C.FILE_TYPES.PDF || currentType === C.FILE_TYPES.IMAGE)) {
      attachment = await api.chatBuildAttachment({ path: currentPath, fileType: currentType });
    }
    const result = await api.chatSend({
      message: text, fileName, fileType: currentType || '', history: priorHistory(), attachment,
    });
    applyQuota(result);
    cacheToast.showUsage(result.usage);
    await finishReply({
      text: result.text || S.App.NO_REPLY_CONTENT,
      artifact: meta.artifact,
      isEdit: meta.isEdit,
    });
  }

  // main_window.py's _start_edit / _on_edit_result.
  async function startEdit(text) {
    const { currentPath: path, currentType: fileType } = state;
    // "Tính lương + BHXH" on an open Excel timesheet -> deterministic local
    // payroll, never a free-form AI edit of payroll figures.
    if (fileType === C.FILE_TYPES.EXCEL && await api.payrollIsRequest(text)) {
      await startPayroll(path);
      return;
    }
    try {
      await api.editCheckEditable(path, fileType);
    } catch (err) {
      log.info('startEdit: file not editable', { message: err.message });
      chatPanel.addSystem(S.App.systemError(err.message));
      return;
    }
    chatPanel.startAi();
    chatPanel.streamAi(S.App.PROCESSING);
    const data = await api.editRequestEdit({ text, path, fileType, history: priorHistory() });
    applyQuota(data);
    cacheToast.showUsage(data.usage);
    await finishReply({ text: data.reply || S.App.FILE_UPDATED, notes: data.notes || [] });
  }

  // main_window.py's _start_payroll / _on_payroll_result.
  async function startPayroll(path) {
    log.debug('startPayroll()');
    chatPanel.startAi();
    chatPanel.streamAi(S.App.CALCULATING_PAYROLL);
    const result = await api.payrollRun(path);
    state.addRecentOutput(result.outPath);
    await finishReply({ text: S.App.payrollSummary(result), outputs: [result.outPath] });
  }

  // main_window.py's _stream_tick -> _finish_reply.
  async function finishReply({ text, artifact = null, isEdit = false, notes = [], outputs = [] }) {
    log.debug('finishReply()', { isEdit, hasArtifact: Boolean(artifact), noteCount: (notes || []).length, outputCount: (outputs || []).length });
    await chatPanel.typeOut(text);
    chatPanel.endAi();
    if (text) state.pushHistory('assistant', text);

    // A real file was just edited -> report each change, re-render preview.
    if (notes.length && state.currentPath) {
      const name = C.baseName(state.currentPath);
      for (const note of notes) chatPanel.addSystem(S.App.editNote(name, note));
      await previewPanel.open(state.currentPath, state.currentType, name);
      return;
    }

    // Staged results (multi-file task / payroll) — clicking the card opens
    // a "save as" instead of the file itself (see onFileCard).
    for (const out of outputs) {
      chatPanel.addFileCard({
        name: C.baseName(out), fileType: C.fileTypeFor(out), note: S.App.STAGED_FILE_NOTE, path: out,
      });
    }
    if (artifact) chatPanel.addFileCard({ name: artifact, fileType: C.fileTypeFor(artifact) });
    if (isEdit && state.currentPath) await confirmOverwrite();
  }

  // main_window.py's _confirm_overwrite (OverwriteDialog).
  async function confirmOverwrite() {
    const name = C.baseName(state.currentPath);
    const choice = await overwriteDialog.ask(name);
    log.debug('confirmOverwrite()', { choice });
    if (choice === 'overwrite') {
      chatPanel.addSystem(S.App.overwritten(name));
    } else if (choice === 'copy') {
      const copyName = await api.chatCopyName(name);
      chatPanel.addSystem(S.App.COPY_KEPT_ORIGINAL);
      chatPanel.addFileCard({ name: copyName, fileType: state.currentType });
    }
  }

  // ── Folder-mode messages: file operations first, else a multi-file task
  // (main_window.py's _handle_folder_message and friends). ───────────────
  async function handleFolderMessage(text) {
    const intent = await api.folderDetectIntent(text, state.folderFiles.map((f) => f.path));
    if (!intent) {
      await startFolderTask(text);
      return;
    }
    log.debug('handleFolderMessage()', { kind: intent.kind, ambiguous: intent.ambiguous });
    if (intent.ambiguous) {
      chatPanel.addAi(S.App.CLARIFY[intent.kind] || S.App.CLARIFY_GENERIC);
      return;
    }
    try {
      if (intent.kind === 'create') await folderCreate(intent);
      else if (intent.kind === 'delete') await folderDelete(intent);
      else if (intent.kind === 'rename') await folderRename(intent);
      else if (intent.kind === 'open') await folderOpen(intent);
    } catch (err) {
      log.info('folder operation failed', { kind: intent.kind, message: err.message });
      chatPanel.addSystem(S.App.systemError(err.message));
    }
  }

  async function folderCreate(intent) {
    log.debug('folderCreate()', { fileType: intent.ftype });
    const path = await api.folderCreateFile(state.folderPath, intent.name, intent.ftype);
    const name = C.baseName(path);
    state.folderFiles.push({ path, name, group: '', extType: intent.ftype });
    refreshFolderSidebar();
    chatPanel.addSystem(S.App.createdFile(name));
    chatPanel.addFileCard({ name, fileType: intent.ftype, note: S.App.JUST_CREATED_NOTE, path });
  }

  async function folderDelete(intent) {
    const path = intent.target_path;
    const trashed = await api.folderDeleteFile(path);
    const name = C.baseName(path);
    state.folderFiles = state.folderFiles.filter((f) => f.path !== path);
    state.attachedFiles = state.attachedFiles.filter((p) => p !== path);
    state.recentOutputs = state.recentOutputs.filter((p) => p !== path);
    refreshFolderSidebar();
    chatPanel.addSystem(S.App.deletedFile(name));

    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'btn';
    undo.textContent = S.App.UNDO;
    undo.addEventListener('click', async () => {
      undo.disabled = true;
      try {
        await api.folderRestoreFile(trashed, path);
      } catch (err) {
        log.info('undo delete failed', { message: err.message });
        chatPanel.addSystem(S.App.systemError(err.message));
        return;
      }
      state.folderFiles.push({ path, name, group: '', extType: C.fileTypeFor(path) || '' });
      refreshFolderSidebar();
      chatPanel.addSystem(S.App.restoredFile(name));
    });
    chatPanel.addWidget(undo, { fullWidth: false });
  }

  async function folderRename(intent) {
    log.debug('folderRename()');
    const oldPath = intent.target_path;
    const newPath = await api.folderRenameFile(oldPath, intent.new_name);
    const entry = state.folderFiles.find((f) => f.path === oldPath);
    if (entry) {
      entry.path = newPath;
      entry.name = C.baseName(newPath);
    }
    const swap = (p) => (p === oldPath ? newPath : p);
    state.attachedFiles = state.attachedFiles.map(swap);
    state.recentOutputs = state.recentOutputs.map(swap);
    refreshFolderSidebar();
    chatPanel.addSystem(S.App.renamedFile(C.baseName(newPath)));
  }

  async function folderOpen(intent) {
    log.debug('folderOpen()');
    const path = intent.target_path;
    const fileType = C.fileTypeFor(path);
    if (!fileType) {
      chatPanel.addSystem(S.App.systemError(S.App.FORMAT_UNSUPPORTED));
      return;
    }
    await adoptCurrentFile(path, fileType);
    chatPanel.addSystem(S.App.openedFile(C.baseName(path)));
    // "Mở X rồi sửa Y" — the rest is an edit command on the file just opened.
    if (intent.remainder) await startEdit(intent.remainder);
  }

  // main_window.py's _start_folder_task / _on_docset_result.
  async function startFolderTask(text) {
    log.debug('startFolderTask()', { attached: state.attachedFiles.length });
    const resolve = await api.docsetResolve({
      text,
      attached: state.attachedFiles,
      recentOutputs: state.recentOutputs,
      folderFiles: state.folderFiles.map((f) => f.path),
    });
    if (resolve.needs_clarification) {
      chatPanel.addAi(resolve.message);
      if (resolve.suggestions && resolve.suggestions.length) {
        chatPanel.addWidget(createSuggestionCard({
          question: S.App.SUGGESTIONS_IN_CONTEXT,
          chips: resolve.suggestions,
          onChip: (name) => chatPanel.appendToInput(name),
        }));
      }
      return;
    }
    chatPanel.startAi();
    chatPanel.streamAi(S.App.PROCESSING);
    const result = await api.docsetRun({ paths: resolve.paths, text, history: priorHistory() });
    applyQuota(result.quota);
    for (const out of result.output_files || []) state.addRecentOutput(out);
    await finishReply({
      text: result.analysis || S.App.NO_ANALYSIS_CONTENT,
      outputs: result.output_files || [],
    });
  }

  // ── Create a new document via chat (7.1–7.6, EC1–EC6) ──────────────────
  // main_window.py's _handle_create_intent.
  function handleCreateIntent(create, text) {
    log.debug('handleCreateIntent()', { intent: create.intent, quotaBlocked: create.quotaBlocked });
    if (create.intent === 'ambiguous') {
      chatPanel.addWidget(createSuggestionCard({
        question: S.App.AMBIGUOUS_CREATE_QUESTION,
        chips: S.App.AMBIGUOUS_CREATE_CHIPS,
        onChip: (chip) => chatPanel.sendText(chip),
      }));
      return;
    }
    // EC4 — out of AI actions (Free plan): block before spending quota.
    if (create.quotaBlocked) {
      chatPanel.addWidget(createQuotaWarningCard({
        message: S.App.quotaExceeded(state.quotaLimit || 0),
        hint: S.App.QUOTA_HINT,
        onUpgrade: openSettings,
      }));
      return;
    }
    const defaultKey = C.CREATE_TYPES.includes(create.intent) ? create.intent : null;
    chatPanel.addAi(S.App.ASK_FORMAT);
    chatPanel.addWidget(createDocTypePicker({
      defaultKey,
      pageCount: create.pageCount,
      onConfirm: (fileType) => onDocTypeConfirmed(fileType, text, create.pageCount, create.suggestedName),
    }));
  }

  // 7.3 — name the file & choose where to save, then generate.
  async function onDocTypeConfirmed(fileType, text, pageCount, suggestedName) {
    log.debug('onDocTypeConfirmed()', { fileType, pageCount });
    let defaultDir;
    try {
      defaultDir = await api.createDefaultFolder();
    } catch (err) {
      reportError(err);
      return;
    }
    const choice = await newDocDialog.ask({ fileType, suggestedName, defaultDir });
    if (!choice) return;
    try {
      await api.createRememberFolder(choice.path);
    } catch (err) {
      log.warn('onDocTypeConfirmed: could not remember save folder', { message: err.message });
    }
    await startGeneration({
      fileType, text, pageCount, finalPath: choice.path, openAfter: choice.openAfter,
    });
  }

  const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

  // 7.4 — main_window.py's _start_generation + DocGenWorker (now one
  // `create.generate` request; its per-page progress is replayed after).
  async function startGeneration(job) {
    state.gen = { ...job, running: true, tmpPath: null };
    const name = C.baseName(job.finalPath);
    log.debug('startGeneration()', { fileType: job.fileType });
    chatPanel.setSending(true);
    showSplit();
    await previewPanel.showStatus(S.App.GENERATING_PLAIN, { fileName: name, fileType: job.fileType });
    chatPanel.addSystem(S.App.generating(name));

    let result;
    try {
      result = await api.createGenerate({ fileType: job.fileType, text: job.text, pageCount: job.pageCount });
    } catch (err) {
      result = { ok: false, message: err.message, pagesDone: 0, partialSections: [] };
    }
    const labels = result.sectionLabels || [];
    for (let i = 0; i < labels.length; i++) {
      await sleep(result.pacingMs || 0);
      previewPanel.showStatus(S.App.generatingPage(labels[i], i + 1, labels.length));
    }
    state.gen.running = false;
    chatPanel.setSending(false);

    if (!result.ok) {
      // EC5.
      const partial = result.partialSections || [];
      chatPanel.addWidget(createGenErrorCard({
        message: result.message,
        pagesDone: result.pagesDone,
        total: result.pagesDone ? job.pageCount : 0,
        canSavePartial: partial.length > 0,
        onRetry: () => startGeneration(job),
        onSavePartial: () => savePartialGeneration(partial),
      }));
      previewPanel.showStatus(S.App.genFailedPreview(result.message));
      return;
    }
    applyQuota(result);
    cacheToast.showUsage(result.usage);
    await showPreviewReady(result.tmpPath, S.App.GEN_DONE);
  }

  async function savePartialGeneration(sections) {
    const { fileType } = state.gen;
    if (fileType === C.FILE_TYPES.EXCEL) {
      chatPanel.addSystem(S.App.CANNOT_SAVE_PARTIAL_EXCEL);
      return;
    }
    let tmpPath;
    try {
      tmpPath = await api.createSavePartial(fileType, sections);
    } catch (err) {
      log.error('savePartialGeneration failed', { message: err.message });
      chatPanel.addSystem(S.App.savePartialFailed(err.message));
      return;
    }
    await showPreviewReady(tmpPath, S.App.partialSaved(sections.length));
  }

  // 7.5 — preview the just-built (unsaved) file + a "Lưu file …" button.
  async function showPreviewReady(tmpPath, message) {
    log.debug('showPreviewReady()');
    const job = state.gen;
    job.tmpPath = tmpPath;
    chatPanel.addAi(message);
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn pri save-generated';
    saveBtn.textContent = S.App.saveFileType(job.fileType);
    saveBtn.addEventListener('click', () => onSaveGenerated(job, saveBtn));
    chatPanel.addWidget(saveBtn, { fullWidth: false });
    await previewPanel.open(tmpPath, job.fileType, C.baseName(job.finalPath));
  }

  // 7.6 — move it to the chosen location and keep working on it.
  async function onSaveGenerated(job, saveBtn) {
    saveBtn.disabled = true;
    try {
      await previewPanel.close();
      await api.createMoveGenerated(job.tmpPath, job.finalPath);
    } catch (err) {
      log.error('onSaveGenerated: move failed', { message: err.message });
      chatPanel.addSystem(S.App.saveFailed(err.message));
      saveBtn.disabled = false;
      return;
    }
    state.folderContextName = null;
    await adoptCurrentFile(job.finalPath, job.fileType);
    const name = C.baseName(job.finalPath);
    const dir = job.finalPath.slice(0, job.finalPath.length - name.length).replace(/[\\/]+$/, '');
    chatPanel.addSystem(S.App.savedAndReady(name, dir));
    chatPanel.addFileCard({ name, fileType: job.fileType, note: S.App.JUST_CREATED_NOTE, path: job.finalPath });
    if (job.openAfter) {
      const error = await window.docai.openPath(job.finalPath);
      if (error) log.warn('onSaveGenerated: openPath failed', { error });
    }
  }

  // ── File cards / convert / extract ─────────────────────────────────────
  // main_window.py's _on_file_card.
  async function onFileCard(target) {
    log.debug('onFileCard()');
    let info = { isAbsolute: false };
    try {
      info = await api.fileInfo(target);
    } catch (err) {
      log.error('onFileCard: file.info failed', { message: err.message });
    }
    if (info.isAbsolute && info.exists) {
      if (info.isStaged) {
        await saveAndOpenStaged(target);
        return;
      }
      const fileType = C.fileTypeFor(target);
      if (info.isDir || !fileType) {
        // A folder of exported images / a .txt export — hand it to the OS.
        const error = await window.docai.openPath(target);
        if (error) log.warn('onFileCard: openPath failed', { error });
        return;
      }
      await openFile(target, fileType);
      return;
    }
    alert(S.App.mockFileResult(target));
  }

  // main_window.py's _save_and_open_staged.
  async function saveAndOpenStaged(stagedPath) {
    log.debug('saveAndOpenStaged()');
    const saved = await window.docaiSaveOutput.saveStagedFile({
      stagedPath, suggestedName: C.baseName(stagedPath),
    });
    if (!saved) return;
    state.folderContextName = null;
    await adoptCurrentFile(saved, C.fileTypeFor(saved));
    chatPanel.addSystem(S.App.savedContinue(C.baseName(saved)));
  }

  // main_window.py's _open_convert / _on_converted.
  function openConvert() {
    const { currentPath, currentType } = state;
    log.debug('openConvert()', { currentType });
    if (!currentPath) return;
    convertDialog.open(currentPath, currentType || C.DEFAULT_FILE_TYPE);
  }

  function onConverted(result) {
    log.debug('onConverted()', { isDir: result.isDir });
    if (result.isDir) {
      chatPanel.addSystem(S.App.exportedImages(result.imageCount, result.name));
      chatPanel.addFileCard({ name: result.name, fileType: C.FILE_TYPES.IMAGE, path: result.path });
      return;
    }
    chatPanel.addSystem(S.App.convertDone(result.name));
    chatPanel.addFileCard({ name: result.name, fileType: C.fileTypeFor(result.path), path: result.path });
  }

  // main_window.py's _on_extract_text — whole PDF text to a .txt (no AI).
  async function onExtractText() {
    const { currentPath, currentType } = state;
    if (!currentPath || currentType !== C.FILE_TYPES.PDF) return;
    log.debug('onExtractText()');
    const dest = await window.docai.saveFile({
      title: S.App.SAVE_EXTRACTED_TITLE,
      defaultPath: currentPath.replace(/\.[^.\\/]+$/, '.txt'),
      filters: C.TEXT_FILE_FILTERS,
    });
    if (!dest) return;
    try {
      const result = await api.pdfExtractText(currentPath, dest);
      chatPanel.addSystem(S.App.extractedToFile(result.name));
      chatPanel.addFileCard({ name: result.name, badge: 'TXT', path: result.path });
    } catch (err) {
      log.error('onExtractText failed', { message: err.message });
      chatPanel.addSystem(S.App.extractFailed(err.message));
    }
  }
})();

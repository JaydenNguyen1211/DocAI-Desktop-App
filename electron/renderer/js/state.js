// Mirrors the subset of MainWindow's in-memory state (docai/app/ui/main_window.py)
// relevant to the Phase 2 File-mode flow: current file + chat history, plus
// Folder mode's open folder + scanned file list (main_window.py's
// `_folder_path`/`_folder_files`).
window.docaiState = {
  currentPath: null,
  currentType: null,
  history: [], // [{role: 'user'|'assistant', content: string}], capped like the Qt app
  MAX_HISTORY: 12,

  folderPath: null,
  folderFiles: [], // [{path, name, group, extType}], as returned by rpc `folder.scan`

  plan: window.DOCAI_CONSTANTS.PLAN.FREE,
  quotaLimit: null, // main_window.py's self._quota_limit — only set from account.me,
                     // kept as-is across chat.send/edit.requestEdit's quota_remaining updates.

  setCurrentFile(path, type) {
    window.docaiLog.debug('docaiState.setCurrentFile()', { path, type });
    this.currentPath = path;
    this.currentType = type;
    this.history = [];
  },

  pushHistory(role, content) {
    window.docaiLog.debug('docaiState.pushHistory()', { role });
    this.history.push({ role, content });
    if (this.history.length > this.MAX_HISTORY) {
      this.history.splice(0, this.history.length - this.MAX_HISTORY);
    }
  },

  setFolder(path, files) {
    window.docaiLog.debug('docaiState.setFolder()', { path, fileCount: (files || []).length });
    this.folderPath = path;
    this.folderFiles = files || [];
  },

  // Display label for the current plan (sidebar.setPlan's first argument) —
  // shared by app.js's loadSidebarData and sendMessage so the 'pro'/'Pro'
  // mapping lives in exactly one place.
  planLabel() {
    window.docaiLog.debug('docaiState.planLabel()', { plan: this.plan });
    return this.plan === window.DOCAI_CONSTANTS.PLAN.PRO ? 'Pro' : 'Free';
  },
};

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

  // Folder-mode conversation context (main_window.py's
  // `_folder_context_name` / `_attached_files` / `_recent_outputs`): set once
  // a folder is open and no single file has been adopted yet; files attached
  // via the chat paperclip and staged outputs of earlier multi-file tasks
  // are extra candidates for `docset.resolve`.
  folderContextName: null,
  attachedFiles: [],
  recentOutputs: [],

  // The in-flight / last "create a new document" job (main_window.py's
  // `_gen_*` fields): {fileType, text, pageCount, finalPath, openAfter, tmpPath}.
  gen: null,

  plan: window.DOCAI_CONSTANTS.PLAN.FREE,
  quotaRemaining: null, // main_window.py's self._quota_remaining
  quotaLimit: null, // main_window.py's self._quota_limit — only set from account.me,
                     // kept as-is across chat.send/edit.requestEdit's quota_remaining updates.

  // `keepHistory`: main_window.py's _adopt_current_file keeps the
  // conversation when a file is attached mid-chat / a generated or staged
  // file is saved; only a fresh open/new chat starts over.
  setCurrentFile(path, type, { keepHistory = false } = {}) {
    window.docaiLog.debug('docaiState.setCurrentFile()', { path, type, keepHistory });
    this.currentPath = path;
    this.currentType = type;
    if (!keepHistory) this.history = [];
  },

  // New conversation (main_window.py's _new_chat / _start_folder_chat /
  // fresh _open_file): drop the folder-mode context and its candidate files.
  resetConversation() {
    window.docaiLog.debug('docaiState.resetConversation()');
    this.history = [];
    this.folderContextName = null;
    this.attachedFiles = [];
    this.recentOutputs = [];
  },

  addRecentOutput(path) {
    if (!this.recentOutputs.includes(path)) this.recentOutputs.push(path);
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

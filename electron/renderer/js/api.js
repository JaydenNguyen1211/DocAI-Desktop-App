// Thin wrapper over `window.docai.rpc(method, params)` — the one place
// that knows the Python backend's JSON-RPC method names
// (`window.DOCAI_CONSTANTS.RPC_METHODS`, mirroring `docai/rpc_server.py`'s
// handler table), so callers (`app.js`, `views/splash.js`,
// `components/preview-panel.js`) use plain functions instead of repeating
// method-name string literals.
window.docaiApi = {
  systemPing() {
    window.docaiLog.debug('docaiApi.systemPing()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.SYSTEM_PING, {});
  },

  accountIsLoggedIn() {
    window.docaiLog.debug('docaiApi.accountIsLoggedIn()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_IS_LOGGED_IN, {});
  },

  accountLogin(email, password) {
    window.docaiLog.debug('docaiApi.accountLogin()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_LOGIN, { email, password });
  },

  accountSignup(email, password) {
    window.docaiLog.debug('docaiApi.accountSignup()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_SIGNUP, { email, password });
  },

  accountIsConfigured() {
    window.docaiLog.debug('docaiApi.accountIsConfigured()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_IS_CONFIGURED, {});
  },

  accountDetectOfficeEngine() {
    window.docaiLog.debug('docaiApi.accountDetectOfficeEngine()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_DETECT_OFFICE_ENGINE, {});
  },

  accountMe() {
    window.docaiLog.debug('docaiApi.accountMe()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_ME, {});
  },

  accountLoadConfig() {
    window.docaiLog.debug('docaiApi.accountLoadConfig()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_LOAD_CONFIG, {});
  },

  accountSaveConfig(data) {
    window.docaiLog.debug('docaiApi.accountSaveConfig()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.ACCOUNT_SAVE_CONFIG, { data });
  },

  chatBuildAttachment({ path, fileType }) {
    window.docaiLog.debug('docaiApi.chatBuildAttachment()', { fileType });
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.CHAT_BUILD_ATTACHMENT, { path, fileType });
  },

  chatSend({ message, fileName, fileType, history, attachment }) {
    window.docaiLog.debug('docaiApi.chatSend()', { fileName, fileType, historyLength: (history || []).length });
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.CHAT_SEND, {
      message, fileName, fileType, history, attachment,
    });
  },

  previewOpen(path, fileType) {
    window.docaiLog.debug('docaiApi.previewOpen()', { fileType });
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.PREVIEW_OPEN, { path, fileType });
  },

  previewPagePath(previewId, index) {
    window.docaiLog.debug('docaiApi.previewPagePath()', { index });
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.PREVIEW_PAGE_PATH, { previewId, index });
  },

  previewClose(previewId) {
    window.docaiLog.debug('docaiApi.previewClose()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.PREVIEW_CLOSE, { previewId });
  },

  folderScan(path) {
    window.docaiLog.debug('docaiApi.folderScan()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.FOLDER_SCAN, { path });
  },

  fileCopy(src, dest) {
    window.docaiLog.debug('docaiApi.fileCopy()');
    return window.docai.rpc(window.DOCAI_CONSTANTS.RPC_METHODS.FILE_COPY, { src, dest });
  },
};

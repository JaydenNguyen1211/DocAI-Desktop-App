// Thin wrapper over `window.docai.rpc(method, params)` — the one place
// that knows the Python backend's JSON-RPC method names
// (`window.DOCAI_CONSTANTS.RPC_METHODS`, mirroring `docai/rpc_server.py`'s
// handler table), so callers (`app.js`, `views/splash.js`, `components/*`)
// use plain functions instead of repeating method-name string literals.
//
// Every call goes through `rpcCall`, which logs the request, the result and
// any error in one place. `meta` is what gets logged — never pass passwords,
// file contents or full chat text in it (params go to Python, meta goes to
// the log file).
(function () {
  const M = window.DOCAI_CONSTANTS.RPC_METHODS;
  const log = window.docaiLog;

  async function rpcCall(method, params = {}, meta) {
    log.debug(`rpc -> ${method}`, meta);
    try {
      const result = await window.docai.rpc(method, params);
      log.debug(`rpc <- ${method} ok`);
      return result;
    } catch (err) {
      log.warn(`rpc <- ${method} failed`, { message: err && err.message });
      throw err;
    }
  }

  window.docaiApi = {
    systemPing: () => rpcCall(M.SYSTEM_PING),

    accountIsLoggedIn: () => rpcCall(M.ACCOUNT_IS_LOGGED_IN),
    accountLogin: (email, password) => rpcCall(M.ACCOUNT_LOGIN, { email, password }),
    accountSignup: (email, password) => rpcCall(M.ACCOUNT_SIGNUP, { email, password }),
    accountIsConfigured: () => rpcCall(M.ACCOUNT_IS_CONFIGURED),
    accountDetectOfficeEngine: () => rpcCall(M.ACCOUNT_DETECT_OFFICE_ENGINE),
    accountMe: () => rpcCall(M.ACCOUNT_ME),
    accountLogout: () => rpcCall(M.ACCOUNT_LOGOUT),
    accountCurrentEmail: () => rpcCall(M.ACCOUNT_CURRENT_EMAIL),
    accountUpdateBusiness: (business) => rpcCall(M.ACCOUNT_UPDATE_BUSINESS, { business }),
    accountLoadConfig: () => rpcCall(M.ACCOUNT_LOAD_CONFIG),
    accountSaveConfig: (data) => rpcCall(M.ACCOUNT_SAVE_CONFIG, { data }),

    chatBuildAttachment: ({ path, fileType }) =>
      rpcCall(M.CHAT_BUILD_ATTACHMENT, { path, fileType }, { fileType }),
    chatSend: ({ message, fileName, fileType, history, attachment }) =>
      rpcCall(M.CHAT_SEND, { message, fileName, fileType, history, attachment },
        { fileName, fileType, historyLength: (history || []).length }),

    previewOpen: (path, fileType) => rpcCall(M.PREVIEW_OPEN, { path, fileType }, { fileType }),
    previewPagePath: (previewId, index) => rpcCall(M.PREVIEW_PAGE_PATH, { previewId, index }, { index }),
    previewClose: (previewId) => rpcCall(M.PREVIEW_CLOSE, { previewId }),

    folderScan: (path) => rpcCall(M.FOLDER_SCAN, { path }),

    convertTargets: (fileType) => rpcCall(M.CONVERT_TARGETS, { fileType }, { fileType }),
    convertRun: ({ path, fileType, target, extraPaths }) =>
      rpcCall(M.CONVERT_RUN, { path, fileType, target, extraPaths },
        { fileType, target, extraCount: (extraPaths || []).length }),

    fileCopy: (src, dest) => rpcCall(M.FILE_COPY, { src, dest }),
    fileInfo: (path) => rpcCall(M.FILE_INFO, { path }),

    // Edit an open Word/Excel/PowerPoint/image file (main_window.py's
    // _start_edit -> controller.request_edit).
    editCheckEditable: (path, fileType) =>
      rpcCall(M.EDIT_CHECK_EDITABLE, { path, fileType }, { fileType }),
    editRequestEdit: ({ text, path, fileType, history }) =>
      rpcCall(M.EDIT_REQUEST_EDIT, { text, path, fileType, history },
        { fileType, historyLength: (history || []).length }),

    chatClassifyIntent: ({ text, fileName, fileType }) =>
      rpcCall(M.CHAT_CLASSIFY_INTENT, { text, fileName, fileType }, { fileType }),
    chatCopyName: (fileName) => rpcCall(M.CHAT_COPY_NAME, { fileName }),

    pdfPageTexts: (path) => rpcCall(M.PDF_PAGE_TEXTS, { path }),
    pdfExtractText: (path, dest) => rpcCall(M.PDF_EXTRACT_TEXT, { path, dest }),

    folderDetectIntent: (text, folderPaths) =>
      rpcCall(M.FOLDER_DETECT_INTENT, { text, folderPaths }, { fileCount: folderPaths.length }),
    folderCreateFile: (folder, name, fileType) =>
      rpcCall(M.FOLDER_CREATE_FILE, { folder, name, fileType }, { fileType }),
    folderDeleteFile: (path) => rpcCall(M.FOLDER_DELETE_FILE, { path }),
    folderRestoreFile: (trashedPath, originalPath) =>
      rpcCall(M.FOLDER_RESTORE_FILE, { trashedPath, originalPath }),
    folderRenameFile: (path, newName) => rpcCall(M.FOLDER_RENAME_FILE, { path, newName }),

    docsetResolve: ({ text, attached, recentOutputs, folderFiles }) =>
      rpcCall(M.DOCSET_RESOLVE, { text, attached, recentOutputs, folderFiles },
        { attached: attached.length, recentOutputs: recentOutputs.length, folderFiles: folderFiles.length }),
    docsetRun: ({ paths, text, history }) =>
      rpcCall(M.DOCSET_RUN, { paths, text, history }, { pathCount: paths.length }),

    payrollIsRequest: (text) => rpcCall(M.PAYROLL_IS_REQUEST, { text }),
    payrollRun: (path) => rpcCall(M.PAYROLL_RUN, { path }),

    createDetect: ({ text, hasOpenFile, plan, quotaRemaining }) =>
      rpcCall(M.CREATE_DETECT, { text, hasOpenFile, plan, quotaRemaining }, { hasOpenFile, plan }),
    createDefaultFolder: () => rpcCall(M.CREATE_DEFAULT_FOLDER),
    createCheckTarget: ({ folder, name, fileType }) =>
      rpcCall(M.CREATE_CHECK_TARGET, { folder, name, fileType }, { fileType }),
    createRememberFolder: (path) => rpcCall(M.CREATE_REMEMBER_FOLDER, { path }),
    createGenerate: ({ fileType, text, pageCount }) =>
      rpcCall(M.CREATE_GENERATE, { fileType, text, pageCount }, { fileType, pageCount }),
    createSavePartial: (fileType, sections) =>
      rpcCall(M.CREATE_SAVE_PARTIAL, { fileType, sections }, { fileType, sectionCount: sections.length }),
    createMoveGenerated: (tmpPath, finalPath) =>
      rpcCall(M.CREATE_MOVE_GENERATED, { tmpPath, finalPath }),
  };
})();

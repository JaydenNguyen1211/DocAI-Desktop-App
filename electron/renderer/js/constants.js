// Image extensions the open/convert pickers accept (no leading dot) —
// defined once, used by OPEN_DIALOG_FILTERS and CONVERT_EXTRA_IMAGE_FILTERS.
const DOCAI_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'bmp', 'webp'];

window.DOCAI_CONSTANTS = {
  // JSON-RPC method names sent over the single `rpc` IPC channel (see
  // `docai/rpc_server.py`'s handler table) — named once here instead of
  // repeating the string literal at every `window.docai.rpc(...)` call
  // site (`app.js`'s sidebar-data calls alone used 'account.loadConfig'
  // four times before this).
  RPC_METHODS: {
    SYSTEM_PING: 'system.ping',
    ACCOUNT_IS_LOGGED_IN: 'account.isLoggedIn',
    ACCOUNT_LOGIN: 'account.login',
    ACCOUNT_SIGNUP: 'account.signup',
    ACCOUNT_ME: 'account.me',
    ACCOUNT_LOGOUT: 'account.logout',
    ACCOUNT_CURRENT_EMAIL: 'account.currentEmail',
    ACCOUNT_UPDATE_BUSINESS: 'account.updateBusiness',
    ACCOUNT_LOAD_CONFIG: 'account.loadConfig',
    ACCOUNT_SAVE_CONFIG: 'account.saveConfig',
    ACCOUNT_IS_CONFIGURED: 'account.isConfigured',
    ACCOUNT_DETECT_OFFICE_ENGINE: 'account.detectOfficeEngine',
    CHAT_SEND: 'chat.send',
    CHAT_BUILD_ATTACHMENT: 'chat.buildAttachment',
    PREVIEW_OPEN: 'preview.open',
    PREVIEW_PAGE_PATH: 'preview.pagePath',
    PREVIEW_CLOSE: 'preview.close',
    FOLDER_SCAN: 'folder.scan',
    FILE_COPY: 'file.copy',
    CONVERT_TARGETS: 'convert.targets',
    CONVERT_RUN: 'convert.run',
    EDIT_CHECK_EDITABLE: 'edit.checkEditable',
    EDIT_REQUEST_EDIT: 'edit.requestEdit',
    CHAT_CLASSIFY_INTENT: 'chat.classifyIntent',
    CHAT_COPY_NAME: 'chat.copyName',
    FILE_INFO: 'file.info',
    PDF_PAGE_TEXTS: 'pdf.pageTexts',
    PDF_EXTRACT_TEXT: 'pdf.extractText',
    FOLDER_DETECT_INTENT: 'folder.detectIntent',
    FOLDER_CREATE_FILE: 'folder.createFile',
    FOLDER_DELETE_FILE: 'folder.deleteFile',
    FOLDER_RESTORE_FILE: 'folder.restoreFile',
    FOLDER_RENAME_FILE: 'folder.renameFile',
    DOCSET_RESOLVE: 'docset.resolve',
    DOCSET_RUN: 'docset.run',
    PAYROLL_IS_REQUEST: 'payroll.isRequest',
    PAYROLL_RUN: 'payroll.run',
    CREATE_DETECT: 'create.detect',
    CREATE_DEFAULT_FOLDER: 'create.defaultFolder',
    CREATE_CHECK_TARGET: 'create.checkTarget',
    CREATE_REMEMBER_FOLDER: 'create.rememberFolder',
    CREATE_GENERATE: 'create.generate',
    CREATE_SAVE_PARTIAL: 'create.savePartial',
    CREATE_MOVE_GENERATED: 'create.moveGenerated',
  },

  // Open-file types whose chat messages go through the edit flow
  // (`edit.requestEdit`) instead of plain chat — main_window.py's
  // `_on_message` ("word", "excel", "ppt", "image").
  EDITABLE_TYPES: ['word', 'excel', 'ppt', 'image'],

  // Quick-action chips above the chat input, per open file type (`none` =
  // no file) — mirrors docai/app/constants.py's CONTEXT_CHIPS.
  // Labels are user-facing, so they live in strings.js (Chat.CONTEXT_CHIPS).
  CONTEXT_CHIPS: window.DOCAI_STRINGS.Chat.CONTEXT_CHIPS,

  // "Typed out" reveal of AI replies (main_window.py's _start_stream /
  // _stream_tick: 6 characters every 16 ms).
  TYPE_OUT_CHARS_PER_TICK: 6,
  TYPE_OUT_INTERVAL_MS: 16,

  // Create-new-document flow (docai/app/constants.py CREATE_TYPE_OPTIONS /
  // CREATE_EXT / CREATE_TITLE keys) — labels/titles live in strings.js.
  CREATE_TYPES: ['word', 'excel', 'ppt'],
  CREATE_EXT: { word: '.docx', excel: '.xlsx', ppt: '.pptx' },
  // Mirrors docai/modules/common/filenames.py's FORBIDDEN_FILENAME_CHARS.
  FORBIDDEN_FILENAME_RE: /[:/\\*?"<>|]/g,

  // Text export of a PDF (preview's "Trích xuất văn bản").
  TEXT_FILE_FILTERS: [{ name: window.DOCAI_STRINGS.FileFilters.TEXT, extensions: ['txt'] }],

  // Page the window navigates back to after logging out from the Settings
  // dialog (main_window.py's _handle_logout -> bootstrap.restart_to_login).
  SPLASH_PAGE: 'splash.html',

  // Settings dialog's "Doanh nghiep" tab — config.json `business` keys, in
  // display order (docai/app/ui/modals.py's SettingsDialog._build_business_tab).
  BUSINESS_FIELDS: ['company_name', 'tax_code', 'address', 'representative'],

  // How many of the most-recently-opened files `app.js`'s pushRecent/
  // removeRecent keep in `config.recent_files`.
  RECENT_FILES_LIMIT: 10,

  // account.me/chat.send's `plan` field — named once instead of comparing
  // against the raw string at every call site (state.js's planLabel()).
  PLAN: { PRO: 'pro', FREE: 'free' },

  // How long components/toast.js's cache-usage banner stays visible before
  // auto-hiding.
  TOAST_AUTO_HIDE_MS: 4000,

  // Splash screen's backend-readiness poll (views/splash.js).
  BACKEND_POLL_MAX_ATTEMPTS: 20,
  BACKEND_POLL_DELAY_MS: 250,

  // How far outside the viewport (in px) the preview panel's
  // IntersectionObserver starts loading a page's image.
  PREVIEW_PRELOAD_MARGIN_PX: 400,

  // File-type keys shared with Python (docai/app/constants.py's EXT_MAP
  // values) — compare against these instead of raw 'pdf'/'image' literals.
  FILE_TYPES: { WORD: 'word', EXCEL: 'excel', PPT: 'ppt', PDF: 'pdf', IMAGE: 'image' },
  // Fallback when a file's type is unknown (main_window.py's _open_convert
  // `self.current_type or "pdf"`).
  DEFAULT_FILE_TYPE: 'pdf',

  // Mirrors docai/app/constants.py EXT_MAP — keep in sync if the Python side changes.
  EXT_MAP: {
    '.docx': 'word', '.doc': 'word',
    '.xlsx': 'excel', '.xls': 'excel',
    '.pptx': 'ppt', '.ppt': 'ppt',
    '.pdf': 'pdf',
    '.png': 'image', '.jpg': 'image', '.jpeg': 'image',
    '.bmp': 'image', '.gif': 'image', '.webp': 'image',
  },
  FILE_BADGE: { word: 'DOC', excel: 'XLS', ppt: 'PPT', pdf: 'PDF', image: 'IMG' },

  // Folder mode (docai/app/constants.py's FOLDER_BADGE) also recognizes XML
  // (e-invoices) — files `folder.scan` returns already carry a resolved
  // `extType`, so only the display badge/accent mapping is needed here.
  FOLDER_BADGE: { word: 'DOC', excel: 'XLS', ppt: 'PPT', pdf: 'PDF', image: 'IMG', xml: 'XML' },
  // Filter display names come from strings.js (loaded first) so no
  // user-facing text is typed inline here.
  OPEN_DIALOG_FILTERS: [
    { name: window.DOCAI_STRINGS.FileFilters.DOCUMENTS, extensions: ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'pdf', ...DOCAI_IMAGE_EXTENSIONS] },
    { name: 'Word', extensions: ['docx', 'doc'] },
    { name: 'Excel', extensions: ['xlsx', 'xls'] },
    { name: 'PowerPoint', extensions: ['pptx', 'ppt'] },
    { name: 'PDF', extensions: ['pdf'] },
    { name: window.DOCAI_STRINGS.FileFilters.IMAGES, extensions: DOCAI_IMAGE_EXTENSIONS },
  ],

  // Convert dialog's "+ add more images" picker (modals.py's
  // ConvertDialog._pick_extra_images / strings.py's IMAGE_FILTER).
  CONVERT_EXTRA_IMAGE_FILTERS: [
    { name: window.DOCAI_STRINGS.FileFilters.IMAGES, extensions: DOCAI_IMAGE_EXTENSIONS },
  ],

  // `js/save-output.js`'s native "Save file" dialog — mirrors
  // `docai/app/ui/save_output.py`'s `_FILTER_BY_EXT` (one filter matching the
  // staged file's own extension, falling back to "all files" for anything
  // else), keyed by extension the way that dict is.
  SAVE_DIALOG_FILTERS: {
    '.docx': [{ name: 'Word', extensions: ['docx'] }],
    '.xlsx': [{ name: 'Excel', extensions: ['xlsx'] }],
    '.pdf': [{ name: 'PDF', extensions: ['pdf'] }],
    '.pptx': [{ name: 'PowerPoint', extensions: ['pptx'] }],
  },
  SAVE_DIALOG_FILTER_ALL: [{ name: window.DOCAI_STRINGS.FileFilters.ALL_FILES, extensions: ['*'] }],

  fileTypeFor(filePath) {
    window.docaiLog.debug('DOCAI_CONSTANTS.fileTypeFor()', { filePath });
    const idx = filePath.lastIndexOf('.');
    if (idx === -1) return null;
    return window.DOCAI_CONSTANTS.EXT_MAP[filePath.slice(idx).toLowerCase()] || null;
  },

  baseName(filePath) {
    window.docaiLog.debug('DOCAI_CONSTANTS.baseName()', { filePath });
    return filePath.split(/[\\/]/).pop();
  },

  extOf(filePath) {
    window.docaiLog.debug('DOCAI_CONSTANTS.extOf()', { filePath });
    const idx = filePath.lastIndexOf('.');
    return idx === -1 ? '' : filePath.slice(idx).toLowerCase();
  },
};

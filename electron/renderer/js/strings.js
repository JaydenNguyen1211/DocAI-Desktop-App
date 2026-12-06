// User-facing strings shown in the renderer — centralized for the same
// reason as `docai/strings.py`: one place to review wording/typos, or add
// i18n later, instead of hunting through every component file. Organized
// per component/file, matching the Python side's per-module classes.
//
// Only user-facing text (labels, placeholders, tooltips, status/error
// messages) belongs here — not CSS class names, IPC/RPC method names, or
// static markup in index.html/splash.html (see `constants.js` for those).
// Main-process dialog strings live separately in `electron/main/strings.js`
// (CommonJS vs. this file's browser-global, loaded-via-<script> style).
window.DOCAI_STRINGS = {
  App: {
    APP_NAME: 'Mazentas AI Workspace',
    FORMAT_UNSUPPORTED: 'Định dạng file không được hỗ trợ.',
    PENDING_REPLY: 'Đang trả lời…',
    openedFile(name) {
      return `Đã mở «${name}». Bạn có thể hỏi hoặc yêu cầu chỉnh sửa.`;
    },
    folderOpened(name, count) {
      return `Đã mở thư mục «${name}» — ${count} file`;
    },
    // main_window.py's _on_converted (strings.py MainWindow.CONVERT_DONE /
    // EXPORTED_IMAGES).
    convertDone(name) {
      return `✓ Chuyển đổi định dạng hoàn tất — «${name}»`;
    },
    exportedImages(count, name) {
      return `✓ Đã xuất ${count} ảnh vào thư mục «${name}»`;
    },

    // ── Ported from docai/strings.py's MainWindow class (main_window.py) ──
    attachedFile(name) { return `Đã đính kèm «${name}»`; },
    attachedToContext(name) { return `Đã đính kèm «${name}» vào ngữ cảnh`; },
    fileNotFound(path) { return `File không tồn tại:\n${path}`; },
    systemError(message) { return `⚠ ${message}`; },
    PROCESSING: 'Đang xử lý…',
    NO_REPLY_CONTENT: '(Không có nội dung trả về)',
    NO_ANALYSIS_CONTENT: '(Không có nội dung phân tích)',
    FILE_UPDATED: 'Đã cập nhật file.',
    editNote(name, note) { return `✓ «${name}» — ${note}`; },
    STAGED_FILE_NOTE: 'Bấm để xem trước & lưu',
    overwritten(name) { return `✓ Đã ghi đè thay đổi lên «${name}»`; },
    COPY_KEPT_ORIGINAL: '✓ Đã lưu bản sao, giữ nguyên file gốc',
    mockFileResult(name) {
      return `«${name}»\n\nFile kết quả sẽ được tạo thật khi tích hợp backend AI.`;
    },
    savedContinue(name) { return `✓ Đã lưu «${name}» — bạn có thể tiếp tục ra lệnh trên file này`; },

    // PDF text export (preview's "Trích xuất văn bản").
    SAVE_EXTRACTED_TITLE: 'Lưu văn bản đã trích xuất',
    extractFailed(error) { return `⚠ Không trích xuất được văn bản: ${error}`; },
    extractedToFile(name) { return `✓ Đã trích xuất văn bản vào «${name}»`; },

    // Payroll on an open Excel timesheet.
    CALCULATING_PAYROLL: 'Đang tính lương…',
    payrollSummary({ count, totalNet, totalNldInsurance, totalDnCost, ratesVersion }) {
      const fmt = (n) => Math.round(n).toLocaleString('en-US');
      return `Đã tính lương cho ${count} nhân viên.\n\n`
        + `· Tổng lương thực nhận (Net): ${fmt(totalNet)} đ\n`
        + `· Tổng BHXH/BHYT/BHTN người lao động trích: ${fmt(totalNldInsurance)} đ\n`
        + `· Tổng chi phí doanh nghiệp (lương + bảo hiểm DN đóng): ${fmt(totalDnCost)} đ\n\n`
        + 'Bấm vào file bên dưới để xem trước & lưu — sheet «Chi phí DN» có chi tiết '
        + 'phần doanh nghiệp phải đóng.\n\n'
        + `⚠ Số liệu tính theo mức BHXH/BHYT/BHTN/thuế TNCN «${ratesVersion}» — `
        + 'nhờ kế toán đối chiếu lại trước khi dùng chính thức.';
    },

    // Folder-mode file operations.
    CLARIFY: {
      create: 'Bạn muốn tạo file loại gì (Word/Excel/PowerPoint) và tên là gì? '
        + 'VD: Tạo file Excel mới tên "BaoCao.xlsx"',
      delete: 'Chưa rõ bạn muốn xóa file nào — hãy nêu rõ tên file (có thể để trong ngoặc kép).',
      rename: 'Chưa rõ file cần đổi tên hoặc tên mới — VD: Đổi tên "A.docx" thành "B.docx"',
      open: 'Chưa rõ bạn muốn mở file nào trong thư mục — hãy nêu rõ tên file.',
    },
    CLARIFY_GENERIC: 'Bạn nói rõ hơn giúp mình nhé.',
    createdFile(name) { return `✓ Đã tạo «${name}» trong thư mục`; },
    JUST_CREATED_NOTE: 'Vừa tạo',
    deletedFile(name) { return `✓ Đã xóa «${name}» khỏi thư mục`; },
    UNDO: 'Hoàn tác',
    restoredFile(name) { return `✓ Đã khôi phục «${name}»`; },
    renamedFile(name) { return `✓ Đã đổi tên thành «${name}» — nội dung giữ nguyên`; },
    SUGGESTIONS_IN_CONTEXT: 'File trong ngữ cảnh:',

    // Create a new document via chat (7.1–7.6, EC4–EC6).
    AMBIGUOUS_CREATE_QUESTION: 'Bạn cho mình biết thêm để soạn đúng ý nhé:\n'
      + '· Nội dung cụ thể là gì? (vd: doanh thu, hợp đồng, giới thiệu…)\n'
      + '· Dạng văn bản (Word), bảng biểu (Excel) hay trình bày (PowerPoint)?',
    AMBIGUOUS_CREATE_CHIPS: ['Báo cáo doanh thu · Excel', 'Báo cáo tiến độ · Word'],
    quotaExceeded(limit) { return `Bạn đã dùng hết ${limit} tác vụ AI miễn phí tháng này`; },
    QUOTA_HINT: 'Nâng cấp Pro để tiếp tục tạo file ngay, hoặc chờ tới kỳ làm mới.',
    ASK_FORMAT: 'Mình sẽ tạo giúp bạn. Xuất ra định dạng nào?',
    GENERATING_PLAIN: 'Đang soạn…',
    generating(name) { return `Đang soạn «${name}»…`; },
    generatingPage(label, page, total) { return `Đang soạn ${label} (${page}/${total})…`; },
    GEN_DONE: 'Đã tạo xong. Bạn xem trước rồi lưu, hoặc bảo mình chỉnh tiếp.',
    genFailedPreview(message) { return `Tạo file thất bại:\n${message}`; },
    CANNOT_SAVE_PARTIAL_EXCEL: '⚠ Chưa thể lưu một phần cho file Excel.',
    savePartialFailed(error) { return `⚠ Không lưu được phần đã có: ${error}`; },
    partialSaved(count) { return `Đã lưu tạm ${count} phần đã soạn được. Bạn xem trước rồi lưu.`; },
    saveFileType(fileType) {
      const label = { word: 'Word', excel: 'Excel', ppt: 'PowerPoint' }[fileType] || '';
      return `Lưu file ${label}`;
    },
    saveFailed(error) { return `⚠ Không lưu được file: ${error}`; },
    savedAndReady(name, dir) { return `✓ Đã lưu «${name}» vào ${dir}. Bạn muốn chỉnh gì tiếp không?`; },
  },

  // components/chat-panel.js — docai/app/ui/chat.py (strings.py's Chat).
  Chat: {
    HEADER: 'Chat AI',
    ATTACH_TOOLTIP: 'Đính kèm file',
    SEND_TOOLTIP: 'Gửi',
    STREAM_PLACEHOLDER: '…',
    // Quick-action chips above the chat input, per open file type (`none` =
    // no file) — docai/app/constants.py's CONTEXT_CHIPS. Keyed/consumed via
    // constants.js's CONTEXT_CHIPS.
    CONTEXT_CHIPS: {
      word: ['Tóm tắt', 'Soạn công văn', 'Chuyển sang PDF'],
      excel: ['Tính lương', 'Tạo bảng kê thuế', 'Chuyển sang PDF'],
      ppt: ['Tóm tắt', 'Chuyển sang PDF'],
      pdf: ['Tóm tắt', 'Trích xuất dữ liệu', 'Chuyển sang Word'],
      image: ['Trích xuất dữ liệu', 'Chuyển sang PDF'],
      none: ['Tóm tắt', 'Soạn công văn', 'Tính lương'],
    },
  },

  // components/overwrite-dialog.js — modals.py's OverwriteDialog, laid out
  // per the design's 11.4 "Xác nhận ghi đè" (project/DocAI UI v4 -
  // Electron.dc.html): "Ghi đè <file>?" + secondary/primary buttons.
  Overwrite: {
    title(name) { return `Ghi đè «${name}»?`; },
    message(name) { return `Bạn có muốn lưu một bản sao trước khi AI ghi đè lên «${name}» không?`; },
    SAVE_COPY: 'Lưu bản mới',
    OVERWRITE: 'Ghi đè',
    CLOSE: 'Đóng',
  },

  // components/new-document-dialog.js — modals.py's NewDocumentDialog.
  NewDocument: {
    TITLES: { word: 'Tạo văn bản mới', excel: 'Tạo bảng tính mới', ppt: 'Tạo bản trình bày mới' },
    DEFAULT_TITLE: 'Tạo tài liệu mới',
    CLOSE: 'Đóng',
    FILE_NAME_LABEL: 'Tên file',
    NAME_EMPTY: 'Tên file không được để trống',
    nameForbidden(chars) { return `Tên file không được chứa ${chars}`; },
    SAVE_LOCATION_LABEL: 'Lưu vào',
    CHANGE: 'Đổi…',
    OPEN_AFTER_CREATE: 'Mở file để làm việc ngay sau khi tạo',
    DUPLICATE_WARNING: '⚠ Đã tồn tại file cùng tên trong thư mục này',
    OVERWRITE_OLD: 'Ghi đè file cũ',
    renameTo(name) { return `Đổi tên thành ${name}`; },
    CANCEL: 'Hủy',
    CREATE_FILE: 'Tạo file',
    PATH_ERROR_TITLE: 'Không thể lưu vào thư mục này',
    pathErrorMessage(dir) { return `${dir} không còn kết nối, hoặc ứng dụng không có quyền ghi vào đây.`; },
    CHOOSE_OTHER_LOCATION: 'Chọn nơi lưu khác',
    RETRY: 'Thử lại',
  },

  // components/doc-creation-cards.js — doc_creation_widgets.py
  // (strings.py's DocCreation).
  DocCreation: {
    TYPE_LABELS: { word: 'Word', excel: 'Excel', ppt: 'PowerPoint' },
    confirm(label, pageCount) {
      return pageCount ? `Tạo ${label} (${pageCount} trang)` : `Tạo ${label}`;
    },
    UPGRADE_PRO: 'Nâng cấp Pro',
    LATER: 'Để sau',
    GEN_FAILED_TITLE: 'Tạo file thất bại',
    genProgress(done, total) { return `trang ${done}/${total}`; },
    RETRY: 'Thử lại',
    savePartial(done) { return `Lưu ${done} trang đã có`; },
  },

  Common: {
    REMOVE_FROM_LIST: 'Xóa khỏi danh sách',
    INPUT_PLACEHOLDER: 'Gõ yêu cầu bằng tiếng Việt…',
    SEND_GLYPH: '→',
    LOADING: 'Đang tải…',
    errorPrefix(message) {
      return `Lỗi: ${message}`;
    },
  },

  Sidebar: {
    TAB_FILE: 'Tệp',
    TAB_FOLDER: 'Thư mục',
    NEW_CHAT: 'Trò chuyện mới',
    RECENT_LABEL: 'GẦN ĐÂY',
    RECENT_EMPTY: 'Chưa có cuộc nào',
    OPEN_FOLDER_BTN: 'Mở thư mục làm việc',
    FOLDER_EMPTY_HINT: 'Chưa mở thư mục nào.\nMở một thư mục rồi nói chuyện với AI về các file trong đó.',
    SCANNING: 'Đang quét thư mục…',
    CHANGE: 'Đổi',
    FILTER_ALL: 'Tất cả',
    PLAN_HINT: 'tác vụ AI còn lại tháng này',
    planLabel(plan) {
      return `Gói ${plan}`;
    },
    folderFileCount(count) {
      return `${count} file`;
    },
  },

  EmptyState: {
    SUBTITLE: 'Trợ lý AI xử lý tài liệu văn phòng',
    ATTACH_TITLE: 'Mở file',
    INPUT_PLACEHOLDER: 'Gõ yêu cầu hoặc kéo thả file vào đây…',
    CHIPS: [
      'Tóm tắt hợp đồng dài',
      'Trích xuất hóa đơn → Excel',
      'Tính lương + BHXH',
      'Soạn công văn hành chính',
    ],
  },

  Preview: {
    CONVERT: 'Chuyển đổi định dạng',
    // preview.py's header buttons / PDF search bar / footer.
    OPEN_FOLDER: 'Mở thư mục',
    openWith(fileType) {
      const label = { word: 'Word', excel: 'Excel', ppt: 'PowerPoint', pdf: 'PDF', image: 'ảnh' }[fileType] || 'ứng dụng';
      return `Mở bằng ${label}`;
    },
    EXTRACT_TEXT: 'Trích xuất văn bản',
    SEARCH_PLACEHOLDER: 'Tìm từ khóa trong PDF…',
    SEARCH_PREV: 'Kết quả trước',
    SEARCH_NEXT: 'Kết quả sau',
    NOT_FOUND: 'Không tìm thấy',
    searchResult(page, pos, total) { return `Trang ${page} (${pos}/${total})`; },
    FOOTER: 'Xem trước tài liệu — giữ nguyên format',
    NO_PAGES: 'Không có trang nào.',
    PAGE_PLACEHOLDER: '…',
    openFailed(message) {
      return `Không thể mở xem trước: ${message}`;
    },
    pageLoadFailed(pageNumber, message) {
      return `Lỗi tải trang ${pageNumber}: ${message}`;
    },
  },

  Splash: {
    STARTING: 'Đang khởi động…',
    BACKEND_UNREACHABLE: 'Không thể kết nối tới tiến trình xử lý.',

    // Login/signup form (docai/app/ui/splash.py's SplashWindow) and the
    // Office-engine detection status line shown underneath it.
    // Document/window title is composed from App.APP_NAME + LOGIN below
    // (views/splash.js) rather than duplicating the app name here.
    // Per-mode card subtitle — cosmetic copy from the design
    // (project/DocAI UI v4 - Electron.dc.html's E1 login/signup cards),
    // not present in docai/strings.py since splash.py's window header never
    // changed text between modes.
    LOGIN_SUB: 'Chào mừng bạn quay lại.',
    SIGNUP_SUB: 'Một tài khoản cho một người dùng.',
    EMAIL_LABEL: 'Email',
    EMAIL_PLACEHOLDER: 'ban@congty.vn',
    PASSWORD_LABEL: 'Mật khẩu',
    PASSWORD_PLACEHOLDER: 'Tối thiểu 6 ký tự',
    LOGIN: 'Đăng nhập',
    SIGNUP: 'Đăng ký',
    NO_ACCOUNT_HINT: 'Chưa có tài khoản?',
    HAS_ACCOUNT_HINT: 'Đã có tài khoản?',
    CHECKING_OFFICE: 'Đang kiểm tra phần mềm Office…',
    LOGGING_IN: 'Đang đăng nhập…',
    SIGNING_UP: 'Đang đăng ký…',
    SERVER_NOT_CONFIGURED:
      'Chưa cấu hình server: điền FIREBASE_API_KEY và API_BASE_URL '
      + 'trong server_config.py (hoặc config.json).',
    INVALID_EMAIL: 'Email không hợp lệ.',
    PASSWORD_TOO_SHORT: 'Mật khẩu cần tối thiểu 6 ký tự.',
  },

  // Native open/save dialog filter names (constants.js's *_FILTERS).
  FileFilters: {
    DOCUMENTS: 'Tài liệu',
    IMAGES: 'Ảnh',
    ALL_FILES: 'Tất cả file',
    TEXT: 'Văn bản',
  },

  Topbar: {
    SETTINGS_TOOLTIP: 'Cài đặt',
  },

  // components/settings-dialog.js — docai/app/ui/modals.py's SettingsDialog
  // (docai/strings.py's SettingsDialog class).
  Settings: {
    TITLE: 'Cài đặt & tài khoản',
    CLOSE: 'Đóng',
    TAB_ACCOUNT: 'Tài khoản',
    TAB_BUSINESS: 'Doanh nghiệp',
    TAB_LIMITS: 'Giới hạn',
    SAVE: 'Lưu thay đổi',
    FOOTNOTE: '* Thông tin doanh nghiệp dùng để AI tự điền khi soạn văn bản hành chính',
    FIELD_ACCOUNT: 'Tài khoản',
    FIELD_PLAN: 'Gói hiện tại',
    FIELD_QUOTA: 'Quota còn lại',
    LOADING: 'Đang tải…',
    LOGOUT: 'Đăng xuất',
    PLAN_PRO: 'Pro',
    PLAN_FREE: 'Free',
    EMPTY_VALUE: '—',
    BUSINESS_LABELS: {
      company_name: 'Tên doanh nghiệp',
      tax_code: 'Mã số thuế (MST)',
      address: 'Địa chỉ',
      representative: 'Người đại diện',
    },
    LIMITS_PLACEHOLDER: 'Chi tiết quota theo gói sẽ có ở Phase 2.',
    quotaValue(remaining, limit) {
      return `${remaining} / ${limit} lượt`;
    },
  },

  // components/convert-dialog.js — docai/app/ui/modals.py's ConvertDialog.
  Convert: {
    TITLE: 'Chuyển đổi định dạng',
    CLOSE: 'Đóng',
    TARGET_FORMAT_LABEL: 'Định dạng đích',
    NO_EXTRA_IMAGES: 'Chưa chọn thêm ảnh nào',
    ADD_EXTRA_IMAGE: '+ Thêm ảnh khác…',
    CANCEL: 'Hủy',
    CONVERT: 'Chuyển đổi',
    CONVERTING: 'Đang chuyển đổi…',
    extraImagesAdded(count) {
      return `Đã chọn thêm ${count} ảnh (gộp theo thứ tự)`;
    },
    error(message) {
      return `⚠ ${message}`;
    },
  },

  // `js/save-output.js`'s native "Save file" dialog, replacing
  // `docai/app/ui/save_output.py`'s `save_staged_file` (there's no dedicated
  // design screen for this step — it's the OS's standard save dialog, same
  // as the Python version).
  SaveOutput: {
    DIALOG_TITLE: 'Lưu file',
  },

  Toast: {
    CACHE_HIT: 'Cache HIT',
    CACHE_NEW: 'Cache mới ghi',
    CACHE_NONE: 'Không dùng cache',
    usage(headline, read, created, fresh) {
      const fmt = (n) => n.toLocaleString('vi-VN');
      return `${headline} — đọc: ${fmt(read)} · ghi: ${fmt(created)} · mới: ${fmt(fresh)} token`;
    },
  },
};

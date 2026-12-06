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

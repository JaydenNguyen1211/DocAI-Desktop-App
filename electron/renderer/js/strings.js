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

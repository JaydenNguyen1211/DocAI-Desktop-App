// User-facing strings shown by the main process (native dialog boxes) —
// centralized for the same reason as `docai/strings.py`: one place to
// review wording/typos, or add i18n later, instead of hunting through
// every file. Split from `electron/renderer/js/strings.js` only because
// `main/*.js` is CommonJS and the renderer scripts are loaded as browser
// globals (different module systems); the convention — one owner per
// string — is the same on both sides.
const { APP_TITLE } = require('./constants');

const MainProcess = {
  APP_TITLE,
  BACKEND_CRASHED_FATAL:
    'Mất kết nối với tiến trình xử lý và không thể khởi động lại. Vui lòng mở lại ứng dụng.',
  backendRestartFailed(message) {
    return `Không thể khởi động lại tiến trình xử lý: ${message}`;
  },
  backendStartFailed(message) {
    return `Không thể khởi động tiến trình xử lý: ${message}`;
  },
};

module.exports = { MainProcess };

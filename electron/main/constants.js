// Named constants for the Electron main process — no bare numbers/timeouts
// inline in `main.js`/`python-bridge.js`, same spirit as centralizing
// literals on the Python side (see `docai/app/constants.py`).
module.exports = {
  APP_TITLE: 'Mazentas AI Workspace',

  WINDOW_WIDTH: 1360,
  WINDOW_HEIGHT: 860,
  WINDOW_MIN_WIDTH: 1000,
  WINDOW_MIN_HEIGHT: 640,
  WINDOW_BACKGROUND_COLOR: '#EEF0F5',

  // Python backend process.
  PYTHON_BIN: 'python',
  // How long `PythonBridge.shutdown()` waits for a clean exit before it
  // force-kills the process.
  BRIDGE_SHUTDOWN_TIMEOUT_MS: 2000,

  // Mirrors `docai/app/constants.py`'s STAGING_DIR_NAME — the Electron log
  // files live next to the Python app's `config.json`/`docai.log`.
  STAGING_DIR_NAME: 'MazentasAIWorkspace',
};

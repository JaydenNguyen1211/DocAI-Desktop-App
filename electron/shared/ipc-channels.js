// IPC channel names shared between `electron/preload/preload.js` (the
// renderer-facing bridge) and the main-process handlers that register them
// (`electron/main/ipc-handlers.js`, `electron/main/native.js`,
// `electron/main/logger.js`). Defined once so renaming a channel can't
// silently desync the `ipcRenderer.invoke`/`ipcMain.handle` pair — mirrors
// why `docai/strings.py`/`docai/app/constants.py` centralize repeated
// literals on the Python side.
//
// This file is required with plain CommonJS by both `preload.js` (which
// runs in a Node-enabled preload context) and `main/*.js` — it is NOT
// loaded into the renderer's browser-global scripts (see
// `electron/renderer/js/constants.js` for renderer-only literals like RPC
// *method* names, which travel over the single `rpc` channel below and
// aren't channels themselves).
const CHANNELS = {
  RPC: 'rpc',
  NATIVE_OPEN_FILE: 'native.openFile',
  NATIVE_OPEN_FILES: 'native.openFiles',
  NATIVE_OPEN_DIRECTORY: 'native.openDirectory',
  NATIVE_SAVE_FILE: 'native.saveFile',
  NATIVE_OPEN_PATH: 'native.openPath',
  NATIVE_SHOW_ITEM_IN_FOLDER: 'native.showItemInFolder',
  RENDERER_LOG: 'renderer.log',
};

module.exports = { CHANNELS };

const { contextBridge, ipcRenderer } = require('electron');

// Can't `require('../shared/ipc-channels')` here: Electron's preload
// scripts run sandboxed by default (no access to the project's own files
// via Node's module resolution — only `electron` and a few builtins are
// available), so this duplicates that file's channel-name strings rather
// than importing them. Keep the two in sync by hand; `electron/main/*.js`
// (not sandboxed) imports the shared file directly.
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

contextBridge.exposeInMainWorld('docai', {
  rpc: (method, params) => ipcRenderer.invoke(CHANNELS.RPC, method, params),

  openFile: (options) => ipcRenderer.invoke(CHANNELS.NATIVE_OPEN_FILE, options),
  openFiles: (options) => ipcRenderer.invoke(CHANNELS.NATIVE_OPEN_FILES, options),
  openDirectory: () => ipcRenderer.invoke(CHANNELS.NATIVE_OPEN_DIRECTORY),
  saveFile: (options) => ipcRenderer.invoke(CHANNELS.NATIVE_SAVE_FILE, options),
  openPath: (targetPath) => ipcRenderer.invoke(CHANNELS.NATIVE_OPEN_PATH, targetPath),
  showItemInFolder: (targetPath) => ipcRenderer.invoke(CHANNELS.NATIVE_SHOW_ITEM_IN_FOLDER, targetPath),

  // Renderer code can't write log files directly — forward to the
  // main-process logger (`electron/main/logger.js`) instead of scattering
  // `console.log` in the renderer. Fire-and-forget (`send`, not
  // `invoke`): logging must never block the caller or fail the UI.
  log: (level, message, meta) => ipcRenderer.send(CHANNELS.RENDERER_LOG, { level, message, meta }),

  // `C:\foo\bar.png` -> `file:///C:/foo/bar.png` (Windows paths need the
  // extra leading slash before the drive letter; POSIX paths already start
  // with one, so only two more are added).
  toFileUrl: (absPath) => `file:///${absPath.replace(/\\/g, '/').replace(/^\/+/, '')}`,
});

const { contextBridge, ipcRenderer, webUtils } = require('electron');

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
  // `ipcRenderer.invoke` rejects with "Error invoking remote method 'rpc':
  // Error: <message>" — strip that transport prefix so UI error states show
  // only the Python backend's own message (e.g. the Convert dialog's ⚠ line).
  rpc: (method, params) => ipcRenderer.invoke(CHANNELS.RPC, method, params).catch((err) => {
    throw new Error(String((err && err.message) || err)
      .replace(/^Error invoking remote method '[^']*': (?:Error: )?/, ''));
  }),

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

  // Absolute path of a File dropped onto the window. Electron 32+ removed
  // `File.path`; `webUtils.getPathForFile` is its replacement and is only
  // reachable from the preload (main_window.py's dropEvent equivalent).
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || null;
    } catch (err) {
      ipcRenderer.send(CHANNELS.RENDERER_LOG, {
        level: 'warn',
        message: 'preload.pathForFile failed',
        meta: { message: err && err.message },
      });
      return null;
    }
  },

  // `C:\foo\bar.png` -> `file:///C:/foo/bar.png` (Windows paths need the
  // extra leading slash before the drive letter; POSIX paths already start
  // with one, so only two more are added).
  toFileUrl: (absPath) => `file:///${absPath.replace(/\\/g, '/').replace(/^\/+/, '')}`,
});

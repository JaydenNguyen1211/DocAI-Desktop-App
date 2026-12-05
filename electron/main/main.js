const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { PythonBridge } = require('./python-bridge');
const { registerRpcHandler } = require('./ipc-handlers');
const { registerNativeHandlers } = require('./native');
const { getLogger, registerRendererLogHandler } = require('./logger');
const {
  APP_TITLE, WINDOW_WIDTH, WINDOW_HEIGHT, WINDOW_MIN_WIDTH, WINDOW_MIN_HEIGHT,
  WINDOW_BACKGROUND_COLOR, PYTHON_BIN,
} = require('./constants');
const { MainProcess: Strings } = require('./strings');

const logger = getLogger('main');

const PROJECT_ROOT = path.join(__dirname, '..', '..');

let mainWindow = null;
let bridge = null;
let crashRetried = false;

function createWindow() {
  logger.debug('createWindow()');
  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    title: APP_TITLE,
    backgroundColor: WINDOW_BACKGROUND_COLOR,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'splash.html'));
  mainWindow.on('closed', () => {
    logger.debug('mainWindow closed');
    mainWindow = null;
  });
  mainWindow.webContents.on('console-message', (_event, _level, message) => {
    logger.debug('[renderer console]', { message });
  });
}

async function startBridge() {
  logger.info('startBridge()');
  bridge = new PythonBridge({ projectRoot: PROJECT_ROOT, pythonBin: PYTHON_BIN });
  bridge.onCrash = async ({ code, signal }) => {
    logger.error('Python backend exited unexpectedly', { code, signal });
    if (crashRetried) {
      dialog.showErrorBox(APP_TITLE, Strings.BACKEND_CRASHED_FATAL);
      return;
    }
    crashRetried = true;
    try {
      await startBridge();
    } catch (err) {
      logger.error('Failed to restart Python backend after crash', { message: err.message });
      dialog.showErrorBox(APP_TITLE, Strings.backendRestartFailed(err.message));
    }
  };
  await bridge.start();
  return bridge;
}

app.whenReady().then(async () => {
  logger.info('app.whenReady');
  registerRendererLogHandler(ipcMain);
  registerNativeHandlers(ipcMain, () => mainWindow);
  try {
    await startBridge();
  } catch (err) {
    logger.error('Failed to start Python backend', { message: err.message });
    dialog.showErrorBox(APP_TITLE, Strings.backendStartFailed(err.message));
  }
  registerRpcHandler(ipcMain, () => bridge);
  createWindow();

  app.on('activate', () => {
    logger.debug('app.activate', { windowCount: BrowserWindow.getAllWindows().length });
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  logger.debug('app.window-all-closed', { platform: process.platform });
  if (process.platform !== 'darwin') app.quit();
});

let quitting = false;
app.on('before-quit', async (event) => {
  if (quitting) return;
  if (bridge && bridge.process) {
    logger.info('app.before-quit — shutting down Python backend');
    quitting = true;
    event.preventDefault();
    await bridge.shutdown();
    app.quit();
  }
});

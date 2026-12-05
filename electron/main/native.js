const { dialog, shell } = require('electron');
const { getLogger } = require('./logger');
const { CHANNELS } = require('../shared/ipc-channels');

const logger = getLogger('native');

function registerNativeHandlers(ipcMain, getWindow) {
  logger.debug('registerNativeHandlers()');

  ipcMain.handle(CHANNELS.NATIVE_OPEN_FILE, async (_event, options = {}) => {
    logger.debug('native.openFile', { filters: options.filters });
    try {
      const result = await dialog.showOpenDialog(getWindow(), {
        properties: ['openFile'],
        filters: options.filters,
      });
      return result.canceled ? null : result.filePaths[0];
    } catch (err) {
      logger.error('native.openFile failed', { message: err.message });
      throw err;
    }
  });

  ipcMain.handle(CHANNELS.NATIVE_OPEN_FILES, async (_event, options = {}) => {
    logger.debug('native.openFiles', { filters: options.filters });
    try {
      const result = await dialog.showOpenDialog(getWindow(), {
        properties: ['openFile', 'multiSelections'],
        filters: options.filters,
      });
      return result.canceled ? [] : result.filePaths;
    } catch (err) {
      logger.error('native.openFiles failed', { message: err.message });
      throw err;
    }
  });

  ipcMain.handle(CHANNELS.NATIVE_OPEN_DIRECTORY, async (_event) => {
    logger.debug('native.openDirectory');
    try {
      const result = await dialog.showOpenDialog(getWindow(), {
        properties: ['openDirectory'],
      });
      return result.canceled ? null : result.filePaths[0];
    } catch (err) {
      logger.error('native.openDirectory failed', { message: err.message });
      throw err;
    }
  });

  ipcMain.handle(CHANNELS.NATIVE_SAVE_FILE, async (_event, options = {}) => {
    logger.debug('native.saveFile', { defaultPath: options.defaultPath });
    try {
      const result = await dialog.showSaveDialog(getWindow(), {
        title: options.title,
        defaultPath: options.defaultPath,
        filters: options.filters,
      });
      return result.canceled ? null : result.filePath;
    } catch (err) {
      logger.error('native.saveFile failed', { message: err.message });
      throw err;
    }
  });

  ipcMain.handle(CHANNELS.NATIVE_OPEN_PATH, (_event, targetPath) => {
    logger.debug('native.openPath', { targetPath });
    return shell.openPath(targetPath);
  });

  ipcMain.handle(CHANNELS.NATIVE_SHOW_ITEM_IN_FOLDER, (_event, targetPath) => {
    logger.debug('native.showItemInFolder', { targetPath });
    shell.showItemInFolder(targetPath);
  });
}

module.exports = { registerNativeHandlers };

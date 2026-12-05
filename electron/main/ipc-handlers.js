const { getLogger } = require('./logger');
const { CHANNELS } = require('../shared/ipc-channels');

const logger = getLogger('ipc-handlers');

function registerRpcHandler(ipcMain, getBridge) {
  logger.debug('registerRpcHandler()');
  ipcMain.handle(CHANNELS.RPC, async (_event, method, params) => {
    logger.debug('rpc call', { method });
    try {
      const result = await getBridge().call(method, params);
      logger.debug('rpc call done', { method });
      return result;
    } catch (err) {
      logger.error('rpc call failed', { method, message: err.message });
      throw err;
    }
  });
}

module.exports = { registerRpcHandler };

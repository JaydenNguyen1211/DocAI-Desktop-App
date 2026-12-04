// Renderer-side logging helper. Renderer code can't write log files
// directly, so every call here is forwarded through `preload.js`'s
// `window.docai.log` bridge into the main-process logger
// (`electron/main/logger.js`) — same centralized-logging convention as
// `docai/logging_config.py` (structured level + message + metadata, never
// full file contents or secrets).
//
// Usage in any renderer file: `window.docaiLog.debug('createSidebar()');`
window.docaiLog = {
  debug(message, meta) { window.docai.log('debug', message, meta); },
  info(message, meta) { window.docai.log('info', message, meta); },
  warn(message, meta) { window.docai.log('warn', message, meta); },
  error(message, meta) { window.docai.log('error', message, meta); },
};

// Centralized logging for the Electron side — mirrors
// `docai/logging_config.py`'s convention (rotating file logs, consistent
// format, a separate error-only file, no secrets) instead of scattering
// `console.log`/`console.error` around `main/*.js`.
//
// Renderer code can't write files directly, so it reaches this module
// through the `renderer.log` IPC channel (see `registerRendererLogHandler`
// below and `electron/preload/preload.js`'s `window.docai.log`).
//
// Log file location: `%APPDATA%/MazentasAIWorkspace/logs/` (Windows) or
// `~/MazentasAIWorkspace/logs` (macOS/Linux) — the same parent directory
// the Python side uses for `docai.log`/`config.json`:
//
//   electron.log        everything from DEBUG up, one file per calendar day
//   electron_error.log  WARN/ERROR only, one file per calendar day
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { STAGING_DIR_NAME } = require('./constants');
const { CHANNELS } = require('../shared/ipc-channels');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const WARN_LEVEL = LEVELS.warn;

// Keys never written to the log files, even nested inside `meta` —
// mirrors `docai.logging_config._SENSITIVE_KEYS`.
const SENSITIVE_KEYS = new Set([
  'password', 'pass', 'pwd', 'token', 'id_token', 'refresh_token',
  'access_token', 'api_key', 'apikey', 'secret', 'authorization',
]);
const META_MAX_LEN = 300;

function logDir() {
  const base = process.env.APPDATA || os.homedir();
  return path.join(base, STAGING_DIR_NAME, 'logs');
}

const LOG_DIR = logDir();
const MAIN_LOG_FILE = path.join(LOG_DIR, 'electron.log');
const ERROR_LOG_FILE = path.join(LOG_DIR, 'electron_error.log');

let dirReady = false;
function ensureDir() {
  if (dirReady) return;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  } catch (err) {
    console.error('[logger] could not create log directory', LOG_DIR, err);
  }
  dirReady = true;
}

function maskMeta(meta) {
  if (meta == null || typeof meta !== 'object') return meta;
  const masked = {};
  for (const [key, value] of Object.entries(meta)) {
    masked[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '***' : value;
  }
  return masked;
}

function safeStringify(meta) {
  if (meta === undefined) return '';
  try {
    const text = JSON.stringify(maskMeta(meta));
    if (text === undefined) return '';
    return text.length > META_MAX_LEN ? `${text.slice(0, META_MAX_LEN)}...(truncated)` : text;
  } catch (err) {
    return '<unserializable meta>';
  }
}

function formatLine(level, name, message, meta) {
  const ts = new Date().toISOString();
  const metaText = safeStringify(meta);
  return `${ts} | ${level.toUpperCase().padEnd(5)} | ${name} | ${message}${metaText ? ` | ${metaText}` : ''}`;
}

function appendLine(file, line) {
  ensureDir();
  try {
    fs.appendFileSync(file, `${line}\n`, 'utf-8');
  } catch (err) {
    console.error('[logger] failed writing log file', file, err);
  }
}

function emit(name, level, message, meta) {
  const line = formatLine(level, name, message, meta);
  appendLine(MAIN_LOG_FILE, line);
  if (LEVELS[level] >= WARN_LEVEL) appendLine(ERROR_LOG_FILE, line);
  const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  consoleFn(`[${name}]`, message, meta !== undefined ? maskMeta(meta) : '');
}

/** Returns a logger scoped to `name` (usually the module name), e.g.
 * `const logger = getLogger('main');`. */
function getLogger(name) {
  return {
    debug: (message, meta) => emit(name, 'debug', message, meta),
    info: (message, meta) => emit(name, 'info', message, meta),
    warn: (message, meta) => emit(name, 'warn', message, meta),
    error: (message, meta) => emit(name, 'error', message, meta),
  };
}

/** Wires the renderer's `window.docai.log(level, message, meta)` bridge
 * (sent over `CHANNELS.RENDERER_LOG`) into this same file-backed logger,
 * tagged as the `renderer` logger so entries are distinguishable from
 * main-process ones in `electron.log`. */
function registerRendererLogHandler(ipcMain) {
  const rendererLogger = getLogger('renderer');
  ipcMain.on(CHANNELS.RENDERER_LOG, (_event, payload = {}) => {
    const { level, message, meta } = payload;
    const fn = rendererLogger[level];
    if (typeof fn === 'function') fn(message, meta);
    else rendererLogger.info(message, meta);
  });
}

module.exports = { getLogger, registerRendererLogHandler, LOG_DIR };

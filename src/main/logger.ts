/**
 * Scoped file logger — `getLogger('main')`, `getLogger('db')`, etc. Adapted
 * from `electron/main/logger.js`'s shape (scoped-logger-per-module, split
 * all-levels/warn+ files, `%APPDATA%`-based path).
 *
 * Narrowed scope versus the old logger, per docs/SPEC.md §10: "Không ghi nội
 * dung file hay tin chat vào log. Log chỉ ghi mã sự kiện và id." That is
 * stricter than the old logger's named-secret-key masking (which only
 * scrubbed keys like `password`/`token` and otherwise logged whatever
 * `message`/`meta` a caller passed, including raw user-facing strings in the
 * old app). This logger's signature only accepts an `code` string plus an
 * optional flat metadata object — callers are structurally nudged toward
 * "event code + ids", not free text — but the key-masking is kept too, as
 * defense-in-depth, not as the only safeguard. Callers must still never pass
 * file contents or chat message bodies in `meta`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_DIR_NAME = 'Mazentas';
const SENSITIVE_KEYS = new Set([
  'password',
  'pass',
  'pwd',
  'token',
  'id_token',
  'refresh_token',
  'access_token',
  'api_key',
  'apikey',
  'secret',
  'authorization',
  'body',
  'content',
  'message',
  'text',
]);
const META_MAX_LEN = 300;

type Level = 'debug' | 'info' | 'warn' | 'error';
const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const WARN_LEVEL = LEVELS.warn;

export interface ScopedLogger {
  debug(code: string, meta?: Record<string, unknown>): void;
  info(code: string, meta?: Record<string, unknown>): void;
  warn(code: string, meta?: Record<string, unknown>): void;
  error(code: string, meta?: Record<string, unknown>): void;
}

function logDir(): string {
  const base = process.env.APPDATA ?? os.homedir();
  return path.join(base, APP_DIR_NAME, 'logs');
}

const LOG_DIR = logDir();
const MAIN_LOG_FILE = path.join(LOG_DIR, 'main.log');
const ERROR_LOG_FILE = path.join(LOG_DIR, 'main_error.log');

let dirReady = false;
function ensureDir(): void {
  if (dirReady) return;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  } catch (err) {
    // eslint-disable-next-line no-console -- last-resort fallback, logger itself is unavailable
    console.error('[logger] could not create log directory', LOG_DIR, err);
  }
  dirReady = true;
}

function maskMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (meta == null) return meta;
  const masked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    masked[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '***' : value;
  }
  return masked;
}

function safeStringify(meta: Record<string, unknown> | undefined): string {
  if (meta === undefined) return '';
  try {
    const text = JSON.stringify(maskMeta(meta));
    if (text === undefined) return '';
    return text.length > META_MAX_LEN ? `${text.slice(0, META_MAX_LEN)}...(truncated)` : text;
  } catch {
    return '<unserializable meta>';
  }
}

function formatLine(level: Level, name: string, code: string, meta?: Record<string, unknown>): string {
  const ts = new Date().toISOString();
  const metaText = safeStringify(meta);
  return `${ts} | ${level.toUpperCase().padEnd(5)} | ${name} | ${code}${metaText ? ` | ${metaText}` : ''}`;
}

function appendLine(file: string, line: string): void {
  ensureDir();
  try {
    fs.appendFileSync(file, `${line}\n`, 'utf-8');
  } catch (err) {
    // eslint-disable-next-line no-console -- last-resort fallback, logger itself is unavailable
    console.error('[logger] failed writing log file', file, err);
  }
}

function emit(name: string, level: Level, code: string, meta?: Record<string, unknown>): void {
  const line = formatLine(level, name, code, meta);
  appendLine(MAIN_LOG_FILE, line);
  if (LEVELS[level] >= WARN_LEVEL) appendLine(ERROR_LOG_FILE, line);
}

export function getLogger(name: string): ScopedLogger {
  return {
    debug: (code, meta) => emit(name, 'debug', code, meta),
    info: (code, meta) => emit(name, 'info', code, meta),
    warn: (code, meta) => emit(name, 'warn', code, meta),
    error: (code, meta) => emit(name, 'error', code, meta),
  };
}

export { LOG_DIR };

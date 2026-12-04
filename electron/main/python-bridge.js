const { spawn } = require('node:child_process');
const readline = require('node:readline');
const { getLogger } = require('./logger');
const { BRIDGE_SHUTDOWN_TIMEOUT_MS } = require('./constants');

const logger = getLogger('python-bridge');

/** Spawns the Python RPC backend (`docai/rpc_server.py`) and speaks the
 * newline-delimited JSON protocol over its stdio. One bridge instance per
 * running backend process; requests are multiplexed by id so a slow call
 * (e.g. chat, up to five minutes) never blocks others in flight. */
class PythonBridge {
  constructor({ projectRoot, pythonBin = 'python' } = {}) {
    this.projectRoot = projectRoot;
    this.pythonBin = pythonBin;
    this.process = null;
    this.pending = new Map();
    this.nextId = 1;
    this.onCrash = null;
  }

  start() {
    logger.info('start()', { projectRoot: this.projectRoot, pythonBin: this.pythonBin });
    // No `-I` (isolated mode): `docai` is a local source package, not pip-
    // installed, so it's only importable via the cwd on sys.path, which `-I`
    // would drop — same reason `main.py`/`run_main.bat` run plain `python`.
    const proc = spawn(this.pythonBin, ['-m', 'docai.rpc_server'], {
      cwd: this.projectRoot,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.process = proc;

    const rl = readline.createInterface({ input: proc.stdout });
    rl.on('line', (line) => this._handleLine(line));

    proc.stderr.on('data', (chunk) => {
      logger.error('[python stderr]', { message: chunk.toString().trim() });
    });

    proc.on('exit', (code, signal) => {
      const wasRequested = this._shuttingDown === true;
      logger.info('process exit', { code, signal, wasRequested });
      this.process = null;
      for (const { reject } of this.pending.values()) {
        reject(new Error('Python backend exited before responding'));
      }
      this.pending.clear();
      if (!wasRequested && typeof this.onCrash === 'function') {
        this.onCrash({ code, signal });
      }
    });

    return new Promise((resolve, reject) => {
      proc.once('spawn', resolve);
      proc.once('error', (err) => {
        logger.error('spawn failed', { message: err.message });
        reject(err);
      });
    });
  }

  _handleLine(line) {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch (err) {
      logger.warn('malformed JSON from backend', { line });
      return;
    }
    const entry = this.pending.get(message.id);
    if (!entry) return;
    this.pending.delete(message.id);
    if (message.error) {
      const err = new Error(message.error.message || 'Backend error');
      err.code = message.error.code;
      logger.warn('backend returned error', { id: message.id, code: err.code, message: err.message });
      entry.reject(err);
    } else {
      entry.resolve(message.result);
    }
  }

  call(method, params = {}) {
    logger.debug('call()', { method });
    if (!this.process) {
      logger.error('call() failed — backend not running', { method });
      return Promise.reject(new Error('Python backend is not running'));
    }
    const id = String(this.nextId++);
    const payload = JSON.stringify({ id, method, params }) + '\n';
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.process.stdin.write(payload, (err) => {
        if (err) {
          logger.error('call() write failed', { method, message: err.message });
          this.pending.delete(id);
          reject(err);
        }
      });
    });
  }

  async shutdown() {
    logger.info('shutdown()');
    if (!this.process) return;
    this._shuttingDown = true;
    this.process.stdin.end();
    const proc = this.process;
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        logger.warn('shutdown() timed out — force killing process');
        proc.kill();
        resolve();
      }, BRIDGE_SHUTDOWN_TIMEOUT_MS);
      proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

module.exports = { PythonBridge };

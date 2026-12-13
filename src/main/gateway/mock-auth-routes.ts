import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';

/**
 * In-memory `/auth/*` behavior for the mock Gateway (docs/SPEC.md §11:
 * "Gateway giả giả lập được từng mã lỗi ở mục 7, mất mạng, ví về 0 và giá
 * đổi" — login/signup/activation/forgot-password are the Phase 2 slice of
 * that). This is dev/test-only state that resets every time
 * `startMockGateway()` is called; it never talks to a real identity
 * provider — see docs/IMPLEMENTATION_PLAN.md's Phase 2 reuse notes for why
 * the old `docai/account/api_client.py`'s direct-to-Firebase approach was
 * NOT ported (SPEC.md §3/§10 route every call through the Gateway, with a
 * CSP that only allows `connect-src` to the Gateway origin — contacting
 * `identitytoolkit.googleapis.com` directly would violate that outright).
 *
 * One seed account exists so manual/e2e runs have something to log into
 * without a signup step first: `sep@congty.vn` / `12345678` (matches the
 * design mockup's placeholder email, frames 1.1–1.9).
 */

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const ACTIVATION_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_CODE_TTL_MS = 10 * 60 * 1000;

interface Account {
  email: string;
  password: string;
  displayName: string;
}

interface PendingSignup {
  email: string;
  password: string;
  displayName: string;
  code: string;
  expiresAt: number;
}

interface PendingReset {
  email: string;
  code: string;
  expiresAt: number;
  verified: boolean;
}

interface LoginAttemptState {
  count: number;
  lockedUntil: number | null;
}

function createState() {
  const accounts = new Map<string, Account>();
  accounts.set('sep@congty.vn', {
    email: 'sep@congty.vn',
    password: '12345678',
    displayName: 'Nguyễn Huy',
  });
  return {
    accounts,
    pendingSignups: new Map<string, PendingSignup>(),
    pendingResets: new Map<string, PendingReset>(),
    loginAttempts: new Map<string, LoginAttemptState>(),
    sessions: new Map<string, string>(), // sessionToken -> email
  };
}

type MockAuthState = ReturnType<typeof createState>;

function genCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function genToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf-8');
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function errorBody(code: string, message: string, extra?: Record<string, unknown>) {
  return { ok: false, error: { code, message, ...extra } };
}

/**
 * Handles one `/auth/*` request if `pathname` matches a known sub-route.
 * Returns `true` if it did (caller should not fall through to its own 404),
 * `false` otherwise.
 */
export async function handleMockAuthRoute(
  state: MockAuthState,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (req.method !== 'POST') return false;

  switch (pathname) {
    case '/auth/login': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      const password = String(body.password ?? '');

      const attempt = state.loginAttempts.get(email) ?? { count: 0, lockedUntil: null };
      if (attempt.lockedUntil && attempt.lockedUntil > Date.now()) {
        sendJson(res, 423, errorBody('account_locked', 'Tài khoản tạm khoá 15 phút do nhập sai nhiều lần.'));
        return true;
      }

      const account = state.accounts.get(email);
      if (!account || account.password !== password) {
        attempt.count += 1;
        const remaining = Math.max(0, MAX_LOGIN_ATTEMPTS - attempt.count);
        if (remaining <= 0) {
          attempt.lockedUntil = Date.now() + LOCKOUT_MS;
          state.loginAttempts.set(email, attempt);
          sendJson(res, 423, errorBody('account_locked', 'Đã khoá 15 phút, vui lòng thử lại sau.'));
          return true;
        }
        state.loginAttempts.set(email, attempt);
        sendJson(
          res,
          401,
          errorBody(
            'invalid_credentials',
            `Email hoặc mật khẩu chưa đúng. Còn ${remaining} lần thử trước khi tạm khoá 15 phút.`,
            { remainingAttempts: remaining },
          ),
        );
        return true;
      }

      state.loginAttempts.delete(email);
      const token = genToken();
      state.sessions.set(token, email);
      sendJson(res, 200, { ok: true, data: { sessionToken: token, email: account.email, displayName: account.displayName } });
      return true;
    }

    case '/auth/signup': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      const password = String(body.password ?? '');
      const displayName = String(body.displayName ?? '');

      if (state.accounts.has(email)) {
        sendJson(res, 409, errorBody('email_taken', 'Email này đã được đăng ký. Đăng nhập, hoặc dùng email khác.'));
        return true;
      }

      const code = genCode();
      state.pendingSignups.set(email, { email, password, displayName, code, expiresAt: Date.now() + ACTIVATION_CODE_TTL_MS });
      // Mock-only convenience: the real Gateway emails this code and never
      // echoes it back. Our local mock has no mail server, so it returns
      // the code directly — guarded to non-production so this can never
      // ship as app behavior (see module comment).
      const devCode = process.env.NODE_ENV !== 'production' ? { devCode: code } : {};
      sendJson(res, 200, { ok: true, data: { pendingActivation: true, email, ...devCode } });
      return true;
    }

    case '/auth/resend-activation': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      const pending = state.pendingSignups.get(email);
      if (!pending) {
        sendJson(res, 404, errorBody('invalid_code', 'Không có yêu cầu đăng ký đang chờ cho email này.'));
        return true;
      }
      pending.code = genCode();
      pending.expiresAt = Date.now() + ACTIVATION_CODE_TTL_MS;
      const devCode = process.env.NODE_ENV !== 'production' ? { devCode: pending.code } : {};
      sendJson(res, 200, { ok: true, data: { sent: true, ...devCode } });
      return true;
    }

    case '/auth/activate': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      const code = String(body.code ?? '');
      const pending = state.pendingSignups.get(email);
      if (!pending || pending.code !== code || pending.expiresAt < Date.now()) {
        sendJson(res, 400, errorBody('invalid_code', 'Mã không đúng hoặc đã hết hạn (quá 10 phút).'));
        return true;
      }
      state.pendingSignups.delete(email);
      state.accounts.set(email, { email, password: pending.password, displayName: pending.displayName });
      const token = genToken();
      state.sessions.set(token, email);
      sendJson(res, 200, { ok: true, data: { sessionToken: token, email, displayName: pending.displayName } });
      return true;
    }

    case '/auth/forgot-password/request': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      // EC-26: identical neutral response whether or not the account
      // exists — never reveal account existence through this endpoint.
      if (state.accounts.has(email)) {
        const code = genCode();
        state.pendingResets.set(email, { email, code, expiresAt: Date.now() + RESET_CODE_TTL_MS, verified: false });
        const devCode = process.env.NODE_ENV !== 'production' ? { devCode: code } : {};
        sendJson(res, 200, { ok: true, data: { sent: true, ...devCode } });
      } else {
        sendJson(res, 200, { ok: true, data: { sent: true } });
      }
      return true;
    }

    case '/auth/forgot-password/verify': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      const code = String(body.code ?? '');
      const pending = state.pendingResets.get(email);
      if (!pending || pending.code !== code || pending.expiresAt < Date.now()) {
        sendJson(res, 400, errorBody('invalid_code', 'Mã không đúng hoặc đã hết hạn (quá 10 phút).'));
        return true;
      }
      pending.verified = true;
      sendJson(res, 200, { ok: true, data: { verified: true } });
      return true;
    }

    case '/auth/forgot-password/reset': {
      const body = await readBody(req);
      const email = String(body.email ?? '').toLowerCase();
      const code = String(body.code ?? '');
      const newPassword = String(body.newPassword ?? '');
      const pending = state.pendingResets.get(email);
      if (!pending || pending.code !== code || !pending.verified || pending.expiresAt < Date.now()) {
        sendJson(res, 400, errorBody('invalid_code', 'Mã không đúng hoặc đã hết hạn (quá 10 phút).'));
        return true;
      }
      const account = state.accounts.get(email);
      if (account) account.password = newPassword;
      state.pendingResets.delete(email);
      // "Máy khác đang đăng nhập sẽ bị đăng xuất" (design 1.9) — invalidate
      // every other session for this account.
      for (const [token, sessionEmail] of state.sessions) {
        if (sessionEmail === email) state.sessions.delete(token);
      }
      sendJson(res, 200, { ok: true, data: null });
      return true;
    }

    case '/auth/change-password': {
      const body = await readBody(req);
      const token = String(body.sessionToken ?? '');
      const oldPassword = String(body.oldPassword ?? '');
      const newPassword = String(body.newPassword ?? '');
      const email = state.sessions.get(token);
      if (!email) {
        sendJson(res, 401, errorBody('not_logged_in', 'Chưa đăng nhập.'));
        return true;
      }
      const account = state.accounts.get(email);
      if (!account || account.password !== oldPassword) {
        sendJson(res, 400, errorBody('wrong_old_password', 'Mật khẩu hiện tại chưa đúng.'));
        return true;
      }
      account.password = newPassword;
      sendJson(res, 200, { ok: true, data: null });
      return true;
    }

    case '/auth/logout': {
      const body = await readBody(req);
      const token = String(body.sessionToken ?? '');
      state.sessions.delete(token);
      sendJson(res, 200, { ok: true, data: null });
      return true;
    }

    default:
      return false;
  }
}

export function createMockAuthState(): MockAuthState {
  return createState();
}

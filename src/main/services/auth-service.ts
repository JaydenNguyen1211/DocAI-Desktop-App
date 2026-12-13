import type { AuthSession } from '@shared/types';
import { authClient, GatewayAuthError, type AuthClient } from '../gateway/auth-client';
import type { SessionStore } from './session-store';
import { getLogger } from '../logger';

const logger = getLogger('auth');

export { GatewayAuthError };

/**
 * Phase 2 — Tài khoản (SPEC.md §12 row 2, design frames 1.1–1.9 and
 * 12.1–12.3). Every method talks to the Gateway's `/auth/*` routes (real
 * Gateway in production, the mock in dev/test — see
 * `src/main/gateway/mock-auth-routes.ts`) and never trusts the renderer
 * with a raw session token: `getSession()`/every successful call only ever
 * returns an `AuthSession` (email + displayName), per docs/SPEC.md §10.
 *
 * Reuse note (docs/IMPLEMENTATION_PLAN.md Phase 2 section has the full
 * version): `docai/account/api_client.py`'s *shape* — `is_logged_in()`/
 * `current_email()`/`logout()`/storing a session across restarts — is a
 * reasonable interface to mirror, but its *mechanism* (calling Firebase
 * Identity Toolkit directly from the client with an embedded public API
 * key, persisting tokens in a plaintext-ish `config.json`) is NOT reused:
 * it conflicts with SPEC.md §3 (all calls go through the Mazentas Gateway)
 * and §10 (`safeStorage`, not a JSON file). This class only ever calls
 * `authClient()` (HTTP to the Gateway) and `SessionStore` (safeStorage).
 */
export class AuthService {
  private readonly gateway: AuthClient;
  private readonly sessionStore: SessionStore;
  private sessionToken: string | null = null;
  private session: AuthSession | null = null;

  constructor(gatewayBaseUrl: string, sessionStore: SessionStore) {
    this.gateway = authClient(gatewayBaseUrl);
    this.sessionStore = sessionStore;
    const stored = sessionStore.load();
    if (stored) {
      this.sessionToken = stored.sessionToken;
      this.session = { email: stored.email, displayName: stored.displayName };
    }
  }

  getSession(): AuthSession | null {
    return this.session;
  }

  async login(email: string, password: string): Promise<AuthSession> {
    const result = await this.gateway.login(email, password);
    this.sessionToken = result.sessionToken;
    this.session = { email: result.email, displayName: result.displayName };
    this.sessionStore.save(result);
    logger.info('auth.login.ok');
    return this.session;
  }

  /** Design frames 1.2/1.5 — signup never returns a session directly; it
   * always lands on the activation step (1.3) first. */
  async signup(email: string, password: string, displayName: string): Promise<{ pendingActivation: true; email: string }> {
    const result = await this.gateway.signup(email, password, displayName);
    logger.info('auth.signup.pending');
    return { pendingActivation: true, email: result.email };
  }

  async resendActivation(email: string): Promise<void> {
    await this.gateway.resendActivation(email);
    logger.info('auth.resendActivation.ok');
  }

  async activate(email: string, code: string): Promise<AuthSession> {
    const result = await this.gateway.activate(email, code);
    this.sessionToken = result.sessionToken;
    this.session = { email: result.email, displayName: result.displayName };
    this.sessionStore.save(result);
    logger.info('auth.activate.ok');
    return this.session;
  }

  /** EC-26: the renderer must show identical neutral copy regardless of
   * whether `email` has an account — this method resolves the same way in
   * both cases, by design, so there is no code path for the caller to
   * branch on account-existence even if it wanted to. */
  async forgotPasswordRequest(email: string): Promise<void> {
    await this.gateway.forgotPasswordRequest(email);
    logger.info('auth.forgotPasswordRequest.ok');
  }

  async forgotPasswordVerify(email: string, code: string): Promise<void> {
    await this.gateway.forgotPasswordVerify(email, code);
    logger.info('auth.forgotPasswordVerify.ok');
  }

  async forgotPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    await this.gateway.forgotPasswordReset(email, code, newPassword);
    logger.info('auth.forgotPasswordReset.ok');
  }

  /** EC-23: always requires the current password; the Gateway (not just
   * the renderer) re-checks it, so a compromised renderer can't skip the
   * check. */
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    if (!this.sessionToken) {
      throw new GatewayAuthError('not_logged_in', 'Chưa đăng nhập.');
    }
    await this.gateway.changePassword(this.sessionToken, oldPassword, newPassword);
    logger.info('auth.changePassword.ok');
  }

  async logout(): Promise<void> {
    if (this.sessionToken) {
      try {
        await this.gateway.logout(this.sessionToken);
      } catch (err) {
        // Best-effort — still clear the local session even if the Gateway
        // call fails (e.g. offline), so the boss isn't stuck logged in.
        logger.warn('auth.logout.gatewayCallFailed', { message: err instanceof Error ? err.message : String(err) });
      }
    }
    this.sessionToken = null;
    this.session = null;
    this.sessionStore.clear();
    logger.info('auth.logout.ok');
  }
}

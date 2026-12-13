import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { AuthService, GatewayAuthError } from '../../src/main/services/auth-service';
import { createInMemorySessionStore } from '../../src/main/services/session-store';

/**
 * TC-UNIT-007 through TC-UNIT-010 (docs/test-plan/TEST_CASES.md group 1,
 * Phase 2) — exercised against the real mock Gateway (`mock-auth-routes.ts`),
 * not a stub, so these also incidentally prove the mock's `/auth/*` routes
 * work end-to-end, not just `AuthService`'s own logic.
 */
describe('AuthService', () => {
  let gateway: MockGateway;
  let service: AuthService;

  beforeEach(async () => {
    gateway = await startMockGateway();
    service = new AuthService(gateway.url, createInMemorySessionStore());
  });

  afterEach(async () => {
    await gateway.close();
  });

  describe('login (TC-UNIT-007)', () => {
    it('returns a session for the seeded account and persists it', async () => {
      const session = await service.login('sep@congty.vn', '12345678');
      expect(session).toEqual({ email: 'sep@congty.vn', displayName: 'Nguyễn Huy' });
      expect(service.getSession()).toEqual(session);
    });

    it('rejects invalid credentials with a typed error and stores no session', async () => {
      await expect(service.login('sep@congty.vn', 'wrong-password')).rejects.toBeInstanceOf(GatewayAuthError);
      expect(service.getSession()).toBeNull();
    });

    it('reports remaining attempts and eventually locks the account (design frame 1.4)', async () => {
      for (let i = 0; i < 4; i++) {
        await expect(service.login('sep@congty.vn', 'wrong')).rejects.toMatchObject({ code: 'invalid_credentials' });
      }
      await expect(service.login('sep@congty.vn', 'wrong')).rejects.toMatchObject({ code: 'account_locked' });
      // Even the correct password is refused once locked.
      await expect(service.login('sep@congty.vn', '12345678')).rejects.toMatchObject({ code: 'account_locked' });
    });
  });

  describe('signup + activate (TC-UNIT-008)', () => {
    it('signup creates a pending account that activate() completes with the right code', async () => {
      const signupResult = await service.signup('new@congty.vn', 'password123', 'Người Mới');
      expect(signupResult).toEqual({ pendingActivation: true, email: 'new@congty.vn' });
      expect(service.getSession()).toBeNull();

      // The mock Gateway only echoes the code back outside production
      // (see `mock-auth-routes.ts`) — read it the same way the real
      // renderer never could, just for this test's own setup.
      const signupResponse = await fetch(`${gateway.url}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'another@congty.vn', password: 'password123', displayName: 'X' }),
      });
      const body = (await signupResponse.json()) as { data: { devCode: string } };

      const session = await service.activate('another@congty.vn', body.data.devCode);
      expect(session.email).toBe('another@congty.vn');
      expect(service.getSession()).toEqual(session);
    });

    it('rejects signup with an already-registered email', async () => {
      await expect(service.signup('sep@congty.vn', 'password123', 'Dup')).rejects.toMatchObject({ code: 'email_taken' });
    });

    it('rejects activate() with a wrong or expired code', async () => {
      await service.signup('third@congty.vn', 'password123', 'Thứ Ba');
      await expect(service.activate('third@congty.vn', '000000')).rejects.toMatchObject({ code: 'invalid_code' });
    });
  });

  describe('forgotPassword 3-step flow (TC-UNIT-009, EC-25/EC-26)', () => {
    it('resolves identically for a registered and an unregistered email (EC-26 neutral response)', async () => {
      await expect(service.forgotPasswordRequest('sep@congty.vn')).resolves.toBeUndefined();
      await expect(service.forgotPasswordRequest('nobody@congty.vn')).resolves.toBeUndefined();
    });

    it('completes the full request → verify → reset cycle and the new password works', async () => {
      const response = await fetch(`${gateway.url}/auth/forgot-password/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'sep@congty.vn' }),
      });
      const body = (await response.json()) as { data: { devCode: string } };

      await service.forgotPasswordVerify('sep@congty.vn', body.data.devCode);
      await service.forgotPasswordReset('sep@congty.vn', body.data.devCode, 'novoPassword1');

      const freshService = new AuthService(gateway.url, createInMemorySessionStore());
      await expect(freshService.login('sep@congty.vn', 'novoPassword1')).resolves.toMatchObject({ email: 'sep@congty.vn' });
    });
  });

  describe('changePassword (TC-UNIT-010, EC-23)', () => {
    it('rejects the wrong current password without changing anything', async () => {
      await service.login('sep@congty.vn', '12345678');
      await expect(service.changePassword('wrong-current', 'newPassword1')).rejects.toMatchObject({ code: 'wrong_old_password' });

      const freshService = new AuthService(gateway.url, createInMemorySessionStore());
      await expect(freshService.login('sep@congty.vn', '12345678')).resolves.toBeDefined();
    });

    it('succeeds with the correct current password', async () => {
      await service.login('sep@congty.vn', '12345678');
      await expect(service.changePassword('12345678', 'newPassword1')).resolves.toBeUndefined();

      const freshService = new AuthService(gateway.url, createInMemorySessionStore());
      await expect(freshService.login('sep@congty.vn', 'newPassword1')).resolves.toBeDefined();
    });

    it('rejects when not logged in', async () => {
      await expect(service.changePassword('x', 'y')).rejects.toMatchObject({ code: 'not_logged_in' });
    });
  });

  describe('logout', () => {
    it('clears the local session even if called twice', async () => {
      await service.login('sep@congty.vn', '12345678');
      await service.logout();
      expect(service.getSession()).toBeNull();
      await expect(service.logout()).resolves.toBeUndefined();
    });
  });
});

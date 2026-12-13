import type { AuthErrorCode } from '@shared/types';

/**
 * Typed `fetch` wrapper around the Gateway's `/auth/*` routes (real Gateway
 * in production, `mock-auth-routes.ts` in dev/test — see
 * `src/main/gateway/mock-server.ts`). `AuthService` is the only caller;
 * kept separate so the HTTP-shape details don't leak into the service's
 * business logic (session persistence, error-code mapping to UI copy).
 */
export class GatewayAuthError extends Error {
  code: AuthErrorCode;
  remainingAttempts?: number;

  constructor(code: AuthErrorCode, message: string, remainingAttempts?: number) {
    super(message);
    this.code = code;
    this.remainingAttempts = remainingAttempts;
  }
}

interface GatewayEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: AuthErrorCode; message: string; remainingAttempts?: number };
}

async function post<T>(baseUrl: string, path: string, body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GatewayAuthError('invalid_credentials', 'Không thể kết nối tới máy chủ. Kiểm tra mạng và thử lại.');
  }
  const envelope = (await res.json()) as GatewayEnvelope<T>;
  if (!envelope.ok || !res.ok) {
    const err = envelope.error ?? { code: 'invalid_credentials' as AuthErrorCode, message: 'Có lỗi xảy ra.' };
    throw new GatewayAuthError(err.code, err.message, err.remainingAttempts);
  }
  return envelope.data as T;
}

export interface LoginResult {
  sessionToken: string;
  email: string;
  displayName: string;
}

export function authClient(baseUrl: string) {
  return {
    login: (email: string, password: string) => post<LoginResult>(baseUrl, '/auth/login', { email, password }),
    signup: (email: string, password: string, displayName: string) =>
      post<{ pendingActivation: true; email: string; devCode?: string }>(baseUrl, '/auth/signup', { email, password, displayName }),
    resendActivation: (email: string) => post<{ sent: true; devCode?: string }>(baseUrl, '/auth/resend-activation', { email }),
    activate: (email: string, code: string) => post<LoginResult>(baseUrl, '/auth/activate', { email, code }),
    forgotPasswordRequest: (email: string) =>
      post<{ sent: true; devCode?: string }>(baseUrl, '/auth/forgot-password/request', { email }),
    forgotPasswordVerify: (email: string, code: string) =>
      post<{ verified: true }>(baseUrl, '/auth/forgot-password/verify', { email, code }),
    forgotPasswordReset: (email: string, code: string, newPassword: string) =>
      post<null>(baseUrl, '/auth/forgot-password/reset', { email, code, newPassword }),
    changePassword: (sessionToken: string, oldPassword: string, newPassword: string) =>
      post<null>(baseUrl, '/auth/change-password', { sessionToken, oldPassword, newPassword }),
    logout: (sessionToken: string) => post<null>(baseUrl, '/auth/logout', { sessionToken }),
  };
}

export type AuthClient = ReturnType<typeof authClient>;

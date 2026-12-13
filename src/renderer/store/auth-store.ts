import { create } from 'zustand';
import type { AuthSession } from '@shared/types';

/**
 * Phase 2's auth flow has more states than a single login/signup toggle
 * (the old `electron/renderer/js/views/splash.js` only had `'login'` |
 * `'signup'` — see docs/IMPLEMENTATION_PLAN.md's Phase 2 reuse notes for
 * why that two-mode shape doesn't carry over): design frames 1.1–1.9 need
 * activation and a 3-step forgot-password flow too.
 */
export type AuthView = 'login' | 'signup' | 'activate' | 'forgot-email' | 'forgot-code' | 'forgot-reset';

interface AuthStoreState {
  /** `undefined` = not yet checked (app is still calling `getSession()` on
   * startup); `null` = checked, no session. */
  session: AuthSession | null | undefined;
  view: AuthView;
  /** Email the current `activate`/`forgot-*` flow is for — carried across
   * steps without re-asking the boss to retype it. */
  pendingEmail: string | null;
  /** The 6-digit code `forgot-code`'s `forgotPasswordVerify` call already
   * confirmed — carried to `forgot-reset` so that screen can call
   * `forgotPasswordReset(email, code, newPassword)` without asking the boss
   * to re-type a code he already entered once. */
  verifiedResetCode: string | null;
  setSession(session: AuthSession | null): void;
  setView(view: AuthView, pendingEmail?: string | null): void;
  setVerifiedResetCode(code: string | null): void;
}

export const useAuthStore = create<AuthStoreState>((set) => ({
  session: undefined,
  view: 'login',
  pendingEmail: null,
  verifiedResetCode: null,
  // Logging out (or starting up with no restored session) must land back
  // on the login screen — without this, `view` stays whatever it was
  // (e.g. still `'activate'` right after a successful signup), so logging
  // out would re-render the *activation* screen instead of login (found by
  // this round's own e2e sanity run, not by the design spec — there's no
  // frame for "wrong screen after logout").
  setSession: (session) => set((state) => ({ session, view: session === null ? 'login' : state.view })),
  setView: (view, pendingEmail) => set((state) => ({ view, pendingEmail: pendingEmail !== undefined ? pendingEmail : state.pendingEmail })),
  setVerifiedResetCode: (verifiedResetCode) => set({ verifiedResetCode }),
}));

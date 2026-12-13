import { useEffect, type ReactNode } from 'react';
import { t } from '../locales';
import { useAuthStore } from '../store/auth-store';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { SignupScreen } from '../screens/auth/SignupScreen';
import { ActivateScreen } from '../screens/auth/ActivateScreen';
import { ForgotEmailScreen } from '../screens/auth/ForgotEmailScreen';
import { ForgotCodeScreen } from '../screens/auth/ForgotCodeScreen';
import { ForgotResetScreen } from '../screens/auth/ForgotResetScreen';
import { WorkspaceScreen } from './WorkspaceScreen';

/**
 * Router — Phase 1 only had a single placeholder route. Phase 2 added the
 * real `/auth/*` flow (design frames 1.1–1.9) and `/settings` (E12). Phase 3
 * replaces the authenticated branch's minimal stand-in (a single button
 * that only opened Settings) with `WorkspaceScreen` — the real sidebar
 * (Chat/Thư mục/Đội), home, chat and Kho screens. Still no routing library:
 * a tiny state machine is enough so far; `AuthView`'s own doc comment
 * already flagged a real router (e.g. react-router) as a later call once
 * `/chat/:channelId` etc. need real URL-addressable routes (e.g. for
 * `/chat/dm/:staffId?prefill=`, Phase 5's "Yêu cầu sửa" flow) — this router
 * still doesn't need that yet, since no screen requires a shareable/
 * deep-linkable URL this phase either.
 */
export function AppRouter(): ReactNode {
  const session = useAuthStore((s) => s.session);
  const view = useAuthStore((s) => s.view);
  const setSession = useAuthStore((s) => s.setSession);

  useEffect(() => {
    void (async () => {
      const result = await window.mazentas.auth.getSession();
      setSession(result.ok ? result.data : null);
    })();
  }, [setSession]);

  if (session === undefined) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>{t('common.loading')}</div>
    );
  }

  if (session === null) {
    switch (view) {
      case 'signup':
        return <SignupScreen />;
      case 'activate':
        return <ActivateScreen />;
      case 'forgot-email':
        return <ForgotEmailScreen />;
      case 'forgot-code':
        return <ForgotCodeScreen />;
      case 'forgot-reset':
        return <ForgotResetScreen />;
      case 'login':
      default:
        return <LoginScreen />;
    }
  }

  // Authenticated — Phase 3's real sidebar (Chat/Thư mục/Đội), home, chat
  // and Kho screens. `WorkspaceScreen` mounts fresh every time this branch
  // starts rendering again (e.g. after a logout → login round-trip), so its
  // own `showSettings`/`refreshToken` state never carries over stale from a
  // previous session the way a `Shell` rendered inline here once did.
  return <WorkspaceScreen />;
}

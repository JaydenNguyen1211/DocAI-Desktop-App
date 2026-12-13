import { describe, expect, it, vi, beforeEach } from 'vitest';

const { openExternal } = vi.hoisted(() => ({ openExternal: vi.fn() }));
vi.mock('electron', () => ({ shell: { openExternal } }));

// Imported after the mock so navigation-guard.ts's `import { shell } from
// 'electron'` resolves to the fake above instead of the real Electron module
// (unavailable under plain Node/Vitest).
import { installNavigationGuard } from '../../src/main/security/navigation-guard';

/**
 * Covers docs/SPEC.md §10's "chặn mở cửa sổ mới và điều hướng lạ; link ngoài
 * chỉ mở bằng shell.openExternal với danh sách domain cho phép" for Phase
 * 1's `src/main/security/navigation-guard.ts`.
 */
describe('installNavigationGuard', () => {
  beforeEach(() => {
    openExternal.mockClear();
  });

  function makeFakeWindow(currentUrl: string) {
    const listeners: Record<string, (...args: unknown[]) => void> = {};
    let windowOpenHandler: ((details: { url: string }) => unknown) | undefined;
    return {
      window: {
        webContents: {
          getURL: () => currentUrl,
          on: (event: string, handler: (...args: unknown[]) => void) => {
            listeners[event] = handler;
          },
          setWindowOpenHandler: (handler: (details: { url: string }) => unknown) => {
            windowOpenHandler = handler;
          },
        },
      },
      fireWillNavigate(url: string) {
        const event = { preventDefault: vi.fn() };
        listeners['will-navigate']!(event, url);
        return event;
      },
      fireWindowOpen(url: string) {
        return windowOpenHandler!({ url });
      },
    };
  }

  it('allows same-origin navigation without calling preventDefault', () => {
    const { window, fireWillNavigate } = makeFakeWindow('http://localhost:5173/');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron type
    installNavigationGuard(window as any, []);

    const event = fireWillNavigate('http://localhost:5173/some/route');
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('blocks cross-origin navigation to a non-allow-listed origin and never opens it', () => {
    const { window, fireWillNavigate } = makeFakeWindow('http://localhost:5173/');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron type
    installNavigationGuard(window as any, []);

    const event = fireWillNavigate('https://evil.example.com/');
    expect(event.preventDefault).toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('blocks cross-origin navigation but hands an allow-listed origin to shell.openExternal', () => {
    const { window, fireWillNavigate } = makeFakeWindow('http://localhost:5173/');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron type
    installNavigationGuard(window as any, ['https://pay.mazentas.ai']);

    const event = fireWillNavigate('https://pay.mazentas.ai/topup');
    expect(event.preventDefault).toHaveBeenCalled();
    expect(openExternal).toHaveBeenCalledWith('https://pay.mazentas.ai/topup');
  });

  it('always denies window.open / target="_blank", routing allow-listed URLs to shell.openExternal instead', () => {
    const { window, fireWindowOpen } = makeFakeWindow('http://localhost:5173/');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron type
    installNavigationGuard(window as any, ['https://pay.mazentas.ai']);

    const denied = fireWindowOpen('https://pay.mazentas.ai/topup');
    expect(denied).toEqual({ action: 'deny' });
    expect(openExternal).toHaveBeenCalledWith('https://pay.mazentas.ai/topup');

    openExternal.mockClear();
    const deniedOther = fireWindowOpen('https://not-allowed.example.com/');
    expect(deniedOther).toEqual({ action: 'deny' });
    expect(openExternal).not.toHaveBeenCalled();
  });
});

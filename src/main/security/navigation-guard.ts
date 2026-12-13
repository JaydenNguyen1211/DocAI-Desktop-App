import { shell, type BrowserWindow } from 'electron';

/**
 * docs/SPEC.md §10: "Chặn mở cửa sổ mới và điều hướng lạ; link ngoài chỉ mở
 * bằng `shell.openExternal` với danh sách domain cho phép."
 *
 * Denies in-app navigation away from the renderer's own origin and denies
 * `window.open`/`target="_blank"` entirely, except that an allow-listed
 * external origin is handed to `shell.openExternal` instead (e.g. Phase 6's
 * "Nạp tiền ↗" top-up page, or other external links later phases add).
 */
export function installNavigationGuard(window: BrowserWindow, allowedExternalOrigins: string[]): void {
  const isAllowedExternal = (url: string): boolean => {
    try {
      const origin = new URL(url).origin;
      return allowedExternalOrigins.includes(origin);
    } catch {
      return false;
    }
  };

  window.webContents.on('will-navigate', (event, url) => {
    const target = new URL(url);
    const current = window.webContents.getURL();
    const currentOrigin = current ? new URL(current).origin : null;
    if (currentOrigin && target.origin === currentOrigin) return;
    event.preventDefault();
    if (isAllowedExternal(url)) void shell.openExternal(url);
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

import type { BrowserWindow, IpcMainInvokeEvent } from 'electron';

/**
 * Shared by every `src/main/ipc/*.ts` handler per docs/SPEC.md §10: a
 * handler never replies to a call whose `senderFrame` isn't the main
 * window's own frame, regardless of what args it carries. `src/main/ipc/app.ts`
 * (Phase 1) established this inline; factored out here once Phase 2 added a
 * second/third file needing the identical check, rather than copy-pasting
 * the function body.
 */
export function isFromMainWindow(event: IpcMainInvokeEvent, mainWindow: BrowserWindow): boolean {
  return event.senderFrame === mainWindow.webContents.mainFrame;
}

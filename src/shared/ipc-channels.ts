/**
 * Single source of truth for every IPC channel name, shared between
 * `src/main/ipc/*.ts` (registers handlers) and `src/preload/index.ts`
 * (exposes them to the renderer via `contextBridge`).
 *
 * Phase 1 (docs/SPEC.md §12 row 1) only *implements* `app.getVersion` and
 * `app.ping` (see `src/main/ipc/app.ts`). Every other namespace below is a
 * typed placeholder so later phases extend this one contract instead of
 * inventing a parallel naming scheme per screen.
 *
 * Reuse note: the old `electron/shared/ipc-channels.js` solved the same
 * "one source of truth" problem, but its preload (`electron/preload/preload.js`)
 * had to hand-duplicate the list because that preload script is loaded raw
 * (not bundled) — a sandboxed preload can't `require()` arbitrary project
 * files. Forge's Vite plugin bundles `src/preload/index.ts`, so it can
 * `import` this file directly; the duplication workaround does not carry
 * over (see docs/IMPLEMENTATION_PLAN.md §1b).
 */
export const IPC = {
  app: {
    getVersion: 'app:getVersion',
    ping: 'app:ping',
  },
  auth: {
    login: 'auth:login',
    signup: 'auth:signup',
    // Phase 2 additions (E1 1.3/1.6 — "Kích hoạt") — not in Phase 1's
    // placeholder list since signup there was only a reserved name; the
    // design's signup flow always goes through an activation code step
    // before a session exists (SPEC.md §6 "E1 1.1–1.6").
    activate: 'auth:activate',
    resendActivation: 'auth:resendActivation',
    logout: 'auth:logout',
    forgotPasswordRequest: 'auth:forgotPasswordRequest',
    forgotPasswordVerify: 'auth:forgotPasswordVerify',
    forgotPasswordReset: 'auth:forgotPasswordReset',
    changePassword: 'auth:changePassword',
    getSession: 'auth:getSession',
  },
  chat: {
    send: 'chat:send',
    listChannels: 'chat:listChannels',
    listMessages: 'chat:listMessages',
    // Phase 4 — AgentRuntime's own async completions (a task's review card,
    // or an EC-05 wallet-insufficient notice) land in a channel well after
    // `chat.send`'s own promise already resolved (real Gateway /llm/stream
    // streaming takes real time). This is main → renderer `webContents.send`,
    // not an `ipcMain.handle` channel like every other entry here — Phase 3
    // only reserved the name; `src/preload/index.ts` now actually subscribes
    // to it via `ipcRenderer.on`.
    onMessage: 'chat:onMessage',
  },
  // Phase 4 — Agent (SPEC.md §12 row 4, §6 E7/E8). `approve`/`requestRevision`
  // are the design's own "Hai nút duy nhất trên kết quả" — Yêu cầu sửa is
  // deliberately client-side-only navigation (opens the assignee's DM with a
  // prefilled composer, per TC-FLOW-011/E13 — "sếp vẫn là người gửi", i.e.
  // never auto-sent), so it has no IPC channel of its own.
  task: {
    get: 'task:get',
    approve: 'task:approve',
    // EC-02 — `Settings`'s logout-confirm dialog needs the live in-flight
    // count; see `TaskService.countActive()`'s own doc comment.
    countActive: 'task:countActive',
  },
  // Phase 5 (restarted) — File và trình soạn (SPEC.md §12 row 5). `list`
  // stays Phase 1's original reserved placeholder (superseded in practice by
  // `folder.list` below, which is the real read `FolderTree` uses).
  //
  // Round 4 — `save` is no longer a reserved placeholder: the user's own
  // confirmed complaint ("the Word interface is still completely missing the
  // editing features that genoffice has") was correct — through Round 3 the
  // only "Lưu" action was the track-changes accept/reject pair below, with
  // no way for the boss to type directly into the document at all. `save`
  // now backs `FileService.saveDirectEdit()`: the boss's own direct edits
  // (real text + bold/italic/underline), written back through real
  // `saveDocx` bytes, snapshotted as a new `file_version` the same way
  // `acceptChange`/`restoreVersion` already do. This is a genuinely
  // different action from `acceptChange`/`rejectChange` (which resolve an
  // *AI-proposed* `change_set`), not a rename of either.
  file: {
    list: 'file:list',
    open: 'file:open',
    save: 'file:save',
    chooseFolder: 'file:chooseFolder',
    acceptChange: 'file:acceptChange',
    rejectChange: 'file:rejectChange',
    listVersions: 'file:listVersions',
    restoreVersion: 'file:restoreVersion',
    undoTask: 'file:undoTask',
    renameFile: 'file:renameFile',
    deleteFile: 'file:deleteFile',
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — the boss's own
    // manual direct edits for Excel/PowerPoint, parallel to `save` above
    // (which is Word-only) — see `FileService.saveDirectEditCell()`/
    // `saveDirectEditSlideText()`'s own doc comments.
    setCellValue: 'file:setCellValue',
    setSlideText: 'file:setSlideText',
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 2 — the real PDF
    // page-raster viewer; see `FileService.renderPdfPage()`'s own doc
    // comment.
    renderPdfPage: 'file:renderPdfPage',
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 5 — PDF's own real
    // text search; see `FileService.searchPdfText()`'s own doc comment.
    searchPdfText: 'file:searchPdfText',
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — PDF's own real
    // outline/bookmarks tree; see `FileService.getPdfOutline()`'s own doc
    // comment.
    getPdfOutline: 'file:getPdfOutline',
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — PDF's own real
    // selectable text layer + highlight-annotation direct edit; see
    // `FileService.getPdfTextLayer()`/`addPdfHighlight()`'s own doc
    // comments.
    getPdfTextLayer: 'file:getPdfTextLayer',
    addPdfHighlight: 'file:addPdfHighlight',
  },
  folder: {
    list: 'folder:list',
    rename: 'folder:rename',
    createChild: 'folder:createChild',
    createFile: 'folder:createFile',
    // Phase 5 (restarted) Round 2 — design frame `#f10-4`'s "Tạo file mới"
    // dialog: a real Word/Excel/PowerPoint kind picker, distinct from the
    // plain `createFile` above (which still exists for any other bare
    // filename, unchanged). Writes a genuinely openable blank file for
    // `word`/`excel`, not an empty stub — see `FileService.blankBufferForKind`.
    createFileOfKind: 'folder:createFileOfKind',
    deleteFolder: 'folder:deleteFolder',
  },
  team: {
    list: 'team:list',
    getProfile: 'team:getProfile',
    // EC-12, gated UI-fidelity cycle Round 3 — the boss's explicit "Tạm đổi
    // hãng khác" choice on a provider-down notice (see
    // `ProviderDownChoiceBody`); never called automatically.
    switchBackupProvider: 'team:switchBackupProvider',
  },
  kho: {
    list: 'kho:list',
    // Phase 3 addition (Kho K2) — Phase 1 only reserved `list`/`install`;
    // the design's K2 detail screen needs its own round trip rather than
    // forcing the renderer to keep every package's full detail in memory
    // from the K1 list response.
    getDetail: 'kho:getDetail',
    install: 'kho:install',
  },
  wallet: {
    getBalance: 'wallet:getBalance',
    topUp: 'wallet:topUp',
  },
  settings: {
    get: 'settings:get',
    set: 'settings:set',
  },
} as const;

/** Every leaf value in {@link IPC}, flattened — used by tests to assert
 * there are no duplicate channel names across namespaces. */
export function allIpcChannels(): string[] {
  const out: string[] = [];
  const walk = (node: Record<string, unknown>): void => {
    for (const value of Object.values(node)) {
      if (typeof value === 'string') out.push(value);
      else if (value && typeof value === 'object') walk(value as Record<string, unknown>);
    }
  };
  walk(IPC);
  return out;
}

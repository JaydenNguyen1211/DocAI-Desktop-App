import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '@shared/ipc-channels';
import type {
  AppInfo,
  AuthSession,
  ChangeSetDto,
  ChannelSummary,
  ChatMessage,
  FileKind,
  FileOpenResult,
  FileVersionDto,
  FolderListResult,
  FormattedRun,
  IpcResult,
  KhoInstallResult,
  KhoPackageSummary,
  ParagraphAlign,
  ParagraphListType,
  PdfOutlineEntry,
  PdfPageRender,
  PdfSearchMatch,
  PdfTextLayerChar,
  Provider,
  SendMessageResult,
  SettingKey,
  SettingsSnapshot,
  StaffProfile,
  StaffSummary,
  TaskSummary,
  UndoTaskResult,
} from '@shared/types';

/**
 * `contextBridge.exposeInMainWorld('mazentas', api)` — the renderer's only
 * way to reach the main process. Phase 1 implemented `getVersion()`/
 * `ping()`; Phase 2 adds `auth.*`/`settings.*` here (and to `IPC` in
 * `src/shared/ipc-channels.ts`) rather than inventing a second bridge.
 *
 * Unlike `electron/preload/preload.js` (loaded raw, so it hand-duplicated
 * `ipc-channels.js`'s contents), this file is bundled by Forge's Vite
 * plugin and can `import` `IPC` directly — see
 * docs/IMPLEMENTATION_PLAN.md §1b.
 */
const api = {
  getVersion: (): Promise<IpcResult<AppInfo>> => ipcRenderer.invoke(IPC.app.getVersion),
  ping: (): Promise<IpcResult<'pong'>> => ipcRenderer.invoke(IPC.app.ping),

  auth: {
    login: (email: string, password: string): Promise<IpcResult<AuthSession>> =>
      ipcRenderer.invoke(IPC.auth.login, email, password),
    signup: (email: string, password: string, displayName: string): Promise<IpcResult<{ pendingActivation: true; email: string }>> =>
      ipcRenderer.invoke(IPC.auth.signup, email, password, displayName),
    resendActivation: (email: string): Promise<IpcResult<null>> => ipcRenderer.invoke(IPC.auth.resendActivation, email),
    activate: (email: string, code: string): Promise<IpcResult<AuthSession>> =>
      ipcRenderer.invoke(IPC.auth.activate, email, code),
    forgotPasswordRequest: (email: string): Promise<IpcResult<null>> =>
      ipcRenderer.invoke(IPC.auth.forgotPasswordRequest, email),
    forgotPasswordVerify: (email: string, code: string): Promise<IpcResult<null>> =>
      ipcRenderer.invoke(IPC.auth.forgotPasswordVerify, email, code),
    forgotPasswordReset: (email: string, code: string, newPassword: string): Promise<IpcResult<null>> =>
      ipcRenderer.invoke(IPC.auth.forgotPasswordReset, email, code, newPassword),
    changePassword: (oldPassword: string, newPassword: string): Promise<IpcResult<null>> =>
      ipcRenderer.invoke(IPC.auth.changePassword, oldPassword, newPassword),
    logout: (): Promise<IpcResult<null>> => ipcRenderer.invoke(IPC.auth.logout),
    getSession: (): Promise<IpcResult<AuthSession | null>> => ipcRenderer.invoke(IPC.auth.getSession),
  },

  settings: {
    get: <K extends SettingKey>(key: K): Promise<IpcResult<SettingsSnapshot[K]>> => ipcRenderer.invoke(IPC.settings.get, key),
    set: <K extends SettingKey>(key: K, value: SettingsSnapshot[K]): Promise<IpcResult<null>> =>
      ipcRenderer.invoke(IPC.settings.set, key, value),
  },

  // Phase 3 — Chat và đội (SPEC.md §12 row 3). Phase 4 adds `onMessage`'s
  // real subscription — `ipcRenderer.on`, not `invoke`, since this is
  // main → renderer push (AgentRuntime's async completions), not a
  // request/response call. Returns an unsubscribe function so React
  // effects can clean up on unmount/channel change without leaking
  // listeners across remounts.
  chat: {
    listChannels: (): Promise<IpcResult<ChannelSummary[]>> => ipcRenderer.invoke(IPC.chat.listChannels),
    listMessages: (channelId: string): Promise<IpcResult<ChatMessage[]>> => ipcRenderer.invoke(IPC.chat.listMessages, channelId),
    send: (channelId: string, text: string): Promise<IpcResult<SendMessageResult>> =>
      ipcRenderer.invoke(IPC.chat.send, channelId, text),
    onMessage: (callback: (msg: ChatMessage) => void): (() => void) => {
      const listener = (_event: unknown, msg: ChatMessage): void => callback(msg);
      ipcRenderer.on(IPC.chat.onMessage, listener);
      return () => ipcRenderer.removeListener(IPC.chat.onMessage, listener);
    },
  },

  team: {
    list: (): Promise<IpcResult<StaffSummary[]>> => ipcRenderer.invoke(IPC.team.list),
    getProfile: (staffId: string): Promise<IpcResult<StaffProfile | null>> => ipcRenderer.invoke(IPC.team.getProfile, staffId),
    switchBackupProvider: (staffId: string, channelId: string): Promise<IpcResult<{ provider: Provider; tier: string } | null>> =>
      ipcRenderer.invoke(IPC.team.switchBackupProvider, staffId, channelId),
  },

  kho: {
    list: (): Promise<IpcResult<KhoPackageSummary[]>> => ipcRenderer.invoke(IPC.kho.list),
    getDetail: (packageId: string): Promise<IpcResult<KhoPackageSummary | null>> => ipcRenderer.invoke(IPC.kho.getDetail, packageId),
    install: (packageId: string, customName?: string): Promise<IpcResult<KhoInstallResult>> =>
      ipcRenderer.invoke(IPC.kho.install, packageId, customName),
  },

  // Phase 4 — Agent (SPEC.md §12 row 4, design frame E7).
  task: {
    get: (taskId: string): Promise<IpcResult<TaskSummary | null>> => ipcRenderer.invoke(IPC.task.get, taskId),
    approve: (taskId: string): Promise<IpcResult<TaskSummary>> => ipcRenderer.invoke(IPC.task.approve, taskId),
    // EC-02 — `Settings`'s logout-confirm dialog's real in-flight-task count.
    countActive: (): Promise<IpcResult<number>> => ipcRenderer.invoke(IPC.task.countActive),
  },

  // Phase 5 (restarted) — File và trình soạn (SPEC.md §12 row 5), real
  // byte-level reads/writes against the boss's chosen working folder.
  file: {
    chooseFolder: (): Promise<IpcResult<string | null>> => ipcRenderer.invoke(IPC.file.chooseFolder),
    open: (fileId: string): Promise<IpcResult<FileOpenResult>> => ipcRenderer.invoke(IPC.file.open, fileId),
    // Phase 5 (restarted) Round 4 — the boss's own direct edit (real typed
    // text + bold/italic/underline), written back through real `saveDocx`
    // bytes; see `FileService.saveDirectEdit()`'s own doc comment. Round 5 —
    // `aligns` (one `ParagraphAlign` per paragraph) added alongside font/
    // size on `FormattedRun` itself.
    // Round 6 (Bob→Gwen→Kathy loop) — `listTypes`/`newComments` default to
    // `[]` so every pre-existing 3-arg call site keeps compiling; see
    // `FileService.saveDirectEdit()`'s own doc comment.
    saveDocument: (
      fileId: string,
      paragraphs: FormattedRun[][],
      aligns: ParagraphAlign[],
      listTypes: (ParagraphListType | null)[] = [],
      newComments: { paragraphIndex: number; text: string }[] = [],
    ): Promise<IpcResult<FileVersionDto>> => ipcRenderer.invoke(IPC.file.save, fileId, paragraphs, aligns, listTypes, newComments),
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — Excel/PowerPoint's
    // own real direct-edit surfaces, parallel to `saveDocument` above (which
    // is Word-only); see `FileService.saveDirectEditCell()`/
    // `saveDirectEditSlideText()`'s own doc comments.
    setCellValue: (fileId: string, sheetName: string, row: number, column: number, value: string): Promise<IpcResult<FileVersionDto>> =>
      ipcRenderer.invoke(IPC.file.setCellValue, fileId, sheetName, row, column, value),
    // Round 4 — `format` carries genoffice checklist items 11/21/22 (which
    // element to target + inline bold/italic/font-family); see
    // `FileService.applySlideTextEdit()`'s own doc comment. Defaults to `{}`
    // so every existing call site that only ever edited slide text keeps
    // compiling/working unchanged.
    setSlideText: (
      fileId: string,
      slideIndex: number,
      text: string,
      format: { elementIndex?: number; bold?: boolean; italic?: boolean; fontFamily?: string } = {},
    ): Promise<IpcResult<FileVersionDto>> => ipcRenderer.invoke(IPC.file.setSlideText, fileId, slideIndex, text, format),
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 2 — the real PDF
    // page-raster viewer; see `FileService.renderPdfPage()`'s own doc
    // comment.
    renderPdfPage: (fileId: string, pageIndex: number, scale: number): Promise<IpcResult<PdfPageRender>> =>
      ipcRenderer.invoke(IPC.file.renderPdfPage, fileId, pageIndex, scale),
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 5 — PDF's own real
    // text search; see `FileService.searchPdfText()`'s own doc comment.
    searchPdfText: (fileId: string, query: string): Promise<IpcResult<PdfSearchMatch[]>> =>
      ipcRenderer.invoke(IPC.file.searchPdfText, fileId, query),
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — PDF's own real
    // outline/bookmarks tree; see `FileService.getPdfOutline()`'s own doc
    // comment.
    getPdfOutline: (fileId: string): Promise<IpcResult<PdfOutlineEntry[]>> => ipcRenderer.invoke(IPC.file.getPdfOutline, fileId),
    // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — PDF's own real
    // selectable text layer + highlight-annotation direct edit; see
    // `FileService.getPdfTextLayer()`/`addPdfHighlight()`'s own doc
    // comments.
    getPdfTextLayer: (fileId: string, pageIndex: number): Promise<IpcResult<PdfTextLayerChar[]>> =>
      ipcRenderer.invoke(IPC.file.getPdfTextLayer, fileId, pageIndex),
    addPdfHighlight: (
      fileId: string,
      pageIndex: number,
      quadsFrac: { xFrac0: number; yFrac0: number; xFrac1: number; yFrac1: number }[],
      color?: { r: number; g: number; b: number; a: number },
    ): Promise<IpcResult<FileVersionDto>> => ipcRenderer.invoke(IPC.file.addPdfHighlight, fileId, pageIndex, quadsFrac, color),
    acceptChange: (changeSetId: string): Promise<IpcResult<ChangeSetDto>> => ipcRenderer.invoke(IPC.file.acceptChange, changeSetId),
    rejectChange: (changeSetId: string): Promise<IpcResult<ChangeSetDto>> => ipcRenderer.invoke(IPC.file.rejectChange, changeSetId),
    listVersions: (fileId: string): Promise<IpcResult<FileVersionDto[]>> => ipcRenderer.invoke(IPC.file.listVersions, fileId),
    restoreVersion: (fileId: string, versionId: string): Promise<IpcResult<FileVersionDto>> =>
      ipcRenderer.invoke(IPC.file.restoreVersion, fileId, versionId),
    undoTask: (taskId: string): Promise<IpcResult<UndoTaskResult>> => ipcRenderer.invoke(IPC.file.undoTask, taskId),
    renameFile: (fileId: string, newName: string): Promise<IpcResult<null>> => ipcRenderer.invoke(IPC.file.renameFile, fileId, newName),
    deleteFile: (fileId: string): Promise<IpcResult<null>> => ipcRenderer.invoke(IPC.file.deleteFile, fileId),
  },

  folder: {
    list: (): Promise<IpcResult<FolderListResult | null>> => ipcRenderer.invoke(IPC.folder.list),
    rename: (folderId: string, newName: string): Promise<IpcResult<null>> => ipcRenderer.invoke(IPC.folder.rename, folderId, newName),
    createChild: (parentFolderId: string, name: string): Promise<IpcResult<string>> =>
      ipcRenderer.invoke(IPC.folder.createChild, parentFolderId, name),
    createFile: (parentFolderId: string, name: string): Promise<IpcResult<string>> =>
      ipcRenderer.invoke(IPC.folder.createFile, parentFolderId, name),
    createFileOfKind: (parentFolderId: string, name: string, kind: FileKind): Promise<IpcResult<string>> =>
      ipcRenderer.invoke(IPC.folder.createFileOfKind, parentFolderId, name, kind),
    deleteFolder: (folderId: string): Promise<IpcResult<null>> => ipcRenderer.invoke(IPC.folder.deleteFolder, folderId),
  },
};

contextBridge.exposeInMainWorld('mazentas', api);

export type MazentasApi = typeof api;

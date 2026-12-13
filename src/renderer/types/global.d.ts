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
 * Mirrors `src/preload/index.ts`'s exposed `api` shape by hand rather than
 * importing it directly: that file imports `electron` (for
 * `contextBridge`/`ipcRenderer`), which the renderer's own tsconfig
 * deliberately excludes (no Node/Electron types — see
 * `tsconfig.renderer.json`, proving the renderer-can't-touch-Node rule at
 * the type layer, not just at runtime). Keeping this in sync with preload
 * when either changes is this file's whole job.
 */
declare global {
  interface Window {
    mazentas: {
      getVersion(): Promise<IpcResult<AppInfo>>;
      ping(): Promise<IpcResult<'pong'>>;
      auth: {
        login(email: string, password: string): Promise<IpcResult<AuthSession>>;
        signup(email: string, password: string, displayName: string): Promise<IpcResult<{ pendingActivation: true; email: string }>>;
        resendActivation(email: string): Promise<IpcResult<null>>;
        activate(email: string, code: string): Promise<IpcResult<AuthSession>>;
        forgotPasswordRequest(email: string): Promise<IpcResult<null>>;
        forgotPasswordVerify(email: string, code: string): Promise<IpcResult<null>>;
        forgotPasswordReset(email: string, code: string, newPassword: string): Promise<IpcResult<null>>;
        changePassword(oldPassword: string, newPassword: string): Promise<IpcResult<null>>;
        logout(): Promise<IpcResult<null>>;
        getSession(): Promise<IpcResult<AuthSession | null>>;
      };
      settings: {
        get<K extends SettingKey>(key: K): Promise<IpcResult<SettingsSnapshot[K]>>;
        set<K extends SettingKey>(key: K, value: SettingsSnapshot[K]): Promise<IpcResult<null>>;
      };
      chat: {
        listChannels(): Promise<IpcResult<ChannelSummary[]>>;
        listMessages(channelId: string): Promise<IpcResult<ChatMessage[]>>;
        send(channelId: string, text: string): Promise<IpcResult<SendMessageResult>>;
        onMessage(callback: (msg: ChatMessage) => void): () => void;
      };
      team: {
        list(): Promise<IpcResult<StaffSummary[]>>;
        getProfile(staffId: string): Promise<IpcResult<StaffProfile | null>>;
        switchBackupProvider(staffId: string, channelId: string): Promise<IpcResult<{ provider: Provider; tier: string } | null>>;
      };
      kho: {
        list(): Promise<IpcResult<KhoPackageSummary[]>>;
        getDetail(packageId: string): Promise<IpcResult<KhoPackageSummary | null>>;
        install(packageId: string, customName?: string): Promise<IpcResult<KhoInstallResult>>;
      };
      task: {
        get(taskId: string): Promise<IpcResult<TaskSummary | null>>;
        approve(taskId: string): Promise<IpcResult<TaskSummary>>;
        countActive(): Promise<IpcResult<number>>;
      };
      file: {
        chooseFolder(): Promise<IpcResult<string | null>>;
        open(fileId: string): Promise<IpcResult<FileOpenResult>>;
        saveDocument(
          fileId: string,
          paragraphs: FormattedRun[][],
          aligns: ParagraphAlign[],
          listTypes?: (ParagraphListType | null)[],
          newComments?: { paragraphIndex: number; text: string }[],
        ): Promise<IpcResult<FileVersionDto>>;
        setCellValue(fileId: string, sheetName: string, row: number, column: number, value: string): Promise<IpcResult<FileVersionDto>>;
        setSlideText(
          fileId: string,
          slideIndex: number,
          text: string,
          format?: { elementIndex?: number; bold?: boolean; italic?: boolean; fontFamily?: string },
        ): Promise<IpcResult<FileVersionDto>>;
        renderPdfPage(fileId: string, pageIndex: number, scale: number): Promise<IpcResult<PdfPageRender>>;
        searchPdfText(fileId: string, query: string): Promise<IpcResult<PdfSearchMatch[]>>;
        getPdfOutline(fileId: string): Promise<IpcResult<PdfOutlineEntry[]>>;
        getPdfTextLayer(fileId: string, pageIndex: number): Promise<IpcResult<PdfTextLayerChar[]>>;
        addPdfHighlight(
          fileId: string,
          pageIndex: number,
          quadsFrac: { xFrac0: number; yFrac0: number; xFrac1: number; yFrac1: number }[],
          color?: { r: number; g: number; b: number; a: number },
        ): Promise<IpcResult<FileVersionDto>>;
        acceptChange(changeSetId: string): Promise<IpcResult<ChangeSetDto>>;
        rejectChange(changeSetId: string): Promise<IpcResult<ChangeSetDto>>;
        listVersions(fileId: string): Promise<IpcResult<FileVersionDto[]>>;
        restoreVersion(fileId: string, versionId: string): Promise<IpcResult<FileVersionDto>>;
        undoTask(taskId: string): Promise<IpcResult<UndoTaskResult>>;
        renameFile(fileId: string, newName: string): Promise<IpcResult<null>>;
        deleteFile(fileId: string): Promise<IpcResult<null>>;
      };
      folder: {
        list(): Promise<IpcResult<FolderListResult | null>>;
        rename(folderId: string, newName: string): Promise<IpcResult<null>>;
        createChild(parentFolderId: string, name: string): Promise<IpcResult<string>>;
        createFile(parentFolderId: string, name: string): Promise<IpcResult<string>>;
        createFileOfKind(parentFolderId: string, name: string, kind: FileKind): Promise<IpcResult<string>>;
        deleteFolder(folderId: string): Promise<IpcResult<null>>;
      };
    };
  }
}

export {};

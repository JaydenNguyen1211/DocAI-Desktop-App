import { dialog, type BrowserWindow, type IpcMain, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type {
  ChangeSetDto,
  FileOpenResult,
  FileVersionDto,
  FolderListResult,
  FormattedRun,
  IpcResult,
  ParagraphAlign,
  ParagraphListType,
  PdfOutlineEntry,
  PdfPageRender,
  PdfSearchMatch,
  PdfTextLayerChar,
  UndoTaskResult,
} from '@shared/types';
import type { FileService } from '../services/file-service';
import type { SettingsService } from '../services/settings-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.file');

const emptyArgsSchema = z.tuple([]);
const fileIdArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);
const changeSetIdArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);
const restoreArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().min(1).max(200)]);
const renameArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().min(1).max(255)]);
// Phase 5 (restarted) Round 4 — real direct-edit save args: a fileId plus
// the boss's own current paragraph/run array (see `FormattedRun`'s own doc
// comment). Bounded generously (not tightly, since a real document can
// genuinely have many paragraphs/runs) purely as a sanity ceiling against a
// malformed/hostile payload, same spirit as every other handler's own
// `.max(...)` bounds in this file.
const formattedRunSchema = z.object({
  text: z.string().max(20_000),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  // Round 5 — real run-level font-family/size (see `FormattedRun`'s own doc
  // comment). Bounded generously, same sanity-ceiling spirit as every other
  // field here: a font name is never remotely close to 200 chars, and a
  // half-point size above 1 full page (1440 half-points = 720pt) is already
  // absurd for any real document.
  fontFamily: z.string().max(200).optional(),
  fontSizeHalfPoints: z.number().int().min(1).max(1440).optional(),
});
const paragraphAlignSchema = z.enum(['left', 'center', 'right']);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — real bullet/
// numbered list toggling + real comment insert, both appended at the end
// of `saveDocument`'s own args tuple (same "every pre-existing call site
// keeps compiling" reasoning Round 5's own `aligns` addition used) — see
// `FileService.saveDirectEdit()`'s own doc comment for what each does.
const paragraphListTypeSchema = z.enum(['bullet', 'number']).nullable();
const newCommentSchema = z.object({
  paragraphIndex: z.number().int().min(0).max(20_000),
  text: z.string().trim().min(1).max(20_000),
});
const saveDocumentArgsSchema = z.tuple([
  z.string().trim().min(1).max(200),
  z.array(z.array(formattedRunSchema).max(500)).max(20_000),
  z.array(paragraphAlignSchema).max(20_000),
  z.array(paragraphListTypeSchema).max(20_000),
  z.array(newCommentSchema).max(500),
]);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — Excel's own
// `setCellValue` args: a fileId, the real `xlsx-gateway` sheet name, a
// 0-based row/column pair (bounded generously against a malformed/hostile
// payload, same sanity-ceiling spirit as every other bound in this file —
// a real worksheet can genuinely have many rows/columns but never
// millions), and the new cell text.
const setCellValueArgsSchema = z.tuple([
  z.string().trim().min(1).max(200),
  z.string().trim().min(1).max(200),
  z.number().int().min(0).max(1_000_000),
  z.number().int().min(0).max(20_000),
  z.string().max(20_000),
]);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — PowerPoint's own
// `setSlideText` args: a fileId, a 0-based slide index, and the slide's
// new primary-text-element text.
// Round 4 — a 4th arg carries genoffice checklist items 11/21/22: which
// top-level element on the slide to target (genoffice's own per-element
// `sourceId` addressing, see `FileService.applySlideTextEdit()`'s own doc
// comment), plus the edit overlay's own inline bold/italic/font-family
// controls. Always present (the renderer defaults to `{}` when nothing
// changed) so the tuple shape stays a fixed length, same convention every
// other arg schema in this file already uses.
const setSlideTextFormatSchema = z.object({
  elementIndex: z.number().int().min(0).max(20_000).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  fontFamily: z.string().max(200).optional(),
});
const setSlideTextArgsSchema = z.tuple([
  z.string().trim().min(1).max(200),
  z.number().int().min(0).max(20_000),
  z.string().max(20_000),
  setSlideTextFormatSchema,
]);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 2 — the real PDF page-
// raster viewer's own render-one-page args: a fileId, a 0-based page index,
// and a render scale (PDFium's own device-pixel multiplier on the page's
// real point size — bounded to a sane zoom range, same sanity-ceiling
// spirit as every other bound in this file; genoffice's own real viewer
// caps zoom similarly, see `view-state.ts`).
const renderPdfPageArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.number().int().min(0).max(100_000), z.number().min(0.1).max(8)]);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 5 — PDF's own real
// text-search args: a fileId plus the raw query string (bounded generously,
// same sanity-ceiling spirit as every other bound in this file — a real
// search box's own query is never remotely close to 500 chars).
const searchPdfTextArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().max(500)]);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — PDF's own real
// outline/bookmarks tree args: just a fileId, same shape every other
// read-only per-file handler in this file already uses.
const getPdfOutlineArgsSchema = fileIdArgsSchema;
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — PDF's own real
// text-layer args: a fileId plus a 0-based page index, same shape
// `renderPdfPageArgsSchema` already uses for the two args they share.
const getPdfTextLayerArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.number().int().min(0).max(100_000)]);
// Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — real highlight-
// annotation args: a fileId, a 0-based page index, the boss's own real
// selection quads (one axis-aligned fraction box per visually distinct
// line, bounded generously — a single selection spanning hundreds of lines
// is already an absurd amount of text to highlight at once, same sanity-
// ceiling spirit as every other bound in this file), and an optional
// explicit color override (genoffice's own real highlight-color picker is
// deferred this round, disclosed in `docs/TEST_RESULTS.md` — this arg
// exists so a future round's color picker has somewhere to plug in without
// another IPC-shape change).
const highlightFracQuadSchema = z.object({
  xFrac0: z.number().min(-1).max(2),
  yFrac0: z.number().min(-1).max(2),
  xFrac1: z.number().min(-1).max(2),
  yFrac1: z.number().min(-1).max(2),
});
const highlightColorSchema = z.object({
  r: z.number().int().min(0).max(255),
  g: z.number().int().min(0).max(255),
  b: z.number().int().min(0).max(255),
  a: z.number().int().min(0).max(255),
});
const addPdfHighlightArgsSchema = z.tuple([
  z.string().trim().min(1).max(200),
  z.number().int().min(0).max(100_000),
  z.array(highlightFracQuadSchema).min(1).max(500),
  highlightColorSchema.optional(),
]);

/**
 * Phase 5 (restarted) — real file open/accept/reject/version IPC, backed by
 * `FileService`'s vendored-engine reads/writes. `chooseFolder` is the only
 * handler here that isn't `FileService`'s own: it owns the native
 * `dialog.showOpenDialog` call and persists the result via
 * `SettingsService`, which `SettingsScreen`'s "Đổi thư mục" button and
 * `folder.list` both read back from — kept here rather than a third IPC
 * module since "choosing" a folder is conceptually a `file`-namespace
 * concern (it is a native file-system dialog), not folder-tree bookkeeping.
 */
export function registerFileIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, fileService: FileService, settingsService: SettingsService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.file.chooseFolder, async (event, ...rawArgs): Promise<IpcResult<string | null>> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.chooseFolder.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || result.filePaths.length === 0) return { ok: true, data: null };
    const chosen = result.filePaths[0] as string;
    settingsService.set('defaultFolder', chosen);
    return { ok: true, data: chosen };
  });

  ipcMain.handle(IPC.file.open, async (event, ...rawArgs): Promise<IpcResult<FileOpenResult>> => {
    const parsed = fileIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.open.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: await fileService.openFile(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.save, async (event, ...rawArgs): Promise<IpcResult<FileVersionDto>> => {
    const parsed = saveDocumentArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.save.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, paragraphs, aligns, listTypes, newComments] = parsed.data;
      return {
        ok: true,
        data: await fileService.saveDirectEdit(
          fileId,
          paragraphs as FormattedRun[][],
          aligns as ParagraphAlign[],
          listTypes as (ParagraphListType | null)[],
          newComments,
        ),
      };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.setCellValue, async (event, ...rawArgs): Promise<IpcResult<FileVersionDto>> => {
    const parsed = setCellValueArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.setCellValue.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, sheetName, row, column, value] = parsed.data;
      return { ok: true, data: await fileService.saveDirectEditCell(fileId, sheetName, row, column, value) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.setSlideText, async (event, ...rawArgs): Promise<IpcResult<FileVersionDto>> => {
    const parsed = setSlideTextArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.setSlideText.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, slideIndex, text, format] = parsed.data;
      return {
        ok: true,
        data: await fileService.saveDirectEditSlideText(fileId, slideIndex, text, format.elementIndex, {
          bold: format.bold,
          italic: format.italic,
          fontFamily: format.fontFamily,
        }),
      };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.renderPdfPage, async (event, ...rawArgs): Promise<IpcResult<PdfPageRender>> => {
    const parsed = renderPdfPageArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.renderPdfPage.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, pageIndex, scale] = parsed.data;
      return { ok: true, data: await fileService.renderPdfPage(fileId, pageIndex, scale) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.searchPdfText, async (event, ...rawArgs): Promise<IpcResult<PdfSearchMatch[]>> => {
    const parsed = searchPdfTextArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.searchPdfText.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, query] = parsed.data;
      return { ok: true, data: await fileService.searchPdfText(fileId, query) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.getPdfOutline, async (event, ...rawArgs): Promise<IpcResult<PdfOutlineEntry[]>> => {
    const parsed = getPdfOutlineArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.getPdfOutline.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId] = parsed.data;
      return { ok: true, data: await fileService.getPdfOutline(fileId) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.getPdfTextLayer, async (event, ...rawArgs): Promise<IpcResult<PdfTextLayerChar[]>> => {
    const parsed = getPdfTextLayerArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.getPdfTextLayer.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, pageIndex] = parsed.data;
      return { ok: true, data: await fileService.getPdfTextLayer(fileId, pageIndex) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.addPdfHighlight, async (event, ...rawArgs): Promise<IpcResult<FileVersionDto>> => {
    const parsed = addPdfHighlightArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.addPdfHighlight.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [fileId, pageIndex, quadsFrac, color] = parsed.data;
      return { ok: true, data: await fileService.addPdfHighlight(fileId, pageIndex, quadsFrac, color) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.acceptChange, async (event, ...rawArgs): Promise<IpcResult<ChangeSetDto>> => {
    const parsed = changeSetIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.acceptChange.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [changeSetId] = parsed.data;
      return { ok: true, data: await fileService.acceptChangeSet(changeSetId) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.rejectChange, (event, ...rawArgs): IpcResult<ChangeSetDto> => {
    const parsed = changeSetIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.rejectChange.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: fileService.rejectChangeSet(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.listVersions, (event, ...rawArgs): IpcResult<FileVersionDto[]> => {
    const parsed = fileIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.listVersions.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: fileService.listVersions(...parsed.data) };
  });

  ipcMain.handle(IPC.file.restoreVersion, (event, ...rawArgs): IpcResult<FileVersionDto> => {
    const parsed = restoreArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.restoreVersion.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: fileService.restoreVersion(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.undoTask, async (event, ...rawArgs): Promise<IpcResult<UndoTaskResult>> => {
    const parsed = fileIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.undoTask.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: await fileService.undoTask(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.renameFile, (event, ...rawArgs): IpcResult<null> => {
    const parsed = renameArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.renameFile.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      fileService.renameFile(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.file.deleteFile, (event, ...rawArgs): IpcResult<null> => {
    const parsed = fileIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.file.deleteFile.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    fileService.deleteFile(...parsed.data);
    return { ok: true, data: null };
  });
}

// Keeps `FolderListResult` imported for IDE/type-surface discoverability
// alongside the other Phase 5 DTOs this module re-touches; not otherwise
// referenced in this file's own handlers (folder.ts owns that channel).
export type { FolderListResult as _FolderListResultReexportCheck };

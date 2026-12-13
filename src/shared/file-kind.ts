import type { FileKind } from './types';

/**
 * Phase 5 (restarted) — single extension→kind mapping shared by main
 * (`FolderService`/`FileService`, to decide which vendored genoffice engine
 * opens a file) and renderer (`FolderTree`/`EditorScreen`, to decide which
 * `--accent-*` token/icon a file gets). Kept here, not duplicated, so both
 * sides agree at compile time — same convention `src/shared/types.ts`
 * already documents for `FileKind` itself.
 */
export function fileKindForName(name: string): FileKind {
  const dot = name.lastIndexOf('.');
  const ext = dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
  switch (ext) {
    case 'doc':
    case 'docx':
    case 'txt':
    case 'md':
      return 'word';
    case 'xls':
    case 'xlsx':
    case 'csv':
      return 'excel';
    case 'ppt':
    case 'pptx':
      return 'ppt';
    case 'pdf':
      return 'pdf';
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
    case 'svg':
      return 'image';
    default:
      return 'other';
  }
}

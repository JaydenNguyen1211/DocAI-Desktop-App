import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { FileKind, FolderListResult, FolderNode } from '@shared/types';
import { t } from '../locales';
import { useWorkspaceStore } from '../store/workspace-store';
import './folder-tree.css';

/**
 * Phase 5 (restarted) — design frame E10's real folder tree. Replaces the
 * `Sidebar.tsx` "Thư mục" rail's Phase 1–4 placeholder block with a real
 * `fs`-backed tree (`folder.list`), right-click context menu (verified
 * directly against `project/DocAI UI v4 - Electron.dc.html`'s frame `#f10-6`
 * by an earlier round of this same phase — 4 items, in order: "File mới
 * trong {folder}" → "Thư mục con" → "Đổi tên" → "Xoá…" for a folder row;
 * "Đổi tên"/"Xoá…" only for a file row), inline rename/create (Enter
 * commits, Esc cancels, EC-19 duplicate-name shown inline), and delete
 * (two-step inline confirm, never immediate).
 *
 * Fresh this round (no `docai/`/`electron/` equivalent to port — neither
 * ever built a folder browser, per Phase 5 Round 1's own audit, still true).
 */

type MenuTarget = { kind: 'folder'; id: string; name: string } | { kind: 'file'; id: string; name: string };
// Each variant's `kind` is a single literal (not a grouped union like
// `'renameFolder' | 'renameFile'`) so sequential `edit.kind === '...'`
// narrowing in `commitEdit()`'s if/else-if chain stays reliable — a grouped
// multi-literal discriminant per variant left TypeScript unable to fully
// eliminate the rename variant by the final `else` branch.
type EditMode =
  | { kind: 'renameFolder'; targetId: string; value: string; error?: string }
  | { kind: 'renameFile'; targetId: string; value: string; error?: string }
  | { kind: 'createChild'; parentId: string; value: string; error?: string };

/** The 3 kinds design frame `#f10-4`'s own "Loại file" tile picker offers —
 * never `pdf`/`image`/`other`, which aren't things a boss creates blank. */
const NEW_FILE_KINDS: readonly FileKind[] = ['word', 'excel', 'ppt'];

function defaultNameForKind(kind: FileKind): string {
  if (kind === 'word') return t('folder.newFileDefaultWord');
  if (kind === 'excel') return t('folder.newFileDefaultExcel');
  return t('folder.newFileDefaultPpt');
}

interface NewFileDialogState {
  parentId: string;
  parentName: string;
  kind: FileKind;
  name: string;
  error?: string;
}

export function FolderTree(): ReactNode {
  const openFile = useWorkspaceStore((s) => s.openFile);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);

  const [result, setResult] = useState<FolderListResult | null>(null);
  const [missing, setMissing] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; target: MenuTarget } | null>(null);
  const [edit, setEdit] = useState<EditMode | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<MenuTarget | null>(null);
  const [newFileDialog, setNewFileDialog] = useState<NewFileDialogState | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  async function reload(): Promise<void> {
    const res = await window.mazentas.folder.list();
    if (res.ok) {
      setResult(res.data);
      setMissing(false);
    } else {
      setResult(null);
      setMissing(true);
    }
  }

  useEffect(() => {
    void (async () => {
      await reload();
    })();
  }, []);

  // Focuses the inline rename/create input as soon as it mounts — keyed off
  // a single derived string (not `edit` itself, which is a fresh object on
  // every keystroke and would re-focus on every character typed) so the
  // dependency array stays a plain variable, not an inline expression.
  const editIdentity = edit ? `${edit.kind}:${'targetId' in edit ? edit.targetId : edit.parentId}` : null;
  useEffect(() => {
    editInputRef.current?.focus();
    editInputRef.current?.select();
  }, [editIdentity]);

  async function chooseFolder(): Promise<void> {
    const res = await window.mazentas.file.chooseFolder();
    if (res.ok && res.data) await reload();
  }

  function toggle(id: string): void {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openMenu(e: ReactMouseEvent, target: MenuTarget): void {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, target });
  }

  function startRename(target: MenuTarget): void {
    setMenu(null);
    setEdit(target.kind === 'folder' ? { kind: 'renameFolder', targetId: target.id, value: target.name } : { kind: 'renameFile', targetId: target.id, value: target.name });
  }

  function startCreateChild(folderId: string): void {
    setMenu(null);
    setEdit({ kind: 'createChild', parentId: folderId, value: '' });
  }

  /** Design frame `#f10-4`'s "Tạo file mới" dialog, opened from `#f10-6`'s
   * own "File mới trong {folder}" context-menu item — a real kind picker +
   * name field, not the plain inline name box `createChild`/rename still
   * use (those have no "which format?" question to answer). */
  function startCreateFile(folderId: string, folderName: string): void {
    setMenu(null);
    setNewFileDialog({ parentId: folderId, parentName: folderName, kind: 'word', name: defaultNameForKind('word') });
  }

  function cancelEdit(): void {
    setEdit(null);
  }

  function cancelNewFileDialog(): void {
    setNewFileDialog(null);
  }

  async function commitNewFileDialog(): Promise<void> {
    if (!newFileDialog) return;
    const name = newFileDialog.name.trim();
    if (!name) return;
    const res = await window.mazentas.folder.createFileOfKind(newFileDialog.parentId, name, newFileDialog.kind);
    if (res.ok) {
      setExpanded((prev) => new Set(prev).add(newFileDialog.parentId));
      setNewFileDialog(null);
      await reload();
      openFile(res.data);
    } else {
      // Always a file-name collision here (this dialog only ever creates a
      // file) — see `commitEdit()`'s own EC-19 note on why the noun matters.
      setNewFileDialog({
        ...newFileDialog,
        error: res.error?.message === 'duplicate_name' ? t('folder.duplicateName', { kind: t('folder.entryKindFile'), name }) : res.error?.message,
      });
    }
  }

  async function commitEdit(): Promise<void> {
    if (!edit) return;
    const name = edit.value.trim();
    if (!name) {
      cancelEdit();
      return;
    }
    let res: { ok: boolean; error?: { message: string } };
    if (edit.kind === 'renameFolder') {
      res = await window.mazentas.folder.rename(edit.targetId, name);
    } else if (edit.kind === 'renameFile') {
      res = await window.mazentas.file.renameFile(edit.targetId, name);
    } else {
      res = await window.mazentas.folder.createChild(edit.parentId, name);
    }
    if (res.ok) {
      if (edit.kind === 'createChild') {
        setExpanded((prev) => new Set(prev).add(edit.parentId));
      }
      setEdit(null);
      await reload();
    } else {
      // EC-19 — the design's own frame `#f10-9` names which kind of entry
      // collided ("Đã có thư mục ... " vs. "Đã có file ..."), not a bare
      // "Đã có ...". `renameFile` is the only variant of this union that's
      // ever about a *file* name; `renameFolder`/`createChild` are both
      // about a folder name (naming/creating a subfolder).
      const entryKind = edit.kind === 'renameFile' ? t('folder.entryKindFile') : t('folder.entryKindFolder');
      setEdit({ ...edit, error: res.error?.message === 'duplicate_name' ? t('folder.duplicateName', { kind: entryKind, name }) : res.error?.message });
    }
  }

  async function confirmDelete(target: MenuTarget): Promise<void> {
    if (target.kind === 'folder') await window.mazentas.folder.deleteFolder(target.id);
    else await window.mazentas.file.deleteFile(target.id);
    setDeleteConfirm(null);
    await reload();
  }

  function renderEditBox(onCommit: () => void): ReactNode {
    if (!edit) return null;
    return (
      <div className="mz-ft-edit">
        <input
          ref={editInputRef}
          className="mz-ft-input"
          value={edit.value}
          onChange={(e) => setEdit({ ...edit, value: e.target.value, error: undefined } as EditMode)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onCommit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancelEdit();
            }
          }}
          onBlur={() => {
            // Esc keeps the old name; blur without Enter is treated the same
            // way (no silent partial-rename), matching the design's own
            // "Esc giữ tên cũ" copy.
            cancelEdit();
          }}
        />
        {edit.error ? <div className="mz-ft-error">{edit.error}</div> : null}
      </div>
    );
  }

  function renderNode(node: FolderNode, depth: number): ReactNode {
    if (node.type === 'folder') {
      const isOpen = expanded.has(node.id);
      const isEditingThis = edit && 'targetId' in edit && edit.targetId === node.id && edit.kind === 'renameFolder';
      const isDeletingThis = deleteConfirm?.kind === 'folder' && deleteConfirm.id === node.id;
      return (
        <div key={node.id}>
          {isEditingThis ? (
            <div style={{ paddingLeft: depth * 14 }}>{renderEditBox(() => void commitEdit())}</div>
          ) : isDeletingThis ? (
            <div className="mz-ft-row mz-ft-confirm" style={{ paddingLeft: depth * 14 }}>
              <span>{t('folder.deleteConfirm')}</span>
              <button type="button" className="mz-ft-confirm-btn" onClick={() => void confirmDelete(deleteConfirm)}>
                {t('folder.delete')}
              </button>
              <button type="button" className="mz-ft-confirm-btn" onClick={() => setDeleteConfirm(null)}>
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="mz-ft-row mz-ft-folder"
              style={{ paddingLeft: depth * 14 }}
              onClick={() => toggle(node.id)}
              onContextMenu={(e) => openMenu(e, { kind: 'folder', id: node.id, name: node.name })}
            >
              <span className={`mz-ft-caret ${isOpen ? 'open' : ''}`}>▸</span>
              <span className="mz-ft-name">{node.name}</span>
            </button>
          )}
          {isOpen && edit?.kind === 'createChild' && edit.parentId === node.id ? (
            <div style={{ paddingLeft: (depth + 1) * 14 }}>{renderEditBox(() => void commitEdit())}</div>
          ) : null}
          {isOpen ? node.children.map((child) => renderNode(child, depth + 1)) : null}
        </div>
      );
    }
    const isEditingThis = edit && 'targetId' in edit && edit.targetId === node.id && edit.kind === 'renameFile';
    const isDeletingThis = deleteConfirm?.kind === 'file' && deleteConfirm.id === node.id;
    if (isEditingThis) {
      return <div key={node.id} style={{ paddingLeft: depth * 14 }}>{renderEditBox(() => void commitEdit())}</div>;
    }
    if (isDeletingThis) {
      return (
        <div key={node.id} className="mz-ft-row mz-ft-confirm" style={{ paddingLeft: depth * 14 }}>
          <span>{t('folder.deleteConfirm')}</span>
          <button type="button" className="mz-ft-confirm-btn" onClick={() => void confirmDelete(deleteConfirm)}>
            {t('folder.delete')}
          </button>
          <button type="button" className="mz-ft-confirm-btn" onClick={() => setDeleteConfirm(null)}>
            {t('common.cancel')}
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        key={node.id}
        className={`mz-ft-row mz-ft-file ${activeFileId === node.id ? 'on' : ''}`}
        style={{ paddingLeft: depth * 14 }}
        onClick={() => openFile(node.id)}
        onContextMenu={(e) => openMenu(e, { kind: 'file', id: node.id, name: node.name })}
      >
        <span className="mz-ft-tile" data-doctype={node.fileKind} />
        <span className="mz-ft-name">{node.name}</span>
      </button>
    );
  }

  if (missing) {
    return (
      <div className="mz-ft-empty">
        <div className="mz-ft-empty-title">{t('folder.missingTitle')}</div>
        <div>{t('folder.missingBody')}</div>
        <button type="button" className="mz-ft-choose-btn" onClick={() => void chooseFolder()}>
          {t('folder.chooseAgainButton')}
        </button>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="mz-ft-empty">
        <div className="mz-ft-empty-title">{t('folder.emptyTitle')}</div>
        <div>{t('folder.emptyBody')}</div>
        <button type="button" className="mz-ft-choose-btn" onClick={() => void chooseFolder()}>
          {t('folder.chooseButton')}
        </button>
      </div>
    );
  }

  const rootTarget: MenuTarget = { kind: 'folder', id: result.rootFolderId, name: result.rootPath };
  const isCreatingAtRoot = edit && 'parentId' in edit && edit.parentId === result.rootFolderId;

  return (
    <div className="mz-ft" onClick={() => setMenu(null)}>
      <div className="mz-ft-tree" onContextMenu={(e) => openMenu(e, rootTarget)}>
        {result.nodes.map((node) => renderNode(node, 0))}
        {isCreatingAtRoot ? renderEditBox(() => void commitEdit()) : null}
      </div>

      {menu ? (
        <>
          <div className="mz-ft-menu-scrim" onClick={() => setMenu(null)} />
          <div className="mz-ft-menu" style={{ left: menu.x, top: menu.y }}>
            {menu.target.kind === 'folder' ? (
              <button type="button" onClick={() => startCreateFile(menu.target.id, menu.target.name)}>
                {t('folder.newFileIn', { folder: menu.target.name })}
              </button>
            ) : null}
            {menu.target.kind === 'folder' ? (
              <button type="button" onClick={() => startCreateChild(menu.target.id)}>
                {t('folder.newSubfolder')}
              </button>
            ) : null}
            {menu.target.id !== result.rootFolderId ? (
              <>
                <button type="button" onClick={() => startRename(menu.target)}>
                  {t('folder.rename')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirm(menu.target);
                    setMenu(null);
                  }}
                >
                  {t('folder.delete')}
                </button>
              </>
            ) : null}
          </div>
        </>
      ) : null}

      {newFileDialog ? (
        <div className="mz-ft-newfile-scrim" onClick={() => cancelNewFileDialog()}>
          <div className="mz-ft-newfile-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mz-ft-newfile-title">{t('folder.newFileDialogTitle')}</div>

            <div className="mz-ft-newfile-field-label">{t('folder.newFileDialogKindLabel')}</div>
            <div className="mz-ft-newfile-kinds">
              {NEW_FILE_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={`mz-ft-newfile-kind ${newFileDialog.kind === kind ? 'on' : ''}`}
                  onClick={() =>
                    setNewFileDialog((prev) => (prev ? { ...prev, kind, name: defaultNameForKind(kind), error: undefined } : prev))
                  }
                >
                  <span className="mz-ft-newfile-kind-tile" data-doctype={kind}>
                    {kind === 'word' ? 'W' : kind === 'excel' ? 'X' : 'P'}
                  </span>
                </button>
              ))}
            </div>

            <div className="mz-ft-newfile-field-label">{t('folder.newFileDialogNameLabel')}</div>
            <input
              className="mz-ft-newfile-input"
              value={newFileDialog.name}
              autoFocus
              onChange={(e) => setNewFileDialog((prev) => (prev ? { ...prev, name: e.target.value, error: undefined } : prev))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void commitNewFileDialog();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelNewFileDialog();
                }
              }}
            />
            {newFileDialog.error ? <div className="mz-ft-error">{newFileDialog.error}</div> : null}

            <div className="mz-ft-newfile-save-label">{t('folder.newFileDialogSaveLabel', { folder: newFileDialog.parentName })}</div>

            <div className="mz-ft-newfile-actions">
              <button type="button" className="mz-btn" onClick={() => cancelNewFileDialog()}>
                {t('common.cancel')}
              </button>
              <button type="button" className="mz-btn mz-btn-pri" onClick={() => void commitNewFileDialog()}>
                {t('folder.newFileDialogCreate')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

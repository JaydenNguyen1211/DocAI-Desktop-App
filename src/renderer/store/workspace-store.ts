import { create } from 'zustand';

/**
 * Phase 3 — sidebar/chat navigation state (design frames E5, Đội S1–S3).
 *
 * The sidebar's 3 modes (Chat/Thư mục/Đội — SPEC.md §6) only change what the
 * **left rail** lists (channels vs. a folder tree vs. the staff roster) —
 * they do not gate what the main pane shows. This reading comes from the
 * design artifact itself, not a guess: `Mazentas - Đội nhân viên AI.dc.html`'s
 * S1–S3 sections all keep the "Đội" seg button visually selected while the
 * main pane still shows the "Cả đội" chat — if selecting "Đội" replaced the
 * main pane with something else, those sections couldn't be showing chat
 * screenshots while that tab is active. See
 * docs/IMPLEMENTATION_PLAN.md's Phase 3 design-fidelity notes for the full
 * reasoning (flagged there, not re-litigated per file).
 */
export type SidebarMode = 'chat' | 'folder' | 'team';

interface WorkspaceStoreState {
  sidebarMode: SidebarMode;
  /** `null` = no channel open yet → main pane shows the Home screen (E2/E3). */
  activeChannelId: string | null;
  /** Phase 5 (restarted) — `null` = no file open → main pane falls back to
   * whatever `activeChannelId`/Home would otherwise show. Deliberately a
   * *separate* field from `activeChannelId`, not a union — opening a file
   * from `FolderTree` does **not** clear whichever channel was last open
   * (so switching back to Chat mode without picking a new channel lands
   * where the boss left off), matching this file's own established
   * "sidebar mode is rail-only, never a main-pane gate" rule: picking
   * "Thư mục" in the rail must not, by itself, force the main pane into
   * the editor — only actually opening a file does. */
  activeFileId: string | null;
  /** Team sidebar mode's own roster↔Kho toggle (design S1's "Kho vẫn còn —
   * Ai thích tự xem thì mở trang Kho nhân viên"); no design frame makes Kho
   * a `sidebarMode` of its own, so it nests inside `team` mode's main
   * content instead of adding a 4th sidebar mode SPEC.md §6 never lists. */
  khoOpen: boolean;
  setSidebarMode(mode: SidebarMode): void;
  openChannel(channelId: string): void;
  openFile(fileId: string): void;
  closeFile(): void;
  openKho(): void;
  closeKho(): void;
}

export const useWorkspaceStore = create<WorkspaceStoreState>((set) => ({
  sidebarMode: 'chat',
  activeChannelId: null,
  activeFileId: null,
  khoOpen: false,
  setSidebarMode: (mode) => set({ sidebarMode: mode }),
  // Opening a channel (from either the Chat or Đội rail) always switches
  // back to the Chat rail, closes Kho, and leaves the editor — matching
  // clicking a DM entry in design frame S1/S3.
  openChannel: (channelId) => set({ activeChannelId: channelId, activeFileId: null, sidebarMode: 'chat', khoOpen: false }),
  // Phase 5 (restarted) — opening a file from `FolderTree` deliberately does
  // *not* touch `sidebarMode`/`khoOpen` (see `activeFileId`'s own doc
  // comment above) — only `WorkspaceScreen`'s main-pane branch reacts to it.
  openFile: (fileId) => set({ activeFileId: fileId }),
  closeFile: () => set({ activeFileId: null }),
  // Opening Kho (from the Đội rail's own "Khám phá Kho" button — the only
  // entry point since Kathy's gated UI-fidelity cycle Round 2 replaced
  // Home's starter chips with the design's exact 3, which don't include a
  // Kho-explore chip) always switches to the Đội rail too — otherwise
  // `WorkspaceScreen`'s `sidebarMode === 'team' && khoOpen` main-pane check
  // would never show `KhoFlow`.
  openKho: () => set({ khoOpen: true, sidebarMode: 'team' }),
  closeKho: () => set({ khoOpen: false }),
}));

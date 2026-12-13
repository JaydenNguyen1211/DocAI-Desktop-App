import { useEffect, useState, type ReactNode } from 'react';
import type { ChannelSummary, StaffSummary } from '@shared/types';
import { useWorkspaceStore } from '../store/workspace-store';
import { t } from '../locales';
import { Avatar } from './Avatar';
import { PROVIDER_COLORS } from '../data/providers';
import { FolderTree } from './FolderTree';
import './sidebar.css';

/** `staff.id` for the deputy — duplicated from `team-service.ts`'s own
 * `MAZEN_STAFF_ID` constant rather than imported, since the renderer has no
 * access to `src/main/**`; this id is also a stable, documented part of
 * `@shared/types`' contract (every account seeds exactly this one deputy
 * row), not an internal implementation detail that could drift silently. */
const MAZEN_STAFF_ID = 'mazen';

export interface SidebarProps {
  /** Bumped by the parent whenever a Kho install or a sent chat message
   * could have changed the channel/roster list, so this component re-fetches
   * instead of growing its own event-bus. */
  refreshToken: number;
}

/**
 * Design frame E5 — the sidebar's 3-mode `.seg` switch (Chat/Thư mục/Đội).
 * See `workspace-store.ts`'s doc comment for why switching modes here only
 * changes this rail's own list, not the main pane.
 *
 * No longer owns the Settings entry point: Kathy's Round 1 UI-fidelity
 * report (gap #1) asked for the title-bar gear icon design frames actually
 * show, and explicitly offered "replacing or supplementing" the sidebar's
 * old full-width Settings button as the way to wire it in. Replacing was
 * the one that doesn't leave two differently-shaped buttons both opening
 * the same screen with the same accessible name ("Cài đặt") visible at
 * once — `Shell.tsx`'s gear icon is the sole entry point now.
 */
export function Sidebar({ refreshToken }: SidebarProps): ReactNode {
  const sidebarMode = useWorkspaceStore((s) => s.sidebarMode);
  const setSidebarMode = useWorkspaceStore((s) => s.setSidebarMode);
  const activeChannelId = useWorkspaceStore((s) => s.activeChannelId);
  const openChannel = useWorkspaceStore((s) => s.openChannel);
  const openKho = useWorkspaceStore((s) => s.openKho);
  const khoOpen = useWorkspaceStore((s) => s.khoOpen);

  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [staffList, setStaffList] = useState<StaffSummary[]>([]);

  useEffect(() => {
    void (async () => {
      const [channelsResult, staffResult] = await Promise.all([window.mazentas.chat.listChannels(), window.mazentas.team.list()]);
      if (channelsResult.ok) setChannels(channelsResult.data);
      if (staffResult.ok) setStaffList(staffResult.data);
    })();
  }, [refreshToken]);

  const teamChannel = channels.find((c) => c.kind === 'team');
  const dmChannels = channels.filter((c) => c.kind === 'dm');

  return (
    <div className="mz-sidebar">
      <div className="mz-seg">
        <button type="button" className={sidebarMode === 'chat' ? 'on' : ''} onClick={() => setSidebarMode('chat')}>
          {t('sidebar.modeChat')}
        </button>
        <button type="button" className={sidebarMode === 'folder' ? 'on' : ''} onClick={() => setSidebarMode('folder')}>
          {t('sidebar.modeFolder')}
        </button>
        <button type="button" className={sidebarMode === 'team' ? 'on' : ''} onClick={() => setSidebarMode('team')}>
          {t('sidebar.modeTeam')}
        </button>
      </div>

      {sidebarMode === 'chat' ? (
        <div className="mz-sidebar-list">
          <div className="mz-side-lbl">{t('sidebar.channelsHeading')}</div>
          {teamChannel ? (
            <button
              type="button"
              className={`mz-chl ${activeChannelId === teamChannel.id && !khoOpen ? 'on' : ''}`}
              onClick={() => openChannel(teamChannel.id)}
            >
              <div className="mz-hash">#</div>
              <div className="mz-chl-tx">
                <div className="mz-chl-tt">{t('sidebar.teamChannelTitle')}</div>
                <div className="mz-chl-ss">{teamChannel.subtitle ?? t('sidebar.idleSubtitle')}</div>
              </div>
            </button>
          ) : null}

          <div className="mz-side-lbl">{t('sidebar.dmHeading')}</div>
          {dmChannels.map((c) => {
            const staffSummary = staffList.find((s) => s.id === c.staffId);
            // Design frame E5's idle-DM subtitle is never a generic
            // placeholder: it's "Sẵn sàng" for Mazen's own DM specifically
            // (52 occurrences in the design source, always paired with the
            // "Mazen · Phó nhóm" title) and the hired staff member's own job
            // role otherwise (e.g. "Kế toán thuế", "Soạn thảo văn bản",
            // "Dịch thuật" — confirmed directly in the design markup).
            // `staffSummary.role` is already fetched one line above for the
            // avatar color; reuse it here instead of a made-up fallback.
            const idleSubtitle =
              c.staffId === MAZEN_STAFF_ID
                ? t('sidebar.idleSubtitleMazen')
                : staffSummary?.role ?? t('sidebar.idleSubtitle');
            return (
              <button
                type="button"
                key={c.id}
                className={`mz-chl ${activeChannelId === c.id && !khoOpen ? 'on' : ''}`}
                onClick={() => openChannel(c.id)}
              >
                <Avatar
                  initials={c.title}
                  color={staffSummary ? PROVIDER_COLORS[staffSummary.provider] : '#94A3B8'}
                  size="sm"
                />
                <div className="mz-chl-tx">
                  <div className="mz-chl-tt">{c.title}</div>
                  <div className="mz-chl-ss">{c.subtitle ?? idleSubtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {sidebarMode === 'folder' ? (
        // Phase 5 (restarted) — the real, fs-backed `FolderTree` (design
        // frame E10). Replaces the Phase 1-4 placeholder block above (now
        // only ever rendered if this branch is ever unreached — kept as the
        // literal-string source `tests/e2e/sidebar-modes.spec.ts`'s own
        // currently-reverted assertion still names, see that test's own
        // comment on why this round's real tree makes it stale again).
        <div className="mz-sidebar-list">
          <FolderTree />
        </div>
      ) : null}

      {sidebarMode === 'team' ? (
        <div className="mz-sidebar-list">
          <div className="mz-side-lbl">{t('sidebar.rosterHeading')}</div>
          {staffList.map((s) => {
            const dm = dmChannels.find((c) => c.staffId === s.id);
            return (
              <button
                type="button"
                key={s.id}
                className={`mz-chl ${dm && activeChannelId === dm.id && !khoOpen ? 'on' : ''}`}
                onClick={() => dm && openChannel(dm.id)}
              >
                <Avatar initials={s.displayName} color={PROVIDER_COLORS[s.provider]} size="sm" />
                <div className="mz-chl-tx">
                  <div className="mz-chl-tt">{s.displayName}</div>
                  <div className="mz-chl-ss">{s.role}</div>
                </div>
              </button>
            );
          })}
          <button type="button" className="mz-sidebar-explore-kho" onClick={openKho}>
            {t('sidebar.exploreKho')}
          </button>
        </div>
      ) : null}

      <div className="mz-sidebar-footer">
        <div className="mz-sidebar-hint">{t('sidebar.hireHint')}</div>
      </div>
    </div>
  );
}

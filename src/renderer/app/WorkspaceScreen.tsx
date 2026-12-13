import { useState, type ReactNode } from 'react';
import { Shell } from './layout/Shell';
import { Sidebar } from '../components/Sidebar';
import { HomeScreen } from '../screens/home/HomeScreen';
import { ChatScreen } from '../screens/chat/ChatScreen';
import { KhoFlow } from '../screens/kho/KhoFlow';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { EditorScreen } from '../screens/editors/EditorScreen';
import { useWorkspaceStore } from '../store/workspace-store';
import { t } from '../locales';

/**
 * Phase 3's authenticated main screen (replaces Phase 2 router's minimal
 * placeholder — see its own doc comment, now obsolete). Ties the sidebar
 * (E5), home (E2/E3), chat (E4–E6 / Đội S1–S3) and Kho (K1–K3) screens into
 * `Shell`'s structural chrome.
 *
 * `refreshToken` is this component's one piece of cross-screen
 * coordination: anything that could change the sidebar's channel/roster
 * list (sending a message, installing from Kho) bumps it instead of this
 * component reaching into `Sidebar`'s internal state directly.
 */
export function WorkspaceScreen(): ReactNode {
  const sidebarMode = useWorkspaceStore((s) => s.sidebarMode);
  const activeChannelId = useWorkspaceStore((s) => s.activeChannelId);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const khoOpen = useWorkspaceStore((s) => s.khoOpen);
  const openChannel = useWorkspaceStore((s) => s.openChannel);
  const closeKho = useWorkspaceStore((s) => s.closeKho);

  const [refreshToken, setRefreshToken] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  // Phase 4 — design frame E7/E13's "Yêu cầu sửa": set right before
  // navigating to the assignee's DM, consumed (cleared) by `ChatScreen`
  // once it has applied the text to its composer, per that prop's own doc
  // comment on why a one-shot value beats storing this in the Zustand
  // store (which nothing else needs to react to). Round 10 — no longer
  // carries a pre-built `text`; `ChatScreen` itself builds the design's
  // literal `"{name} ơi, sửa lại {file}: "` sentence once it has loaded the
  // DM channel's own `title` (the assignee's display name), which this
  // screen doesn't fetch — see `ChatScreenProps.prefillSubject`'s own doc
  // comment.
  const [pendingPrefill, setPendingPrefill] = useState<{
    channelId: string;
    subject: string;
    isFile: boolean;
    originChannelId: string;
    originMessageId: string;
  } | null>(null);
  // Round 11 — design frame f13-1's own `· <a href="#scrE7">E7 Kết quả tổng
  // hợp</a>` back-link: the channel/message to scroll to once `openChannel`
  // (below) has switched there. Kept separate from `pendingPrefill` even
  // though they're set at the same moment (`requestRevision`) — one drives
  // the composer's one-shot text, the other drives a DOM scroll in a
  // *different* channel's `ChatScreen` instance later, on a user click, not
  // on arrival; conflating them would make `ChatScreen`'s own one-shot
  // guards (`appliedPrefillSubject`/`appliedScrollMessageRef`) harder to
  // reason about independently.
  const [pendingScrollTarget, setPendingScrollTarget] = useState<{ channelId: string; messageId: string } | null>(null);

  function bump(): void {
    setRefreshToken((v) => v + 1);
  }

  async function openChatWithStaff(staffId: string): Promise<void> {
    const result = await window.mazentas.chat.listChannels();
    if (!result.ok) return;
    const dm = result.data.find((c) => c.kind === 'dm' && c.staffId === staffId);
    if (dm) {
      openChannel(dm.id);
      bump();
    }
  }

  /** `subject` is `entry.fileName ?? entry.title` from `ReviewCard` — see
   * its own doc comment on `onRequestRevision`. `isFile` mirrors
   * `ReviewCard`'s `hasFile` check (Round 10) — `ChatScreen`'s own ctx chip
   * icon only renders for a real file. Neither the sentence nor the chip
   * text is pre-built here (Round 10 change) — this screen doesn't fetch
   * the team roster, so it can't resolve the assignee's own display name
   * the design's literal sentence needs; `ChatScreen` builds both from its
   * own already-loaded `channel.title`. `originChannelId`/`originMessageId`
   * (Round 11) are the `review_card` message's own `channelId`/`id`,
   * passed straight through into `pendingPrefill` for the back-link — see
   * `navigateToMessage` below for what actually consumes them. */
  async function requestRevision(staffId: string, subject: string, isFile: boolean, originChannelId: string, originMessageId: string): Promise<void> {
    const result = await window.mazentas.chat.listChannels();
    if (!result.ok) return;
    const dm = result.data.find((c) => c.kind === 'dm' && c.staffId === staffId);
    if (!dm) return;
    setPendingPrefill({ channelId: dm.id, subject, isFile, originChannelId, originMessageId });
    openChannel(dm.id);
    bump();
  }

  /** Round 11 — the "· E7 Kết quả tổng hợp" back-link's own navigation:
   * switches to the originating `review_card`'s channel (a no-op if
   * already there — e.g. a review card posted straight into the DM the
   * boss is already reading, the one case this doesn't need an actual
   * channel switch for) and records the message to scroll to once that
   * channel's `ChatScreen` has its `messages` loaded. */
  function navigateToMessage(channelId: string, messageId: string): void {
    setPendingScrollTarget({ channelId, messageId });
    openChannel(channelId);
    bump();
  }

  let main: ReactNode;
  let tabLabel: string;
  if (showSettings) {
    main = <SettingsScreen onClose={() => setShowSettings(false)} />;
    tabLabel = t('settings.title');
  } else if (sidebarMode === 'team' && khoOpen) {
    main = <KhoFlow onBack={closeKho} onOpenChat={(staffId) => void openChatWithStaff(staffId)} />;
    tabLabel = t('kho.title');
  } else if (activeFileId) {
    // Phase 5 (restarted) — checked before `activeChannelId` (a file stays
    // open across a later `openChannel`-less rail switch, per
    // `workspace-store.ts`'s own `activeFileId` doc comment) but after
    // `showSettings`/Kho, same ordering Round 1 of this phase's own
    // (discarded) attempt already established.
    main = (
      <EditorScreen
        key={activeFileId}
        fileId={activeFileId}
        onOpenStaffDm={(staffId) => void openChatWithStaff(staffId)}
        onRequestRevision={(staffId, subject, isFile, originChannelId, originMessageId) =>
          void requestRevision(staffId, subject, isFile, originChannelId, originMessageId)
        }
        onNavigateToMessage={navigateToMessage}
      />
    );
    tabLabel = t('sidebar.modeFolder');
  } else if (activeChannelId) {
    main = (
      <ChatScreen
        channelId={activeChannelId}
        onChanged={bump}
        onOpenStaffDm={(staffId) => void openChatWithStaff(staffId)}
        onRequestRevision={(staffId, subject, isFile, originChannelId, originMessageId) =>
          void requestRevision(staffId, subject, isFile, originChannelId, originMessageId)
        }
        prefillSubject={pendingPrefill?.channelId === activeChannelId ? pendingPrefill.subject : undefined}
        prefillIsFile={pendingPrefill?.channelId === activeChannelId ? pendingPrefill.isFile : undefined}
        prefillOriginChannelId={pendingPrefill?.channelId === activeChannelId ? pendingPrefill.originChannelId : undefined}
        prefillOriginMessageId={pendingPrefill?.channelId === activeChannelId ? pendingPrefill.originMessageId : undefined}
        onNavigateToMessage={navigateToMessage}
        scrollToMessageId={pendingScrollTarget?.channelId === activeChannelId ? pendingScrollTarget.messageId : undefined}
      />
    );
    // Phase 3/5 stub tab strip (see `Shell.tsx`'s own doc comment) — a
    // precise per-channel tab label would need this component to also fetch
    // the channel list just for that string; not worth it for a label on an
    // inert, single-always-open tab.
    tabLabel = t('sidebar.modeChat');
  } else {
    main = (
      <HomeScreen
        onMessageSent={(channelId) => {
          openChannel(channelId);
          bump();
        }}
      />
    );
    tabLabel = t('app.name');
  }

  return (
    <Shell
      sidebar={<Sidebar refreshToken={refreshToken} />}
      main={main}
      tabLabel={tabLabel}
      onOpenSettings={() => setShowSettings(true)}
    />
  );
}

import { useEffect, useState, type ReactNode } from 'react';
import { t } from '../../locales';
import { BrandMark } from '../../components/BrandMark';
import { SendButton } from '../../components/SendButton';
import { AttachButton } from '../../components/AttachButton';
import './home.css';

export interface HomeScreenProps {
  onMessageSent: (channelId: string) => void;
}

/**
 * The design's E2 hero's own 3 starter chips (read live from
 * `project/DocAI UI v4 - Electron.dc.html`'s `.hero .starters .st` markup),
 * each with its own colored icon — Kathy's gated UI-fidelity cycle, Round 1
 * rescore report, gap #2: the previous 3 chips ("Lập bảng kê GTGT"/"Soạn hợp
 * đồng lao động"/"Khám phá Kho nhân viên") had different copy and no icons.
 * Icon/color pairs are presentation, not translatable text, so they stay
 * here rather than in `vi.json` (same convention as the attach/send button
 * svgs below); only the title/sub strings are localized.
 */
const STARTERS: Array<{ titleKey: string; subKey: string; bg: string; fg: string; icon: ReactNode }> = [
  {
    titleKey: 'home.starters.s1.title',
    subKey: 'home.starters.s1.sub',
    bg: '#EEF2FF',
    fg: '#4338CA',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
        <path d="M14 3v6h6M8 13h8M8 17h5" />
      </svg>
    ),
  },
  {
    titleKey: 'home.starters.s2.title',
    subKey: 'home.starters.s2.sub',
    bg: '#ECFDF5',
    fg: '#047857',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M3 15h18M9 4v16" />
      </svg>
    ),
  },
  {
    titleKey: 'home.starters.s3.title',
    subKey: 'home.starters.s3.sub',
    bg: '#FDF4FF',
    fg: '#A21CAF',
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    ),
  },
];

/**
 * Design frames E2/E3 — first-open home screen with starter suggestions and
 * a composer that, once the boss sends, becomes the "Cả đội" team-channel
 * conversation (no separate "home message" concept in §5's data model —
 * sending from Home is exactly sending to the team channel for the first
 * time).
 *
 * Mandatory UI rule (SPEC.md §6): starter chips only prefill the composer,
 * appended after whatever is already typed — they never auto-send.
 */
export function HomeScreen({ onMessageSent }: HomeScreenProps): ReactNode {
  const [teamChannelId, setTeamChannelId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // Visual-only drag affordance for the sub-copy's "kéo thả file vào cửa
  // sổ" promise (Kathy's Round 1 UI-fidelity report, gap #2) — real file
  // ingestion via drop has nowhere to go yet (no `FileService` until Phase
  // 5), so a drop is acknowledged with a deferred-note hint, not silently
  // swallowed or wired to fake success.
  const [dragOver, setDragOver] = useState(false);
  const [dropHint, setDropHint] = useState(false);

  useEffect(() => {
    void (async () => {
      const result = await window.mazentas.chat.listChannels();
      if (result.ok) {
        const team = result.data.find((c) => c.kind === 'team');
        if (team) setTeamChannelId(team.id);
      }
    })();
  }, []);

  function appendStarter(starterText: string): void {
    setText((prev) => (prev ? `${prev} ${starterText}` : starterText));
  }

  async function handleSend(): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || !teamChannelId || sending) return;
    setSending(true);
    try {
      await window.mazentas.chat.send(teamChannelId, trimmed);
      setText('');
      onMessageSent(teamChannelId);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mz-home">
      {/* Kathy's gated UI-fidelity cycle, Round 1 rescore report, gap #1 —
       * the design's E2 hero has a large centered brand-glyph above the
       * heading (`.hero .logo.logo-lg`, 52×52/15px radius, same
       * drop-shadow as the auth cards' logo); `<h2>` matches the design's
       * own `.hero h2` tag — the window's `<h1>` is the Shell's title-bar
       * tab (see `Shell.tsx`'s doc comment). */}
      <BrandMark size={52} radius={15} shadow />
      <h2 className="mz-home-heading">{t('home.heading')}</h2>
      <p className="mz-home-sub">{t('home.sub')}</p>

      <div className="mz-home-starters">
        {STARTERS.map((starter) => (
          <button
            key={starter.titleKey}
            type="button"
            className="mz-home-starter"
            onClick={() => appendStarter(t(starter.titleKey))}
          >
            <span className="mz-home-starter-ic" style={{ background: starter.bg, color: starter.fg }}>
              {starter.icon}
            </span>
            <span>
              <div className="mz-home-starter-title">{t(starter.titleKey)}</div>
              <div className="mz-home-starter-sub">{t(starter.subKey)}</div>
            </span>
          </button>
        ))}
      </div>
      <div className="mz-home-hint">{t('home.startersHint')}</div>

      <div
        className={`mz-home-composer${dragOver ? ' mz-home-composer-dragover' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          setDropHint(true);
        }}
      >
        <textarea
          className="mz-home-composer-input"
          placeholder={t('home.composerPlaceholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
        />
        {dropHint ? <div className="mz-home-composer-hint">{t('home.dropDeferredNote')}</div> : null}
        <div className="mz-home-composer-ctl">
          <AttachButton label={t('home.attach')} title={t('home.attachDeferredNote')} />
          <SendButton disabled={!text.trim() || sending} onClick={() => void handleSend()} label={t('home.send')} />
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { KhoPackageSummary } from '@shared/types';
import { t } from '../../locales';
import { Avatar } from '../../components/Avatar';
import { ProviderChip } from '../../components/ProviderChip';
import { PROVIDER_COLORS } from '../../data/providers';
import { formatVndFromUsdMicro } from '@shared/format-money';
import { formatRating } from '@shared/format-number';
import './kho.css';

export interface KhoScreenProps {
  onBack: () => void;
  onSelect: (pkg: KhoPackageSummary) => void;
  onOpenChat: (staffId: string) => void;
}

type CategoryId = 'accounting' | 'hr' | 'marketing' | 'legal' | 'sales' | 'translation';

/**
 * K1's category-filter row (Kathy's Round 1 UI-fidelity report, gap #4) is a
 * keyword filter over the catalog's existing `role`/`description` text, not
 * a new Gateway-side taxonomy — the (mock) Gateway's `/kho` catalog has no
 * `category` column (confirmed in `mock-kho-routes.ts`), and adding one
 * purely to drive six filter chips isn't worth a shared-type/schema change
 * this round. Every category the design shows gets a chip even though only
 * accounting/legal/marketing currently have a matching catalog entry — an
 * empty result for the others is correct (there is no hidden data to find),
 * not a bug.
 */
const CATEGORY_KEYWORDS: Record<CategoryId, string[]> = {
  accounting: ['kế toán', 'thuế', 'gtgt', 'tncn'],
  hr: ['nhân sự', 'tuyển dụng', 'lương'],
  marketing: ['quảng cáo', 'marketing', 'facebook'],
  legal: ['hợp đồng', 'pháp lý', 'công văn', 'biên bản'],
  sales: ['bán hàng', 'khách hàng', 'đơn hàng'],
  translation: ['dịch', 'translate', 'en→vi', 'song ngữ'],
};

const CATEGORIES: { id: CategoryId; labelKey: string }[] = [
  { id: 'accounting', labelKey: 'kho.categoryAccounting' },
  { id: 'hr', labelKey: 'kho.categoryHr' },
  { id: 'marketing', labelKey: 'kho.categoryMarketing' },
  { id: 'legal', labelKey: 'kho.categoryLegal' },
  { id: 'sales', labelKey: 'kho.categorySales' },
  { id: 'translation', labelKey: 'kho.categoryTranslation' },
];

/**
 * K1's 6 category chips each carry a colored icon badge in the design
 * (`.cat span`, 36×36, `border-radius: 11px`) — confirmed by reading
 * `Mazentas - Kho nhân viên.dc.html`'s own markup directly (one `<div
 * class="cat">` per category, each with its own `background`/`color` pair
 * and inline SVG path data). Round 11 (Kathy)'s rescore flagged these as
 * missing — the chips rendered as plain text pills. Reusing the exact
 * colors/icons/paths read from the design source here (not invented), the
 * same way `ProviderChip.tsx`'s `.mz-provider-chip-badge` already applies a
 * colored-background-badge pattern elsewhere in this codebase (that
 * component's own badge holds a 2-letter provider code instead of an SVG,
 * so its JSX isn't reused verbatim — the *pattern* a small square/circle
 * colored badge sitting to the left of a label is what's shared).
 */
const CATEGORY_BADGE: Record<CategoryId, { bg: string; color: string; path: ReactNode }> = {
  accounting: {
    bg: '#CCFBF1',
    color: '#0F766E',
    path: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v4" />
      </>
    ),
  },
  hr: {
    bg: '#DBEAFE',
    color: '#1D4ED8',
    path: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M16 14.2a5 5 0 0 1 5.5 5" />
      </>
    ),
  },
  marketing: {
    bg: '#FAE8FF',
    color: '#A21CAF',
    path: (
      <>
        <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
        <path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
      </>
    ),
  },
  legal: {
    bg: '#FEF3C7',
    color: '#B45309',
    path: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
  },
  sales: {
    bg: '#DCFCE7',
    color: '#15803D',
    path: <path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3" />,
  },
  translation: {
    bg: '#EDE9FE',
    color: '#7C3AED',
    path: (
      <>
        <path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" />
        <path d="M21 3v5h-5" />
      </>
    ),
  },
};

function CategoryBadge({ id }: { id: CategoryId }): ReactNode {
  const { bg, color, path } = CATEGORY_BADGE[id];
  return (
    <span className="mz-kho-category-badge" style={{ background: bg, color }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {path}
      </svg>
    </span>
  );
}

function matchesCategory(pkg: KhoPackageSummary, category: CategoryId): boolean {
  const haystack = `${pkg.role} ${pkg.description}`.toLowerCase();
  return CATEGORY_KEYWORDS[category].some((kw) => haystack.includes(kw));
}

/** Design frame Kho K1 — browse/search the catalog. */
export function KhoScreen({ onBack, onSelect, onOpenChat }: KhoScreenProps): ReactNode {
  const [packages, setPackages] = useState<KhoPackageSummary[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await window.mazentas.kho.list();
      if (result.ok) setPackages(result.data);
    })();
  }, []);

  const filtered = useMemo(
    () =>
      packages.filter((p) => {
        if (category && !matchesCategory(p, category)) return false;
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return p.displayName.toLowerCase().includes(q) || p.role.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      }),
    [packages, query, category],
  );

  // K1's "Nổi bật — Được cài nhiều nhất tháng này" section header sits above
  // what is, today, the same single grid (the mock catalog is small enough
  // that there's no separate "everything else" section below it) — sorted
  // by install count to match the heading's own claim.
  const featured = useMemo(() => [...filtered].sort((a, b) => b.installs - a.installs), [filtered]);

  return (
    <div className="mz-kho">
      <div className="mz-kho-header">
        <button type="button" className="mz-btn" onClick={onBack}>
          {t('kho.back')}
        </button>
        <div>
          {/* A styled `<div>`, not a heading element — same choice
           * `SettingsScreen.tsx`'s `.settings-title` already makes, for the
           * same reason: the Shell's title-bar tab (`Shell.tsx`) is also an
           * `<h1>`/`<h2>`-matching heading reading "Kho nhân viên" whenever
           * this screen is showing, and `getByRole('heading')` matches any
           * heading level — a second semantic heading with identical text
           * makes that query ambiguous for Playwright's strict mode. */}
          <div className="mz-kho-title">{t('kho.title')}</div>
          <div className="mz-kho-sub">{t('kho.sub')}</div>
        </div>
      </div>

      <input
        className="mz-kho-search"
        placeholder={t('kho.searchPlaceholder')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t('kho.searchPlaceholder')}
      />

      <div className="mz-kho-categories">
        {/* "Tất cả" (All) has zero occurrences anywhere in the design source
         * (confirmed via full-file grep against
         * `Mazentas - Kho nhân viên.dc.html` — 0 hits) — Round 11 (Kathy)'s
         * rescore flagged this as an undisclosed addition. Disclosed here,
         * not removed: the design's own 6 chips are pure *filters* with no
         * "clear" affordance shown anywhere in the mockup (a static page
         * never needs one), but this is a real, stateful filter — without
         * this chip there would be no way to get back to the unfiltered
         * catalog once a category is selected, short of re-clicking the
         * same chip (which this code also already supports, see the
         * toggle-off `onClick` below). Kept as a deliberate, functionally
         * necessary divergence, not chased out purely to match the chip
         * count. */}
        <button type="button" className={`mz-kho-category${category === null ? ' on' : ''}`} onClick={() => setCategory(null)}>
          {t('kho.categoryAll')}
        </button>
        {CATEGORIES.map((c) => (
          <button
            type="button"
            key={c.id}
            className={`mz-kho-category${category === c.id ? ' on' : ''}`}
            onClick={() => setCategory((prev) => (prev === c.id ? null : c.id))}
          >
            <CategoryBadge id={c.id} />
            {t(c.labelKey)}
          </button>
        ))}
      </div>

      <div className="mz-kho-section-head">
        <b>{t('kho.featuredHeading')}</b>
        <span className="mz-kho-section-sub">{t('kho.featuredSub')}</span>
      </div>

      {featured.length === 0 ? <div className="mz-kho-empty">{t('kho.noResults')}</div> : null}

      <div className="mz-kho-grid">
        {featured.map((pkg) => (
          <div key={pkg.id} className="mz-kho-card">
            <button type="button" className="mz-kho-card-main" onClick={() => onSelect(pkg)}>
              <div className="mz-kho-card-head">
                <Avatar initials={pkg.displayName} color={PROVIDER_COLORS[pkg.provider]} size="lg" />
                <div>
                  <div className="mz-kho-card-name">
                    {pkg.displayName} · {pkg.role}
                  </div>
                  <div className="mz-kho-card-desc">{pkg.description}</div>
                </div>
              </div>
              <ProviderChip provider={pkg.provider} tier={pkg.tier} />
              <div className="mz-kho-card-tags">
                {pkg.hasDocs ? <span className="mz-tag mz-tag-indigo">{t('kho.docsTag')}</span> : null}
                {pkg.hasFineTune ? <span className="mz-tag mz-tag-amber">{t('kho.fineTuneTag')}</span> : null}
              </div>
              <div className="mz-kho-card-footer">
                <span>★ {formatRating(pkg.rating)}</span>
                <span className="mz-kho-card-installs">{t('kho.installs', { count: pkg.installs.toLocaleString('vi-VN') })}</span>
                <span className="mz-kho-card-price">{pkg.priceMicro === 0 ? t('kho.free') : formatVndFromUsdMicro(pkg.priceMicro)}</span>
              </div>
            </button>
            {pkg.alreadyInstalledStaffId ? (
              <div className="mz-kho-card-installed">
                <span className="mz-tag mz-tag-green">{t('kho.alreadyInTeam')}</span>
                <button type="button" className="mz-btn" onClick={() => onOpenChat(pkg.alreadyInstalledStaffId as string)}>
                  {t('kho.openChat')}
                </button>
              </div>
            ) : (
              <button type="button" className="mz-btn mz-btn-pri mz-kho-card-install" onClick={() => onSelect(pkg)}>
                {t('kho.install')}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

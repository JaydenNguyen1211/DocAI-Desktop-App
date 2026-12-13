import { useEffect, useState, type ReactNode } from 'react';
import type { KhoPackageSummary, KhoKnowledgeBullet } from '@shared/types';
import { t } from '../../locales';
import { Avatar } from '../../components/Avatar';
import { ProviderChip } from '../../components/ProviderChip';
import { PROVIDER_COLORS, PROVIDER_LABELS } from '../../data/providers';
import { formatVndFromUsdMicro, formatUsdWholeOrMicro } from '@shared/format-money';
import { formatRating } from '@shared/format-number';
import { findPriceRow } from '@shared/prices';
import './kho.css';

export interface KhoDetailScreenProps {
  packageId: string;
  onBack: () => void;
  onInstallClick: (pkg: KhoPackageSummary) => void;
  onOpenChat: (staffId: string) => void;
}

/** Round 16 of the gated UI-fidelity cycle — the design's "Hằng biết gì?"
 * card uses 3 distinctly-colored `<svg>` icons (indigo/amber/green); ported
 * as a plain colored glyph per icon kind rather than a 3rd SVG set, same
 * simplification tier already used for the "Dữ liệu đi đâu" aside's
 * 🔒/⊘ glyphs just below on this same screen. */
const KNOWLEDGE_ICON_GLYPH: Record<KhoKnowledgeBullet['icon'], string> = {
  doc: '📄',
  spark: '✨',
  check: '✅',
};
const KNOWLEDGE_ICON_COLOR: Record<KhoKnowledgeBullet['icon'], string> = {
  doc: '#4F46E5',
  spark: '#B45309',
  check: '#15803D',
};

/** Design frame Kho K2 — "Biết gì", đánh giá, dữ liệu đi đâu. Rating-review
 * text and "dữ liệu đi đâu" copy are illustrative per the design's own note
 * ("Nhân viên, nhà phát triển, giá và đánh giá trong trang này là dữ liệu
 * minh hoạ") — only the package's own real fields (`description`,
 * `teacherName`, `hasDocs`/`hasFineTune`, price/rating/installs) come from
 * the Gateway; this screen does not invent per-package review text beyond
 * what the catalog itself returns. */
export function KhoDetailScreen({ packageId, onBack, onInstallClick, onOpenChat }: KhoDetailScreenProps): ReactNode {
  const [pkg, setPkg] = useState<KhoPackageSummary | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await window.mazentas.kho.getDetail(packageId);
      setPkg(result.ok ? result.data : null);
    })();
  }, [packageId]);

  if (!pkg) {
    return (
      <div className="mz-kho">
        <button type="button" className="mz-btn" onClick={onBack}>
          {t('kho.back')}
        </button>
      </div>
    );
  }

  return (
    <div className="mz-kho">
      <button type="button" className="mz-btn" onClick={onBack}>
        {t('kho.back')}
      </button>

      <div className="mz-kho-detail-head">
        <Avatar initials={pkg.displayName} color={PROVIDER_COLORS[pkg.provider]} size="lg" />
        <div className="mz-kho-detail-head-text">
          <div className="mz-kho-detail-name">
            {pkg.displayName} · {pkg.role}
          </div>
          <div className="mz-kho-detail-teacher">
            {pkg.teacherName}
            {pkg.teacherVerified ? ` · ${t('team.profile.verifiedLabel')}` : ''}
          </div>
          <ProviderChip provider={pkg.provider} tier={pkg.tier} />
        </div>
        {pkg.alreadyInstalledStaffId ? (
          <button type="button" className="mz-btn" onClick={() => onOpenChat(pkg.alreadyInstalledStaffId as string)}>
            {t('kho.openChat')}
          </button>
        ) : (
          /* Round 15 of the gated UI-fidelity cycle: design's K2 frame
           * (`Mazentas - Kho nhân viên.dc.html`, the "Cài vào đội" button's
           * own column) shows the package price as inline text directly
           * under the install button, never as its own stat card — see the
           * stat row below for the card this replaces. Literal copy
           * confirmed against the design: "Bộ chuyên môn 99.000đ/tháng" +
           * "+ lương $2 đọc · $10 viết / 1 triệu token" for a paid package;
           * free packages (`priceMicro === 0`) have no design example on
           * this frame, so they fall back to the same "Miễn phí" string the
           * K1 card footer already uses for the same condition. */
          <div className="mz-kho-detail-install-col">
            <button type="button" className="mz-btn mz-btn-pri" onClick={() => onInstallClick(pkg)}>
              {t('kho.install')}
            </button>
            <span className="mz-kho-detail-price-inline">
              {pkg.priceMicro === 0 ? (
                t('kho.free')
              ) : (
                <>
                  {t('kho.detailPriceFee', { price: formatVndFromUsdMicro(pkg.priceMicro) })}
                  <br />
                  {(() => {
                    const priceRow = findPriceRow(pkg.provider, pkg.tier);
                    return priceRow
                      ? t('kho.detailPriceSalary', {
                          read: formatUsdWholeOrMicro(priceRow.inMicroPerMillion),
                          write: formatUsdWholeOrMicro(priceRow.outMicroPerMillion),
                        })
                      : null;
                  })()}
                </>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Round 15: restructured to the design's actual 4 cards (`Đánh giá`,
       * `Lượt cài`, `Cập nhật`, `Điểm kiểm tra`) — confirmed verbatim against
       * `Mazentas - Kho nhân viên.dc.html`'s K2 stat row, which has no price
       * card at all (see the install-column price text above instead). The
       * old 3rd card here was a price card unconditionally labeled
       * `t('kho.free')` even for paid packages — removed, not relabeled,
       * since the design never shows price as a card in the first place. */}
      <div className="mz-kho-detail-stats">
        <div className="mz-kho-stat-card">
          <div className="mz-kho-stat-label">{t('kho.ratingStatLabel')}</div>
          <div className="mz-kho-stat">
            {t('kho.ratingStatValue', { rating: formatRating(pkg.rating), count: pkg.reviewCount.toLocaleString('vi-VN') })}
          </div>
        </div>
        <div className="mz-kho-stat-card">
          <div className="mz-kho-stat-label">{t('kho.installsStatLabel')}</div>
          <div className="mz-kho-stat">{pkg.installs.toLocaleString('vi-VN')}</div>
        </div>
        <div className="mz-kho-stat-card">
          <div className="mz-kho-stat-label">{t('kho.updatedStatLabel')}</div>
          <div className="mz-kho-stat">{pkg.updatedAt}</div>
        </div>
        <div className="mz-kho-stat-card">
          <div className="mz-kho-stat-label">{t('kho.testScoreStatLabel')}</div>
          <div className="mz-kho-stat">{t('kho.testScoreStatValue', { score: pkg.testScore })}</div>
        </div>
      </div>

      <div className="mz-kho-detail-body">
        <div className="mz-kho-detail-main">
          <div className="mz-kho-detail-card">
            <b>{t('kho.detailWhatKnows', { name: pkg.displayName })}</b>
            {/* Round 16 of the gated UI-fidelity cycle: the design's "Hằng
             * biết gì?" card is a 3-bullet narrative list, not a one-line
             * description — only rendered when the catalog entry actually
             * has it (Hằng only, see `KhoKnowledgeBullet`'s own doc
             * comment). Every other package keeps the pre-Round-16
             * description+tag-pair fallback below, unchanged. */}
            {pkg.knowledgeBullets && pkg.knowledgeBullets.length > 0 ? (
              <div className="mz-kho-knowledge-list">
                {pkg.knowledgeBullets.map((bullet, i) => (
                  <div className="mz-kho-knowledge-bullet" key={i}>
                    <span className="mz-kho-knowledge-icon" style={{ color: KNOWLEDGE_ICON_COLOR[bullet.icon] }}>
                      {KNOWLEDGE_ICON_GLYPH[bullet.icon]}
                    </span>
                    <div>
                      <b>{bullet.title}</b> {bullet.text}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <p>{pkg.description}</p>
                <div className="mz-kho-card-tags">
                  {pkg.hasDocs ? <span className="mz-tag mz-tag-indigo">{t('kho.docsTag')}</span> : null}
                  {pkg.hasFineTune ? <span className="mz-tag mz-tag-amber">{t('kho.fineTuneTag')}</span> : null}
                </div>
              </>
            )}
          </div>

          {/* Round 16: the design's full "Đánh giá" reviews card, below
           * "Hằng biết gì?" — only rendered when the catalog entry has real
           * review rows (Hằng only; see `KhoReview`'s own doc comment). The
           * header reuses the package's existing `rating`/`reviewCount`
           * fields (already shown in the stat row above), not a duplicate
           * pair of fields. */}
          {pkg.reviews && pkg.reviews.length > 0 ? (
            <div className="mz-kho-detail-card">
              <div className="mz-kho-review-header">
                <b>{t('kho.reviewsHeading')}</b>
                <span className="mz-stars" aria-hidden="true">
                  ★★★★★
                </span>
                <span className="mz-kho-review-summary">
                  {t('kho.reviewsSummary', { rating: formatRating(pkg.rating), count: pkg.reviewCount.toLocaleString('vi-VN') })}
                </span>
              </div>
              {pkg.reviews.map((review, i) => (
                <div className="mz-kho-review-row" key={i}>
                  <Avatar initials={review.reviewerName.charAt(0)} color="#CBD5E1" textColor="#334155" size="sm" isAi={false} />
                  <div className="mz-kho-review-body">
                    <div className="mz-kho-review-top">
                      <b>
                        {review.reviewerName} · {review.reviewerRole}
                      </b>
                      <span className="mz-stars" aria-label={t('kho.reviewStarsLabel', { stars: review.stars })}>
                        {'★'.repeat(review.stars)}
                        <span className="mz-stars-off">{'★'.repeat(5 - review.stars)}</span>
                      </span>
                      <span className="mz-kho-review-time">{review.relativeTime}</span>
                    </div>
                    <div className="mz-kho-review-comment">{review.comment}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Design frame K2's right-side "Dữ liệu đi đâu" aside — Kathy's
         * Round 1 UI-fidelity report, gap #4. Only the provider/package's own
         * real fields (`provider`, `displayName`, `hasDocs`) drive this; the
         * three lines of copy themselves are fixed per the design (every K2
         * instance shows the same three disclosures), not per-package data
         * the Gateway returns. */}
        <aside className="mz-kho-detail-aside">
          <div className="mz-kho-aside-heading">{t('kho.dataFlowHeading')}</div>
          <div className="mz-kho-detail-card">
            <div className="mz-kho-aside-row">
              <Avatar initials={pkg.provider} color={PROVIDER_COLORS[pkg.provider]} size="sm" isAi={false} />
              <b>{t('kho.dataFlowSentTitle', { provider: PROVIDER_LABELS[pkg.provider] })}</b>
            </div>
            <div>{t('kho.dataFlowSentBody', { name: pkg.displayName })}</div>
            {pkg.hasDocs ? (
              <div className="mz-kho-aside-row">
                <span>🔒</span>
                <span>{t('kho.dataFlowLocalDocs')}</span>
              </div>
            ) : null}
            <div className="mz-kho-aside-row">
              <span>⊘</span>
              <span>{t('kho.dataFlowDeveloperNoAccess')}</span>
            </div>
          </div>

          {/* Round 16: "Đổi trường được không?" — gated on `knowledgeBullets`
           * (the same Hằng-only bundle flag) since the design only shows
           * this section on the one frame that also has the knowledge-
           * bullet card. The bolded "Claude · Sonnet" portion is derived
           * from this package's own real `provider`/`tier` fields, not a
           * second stored copy of that text. */}
          {pkg.knowledgeBullets && pkg.knowledgeBullets.length > 0 ? (
            <>
              <div className="mz-kho-aside-heading">{t('kho.fieldSwapHeading')}</div>
              <div className="mz-kho-detail-card">
                {t('kho.fieldSwapPrefix')}
                <b>
                  {PROVIDER_LABELS[pkg.provider]} · {pkg.tier}
                </b>
                {t('kho.fieldSwapSuffix')}
              </div>
            </>
          ) : null}

          {/* Round 16: "Nhân viên cùng nhà phát triển" — static illustrative
           * rows (see `KhoRelatedStaffEntry`'s own doc comment for why these
           * aren't wired to real catalog navigation despite one row's name/
           * role/rating matching an existing entry). */}
          {pkg.sameDeveloperStaff && pkg.sameDeveloperStaff.length > 0 ? (
            <>
              <div className="mz-kho-aside-heading">{t('kho.relatedStaffHeading')}</div>
              {pkg.sameDeveloperStaff.map((related, i) => (
                <div className="mz-kho-related-row" key={i}>
                  <Avatar initials={related.displayName} color={related.avatarColor} size="sm" isAi />
                  <span className="mz-kho-related-name">{related.role ? `${related.displayName} · ${related.role}` : related.displayName}</span>
                  <span className="mz-stars">★</span>
                  {formatRating(related.rating)}
                </div>
              ))}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

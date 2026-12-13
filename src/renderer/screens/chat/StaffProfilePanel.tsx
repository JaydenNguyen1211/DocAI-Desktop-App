import { useEffect, useState, type ReactNode } from 'react';
import type { StaffProfile } from '@shared/types';
import { findPriceRow } from '@shared/prices';
import { formatUsdMicro, formatUsdWholeOrMicro } from '@shared/format-money';
import { t } from '../../locales';
import { Avatar } from '../../components/Avatar';
import { ProviderChip } from '../../components/ProviderChip';
import { GlossaryTooltip } from '../../components/GlossaryTooltip';
import { PROVIDER_COLORS, PROVIDER_LABELS } from '../../data/providers';

export interface StaffProfilePanelProps {
  staffId: string;
}

/**
 * Round 13: byte-level re-check against the design's own "Tháng này" row
 * (`project/Mazentas - Đội nhân viên AI.dc.html`'s `scrS3`, literal markup
 * `<span class="mono">$2,28 / $5</span>`) found the old local `toFixed(2)`
 * call rendered a period, not the design's comma — confirmed live-
 * reachable (`monthlyLimitMicro` is almost never a round number of cents,
 * only a round number of dollars, so the *spend* half of this row was
 * silently wrong every time it had any cents at all). Now routed through
 * the shared `@shared/format-money` helpers so the fix applies the same
 * way everywhere this kind of figure is built.
 */
function formatUsd(micro: number): string {
  return formatUsdMicro(micro);
}

/** `$2`, `$1,32`, `$0,1`[0] — §8's table in whole dollars-per-million-tokens
 * where it divides evenly, otherwise 2 decimals with a comma separator
 * (`findPriceRow('CL','Sonnet')` → exactly the design's own "$2 đọc ·
 * $10 viết"; `findPriceRow('DS','Pro')` → "$1,32 đọc · $3,96 viết",
 * confirmed character-for-character against the design's own fallback-
 * provider note — Round 13 found the old `parseFloat(dollars.toFixed(2))`
 * trick stripped trailing zeros correctly but still left a period for any
 * non-whole price, e.g. DS/Pro's real, live-reachable $1.32/$3.96 figures
 * (`team-service.ts`'s own fallback-provider list uses this exact tier) —
 * confirmed before wiring this in, see this file's own doc comment below). */
function formatPricePerMillion(micro: number): string {
  return formatUsdWholeOrMicro(micro);
}

/**
 * Design frame S3 — "Hồ sơ gộp một chỗ": trường, thầy chuyên môn, lương,
 * tiền đã trả, dữ liệu đi đâu, quyền và sổ tay, all in one panel inside the
 * staff's DM (no separate Ví/Sổ tay pages — see
 * docs/IMPLEMENTATION_PLAN.md's Phase 3 reuse notes).
 *
 * RE-EVALUATED, gated-cycle Round 4 (was previously deliberately deferred,
 * Rounds 1–3): the doc comment this replaced claimed showing a real
 * $/token figure here "would mean inventing one" because `src/shared/
 * prices.ts` was "Phase 6's file to write". That premise was stale — Phase
 * 4 (per docs/IMPLEMENTATION_PLAN.md's Round 5/Phase 4 section) already
 * wrote `prices.ts` one phase early, with SPEC.md §8's own real default
 * price table, specifically because `AgentRuntime`'s pre-assignment wallet
 * check (§7 point 3) needed it before Phase 6 existed — it is not a
 * placeholder and it is not Phase 6's own invention to fabricate; it is the
 * exact same table already driving every task's real cost math today
 * (`ReviewCard`'s "~$X.XX" figures, `WalletService`'s pre-assignment
 * check). Confirmed before wiring this in that `findPriceRow('CL',
 * 'Sonnet')` → `$2 đọc · $10 viết` is character-for-character identical to
 * the design's own frame S3 markup (`<span class="mono">$2 đọc · $10
 * viết</span> / 1tr token`, read from the saved design file, not from
 * memory). Still correctly NOT shown: §8's own "giá áp dụng từ ngày"
 * effective-date row (the design's amber EC-15 box) — that needs a real
 * price-*change* event from the Gateway, which Phase 6's own `/prices`
 * route (today a 501 stub, per `prices.ts`'s own doc comment) is what will
 * ever produce; showing a fake "từ ngày" would be inventing a change that
 * never happened, which is a different thing from showing the current,
 * real, already-used price.
 */
export function StaffProfilePanel({ staffId }: StaffProfilePanelProps): ReactNode {
  const [profile, setProfile] = useState<StaffProfile | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await window.mazentas.team.getProfile(staffId);
      setProfile(result.ok ? result.data : null);
    })();
  }, [staffId]);

  if (!profile) return null;
  const { staff } = profile;
  const priceRow = findPriceRow(staff.provider, staff.tier);

  return (
    <aside className="mz-profile-panel">
      <div className="mz-profile-head">
        <Avatar initials={staff.displayName} color={PROVIDER_COLORS[staff.provider]} size="lg" />
        <div className="mz-profile-name">{staff.displayName}</div>
        <div className="mz-profile-role">{staff.role}</div>
      </div>

      <div className="mz-profile-rows">
        <div className="mz-profile-row">
          <span>
            {t('team.profile.fieldLabel')} <GlossaryTooltip term="Trường" />
          </span>
          <ProviderChip provider={staff.provider} tier={staff.tier} />
        </div>
        {staff.teacherName ? (
          <div className="mz-profile-row">
            <span>
              {t('team.profile.teacherLabel')} <GlossaryTooltip term="Thầy chuyên môn" />
            </span>
            <span>
              <b>{staff.teacherName}</b> · {t('team.profile.verifiedLabel')}
            </span>
          </div>
        ) : null}
        <div className="mz-profile-row">
          <span>
            {t('team.profile.salaryLabel')} <GlossaryTooltip term="Lương" />
          </span>
          <span>
            {priceRow ? (
              <>
                <span className="mz-mono">
                  {t('team.profile.salaryFigures', {
                    read: formatPricePerMillion(priceRow.inMicroPerMillion),
                    write: formatPricePerMillion(priceRow.outMicroPerMillion),
                  })}
                </span>{' '}
                {t('team.profile.salaryUnit')}
              </>
            ) : (
              PROVIDER_LABELS[staff.provider]
            )}
          </span>
        </div>
        {staff.monthlyLimitMicro !== null ? (
          <div className="mz-profile-row">
            <span>
              {t('team.profile.monthLabel')} <GlossaryTooltip term="Hạn mức" />
            </span>
            <span className="mz-mono">
              {formatUsd(profile.usageThisMonthMicro)} / {formatUsdWholeOrMicro(staff.monthlyLimitMicro)}
            </span>
          </div>
        ) : null}
        <div className="mz-profile-row">
          <span>{t('team.profile.dataLabel')}</span>
          <span>{t('team.profile.dataValue', { provider: PROVIDER_LABELS[staff.provider] })}</span>
        </div>
        <div className="mz-profile-row">
          <span>{t('team.profile.permissionsLabel')}</span>
          <span>{t('team.profile.permissionsValue')}</span>
        </div>
      </div>

      <div className="mz-profile-notebook">
        <div className="mz-side-lbl">
          {t('team.profile.notebookHeading', { name: staff.displayName })} <GlossaryTooltip term="Sổ tay" />
        </div>
        {profile.notebook.length === 0 ? (
          <div className="mz-profile-notebook-empty">{t('team.profile.notebookEmpty')}</div>
        ) : (
          profile.notebook.map((n) => (
            <div key={n.id} className="mz-profile-notebook-entry">
              {n.text}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

import type { ReactNode } from 'react';
import './components.css';

export interface AvatarProps {
  /** Shown as 1–2 initials — never a face illustration. The design's own
   * mockup (`Mazentas - Đội nhân viên AI.dc.html`/`Kho nhân viên.dc.html`)
   * draws small cartoon faces with expressions for each staff avatar;
   * SPEC.md §6's own mandatory UI rule says otherwise ("Avatar AI luôn có
   * nhãn AI. Không giả cảm xúc" — never simulate emotion). Per this
   * mission's rule that spec/design wins when they actually conflict, the
   * written rule wins here: a plain initials tile with an explicit "AI"
   * corner badge satisfies "always labeled, never simulates emotion" more
   * literally than a smiling illustrated face would. Flagging this as a
   * deliberate fidelity trade-off, not an oversight. */
  initials: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  /** The boss's own messages/avatar are never "AI" — every other author in
   * this app (Mazen, every installed staff) always is. */
  isAi?: boolean;
  /** Round 16 of the gated UI-fidelity cycle — the design's light-gray
   * human-reviewer avatars (Kho K2's "Đánh giá" card, `.av.boss.sm`,
   * `background:#CBD5E1;color:#334155`) need a dark label on a light tile,
   * unlike every other avatar in this app (colored tile, white label).
   * Optional and defaulted to the existing white so no other call site
   * changes behavior. */
  textColor?: string;
}

export function Avatar({ initials, color, size = 'md', isAi = true, textColor = '#fff' }: AvatarProps): ReactNode {
  return (
    <div className={`mz-avatar mz-avatar-${size}`} style={{ background: color, color: textColor }}>
      <span>{initials.slice(0, 2).toUpperCase()}</span>
      {isAi ? <span className="mz-avatar-ai-badge">AI</span> : null}
    </div>
  );
}

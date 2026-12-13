import { useId, type ReactNode } from 'react';

export interface AuthFieldProps {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  inputClassName?: string;
  maxLength?: number;
}

/** One labeled input, matching the design's `.fld`/`.inp` pattern (ported
 * as `.auth-fld`/`.auth-inp` in `auth.css`) — every `/auth/*` screen's
 * fields use this instead of re-deriving the markup per screen. `useId()`
 * gives the `<label>`/`<input>` pair a real `htmlFor`/`id` association —
 * both for accessibility and so Playwright's `getByLabel()` can find these
 * fields in e2e tests without needing separate `data-testid`s. */
export function AuthField({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  inputClassName,
  maxLength,
}: AuthFieldProps): ReactNode {
  const id = useId();
  return (
    <div className="auth-fld">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={`auth-inp ${error ? 'err' : ''} ${inputClassName ?? ''}`.trim()}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={maxLength}
      />
      {error ? <div className="auth-errt">{error}</div> : null}
    </div>
  );
}

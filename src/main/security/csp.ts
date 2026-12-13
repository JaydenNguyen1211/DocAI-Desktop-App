import type { Session } from 'electron';

/**
 * Strict Content-Security-Policy per docs/SPEC.md §10: "chỉ `self`;
 * `connect-src` chỉ tới Gateway." No font-CDN exception — the design mockup
 * loads Inter/JetBrains Mono/Source Serif 4 from fonts.googleapis.com, but
 * the renderer self-hosts them under `src/renderer/assets/fonts/` instead
 * (see docs/IMPLEMENTATION_PLAN.md's design-fidelity notes: this is a
 * resolved security requirement, not an open design gap).
 */
export function buildContentSecurityPolicy(gatewayOrigin: string): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    `connect-src 'self' ${gatewayOrigin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function applyContentSecurityPolicy(session: Session, gatewayOrigin: string): void {
  const csp = buildContentSecurityPolicy(gatewayOrigin);
  session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

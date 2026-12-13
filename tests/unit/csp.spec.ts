import { describe, expect, it, vi } from 'vitest';
import type { OnHeadersReceivedListenerDetails, HeadersReceivedResponse, Session } from 'electron';
import { applyContentSecurityPolicy, buildContentSecurityPolicy } from '../../src/main/security/csp';

/**
 * Covers docs/SPEC.md §10's strict CSP requirement for Phase 1's
 * `src/main/security/csp.ts`: `default-src 'self'` only, `connect-src`
 * restricted to `'self'` plus the Gateway origin, no font-CDN exception.
 */
describe('buildContentSecurityPolicy', () => {
  it("restricts default-src to 'self' and connect-src to self + the Gateway origin", () => {
    const csp = buildContentSecurityPolicy('http://127.0.0.1:4000');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:4000");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('never allows a Google Fonts (or any other third-party) origin', () => {
    const csp = buildContentSecurityPolicy('http://127.0.0.1:4000');
    expect(csp).not.toContain('fonts.googleapis.com');
    expect(csp).not.toContain('fonts.gstatic.com');
  });
});

describe('applyContentSecurityPolicy', () => {
  it('registers an onHeadersReceived handler that injects the CSP header', () => {
    type Listener = (
      details: OnHeadersReceivedListenerDetails,
      callback: (response: HeadersReceivedResponse) => void,
    ) => void;
    let registered: Listener | undefined;
    const fakeSession = {
      webRequest: {
        onHeadersReceived: vi.fn((listener: Listener) => {
          registered = listener;
        }),
      },
    } as unknown as Session;

    applyContentSecurityPolicy(fakeSession, 'http://127.0.0.1:4000');
    expect(fakeSession.webRequest.onHeadersReceived).toHaveBeenCalledTimes(1);
    expect(registered).toBeDefined();

    const callback = vi.fn();
    registered!({ responseHeaders: { 'X-Existing': ['keep-me'] } } as unknown as OnHeadersReceivedListenerDetails, callback);

    expect(callback).toHaveBeenCalledTimes(1);
    const response = callback.mock.calls[0]![0] as { responseHeaders: Record<string, string[]> };
    expect(response.responseHeaders['X-Existing']).toEqual(['keep-me']);
    expect(response.responseHeaders['Content-Security-Policy']![0]).toContain("default-src 'self'");
  });
});

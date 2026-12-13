import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMockAuthState, handleMockAuthRoute } from './mock-auth-routes';
import { handleMockKhoRoute } from './mock-kho-routes';
import { handleMockLlmRoute } from './mock-llm-routes';

/**
 * Local HTTP server standing in for the real Mazentas Gateway
 * (docs/SPEC.md §3: "Repo app có một Gateway giả (mock) chạy cục bộ để làm
 * và kiểm thử trước"). Dev/test only — never bundled into the production
 * `make` output; `src/main/index.ts` only boots this when
 * `NODE_ENV !== 'production'`.
 *
 * Phase 1 implemented `GET /health` and a 501 stub for every other route
 * named in §3/§7/§8 (`/auth`, `/wallet`, `/llm/stream`, `/kho`, `/prices`).
 * Phase 2 filled in `/auth/*` for real (`mock-auth-routes.ts`); Phase 3 fills
 * in `/kho` + `/kho/:id` for real (`mock-kho-routes.ts`); Phase 4 fills in
 * `POST /llm/stream` for real (`mock-llm-routes.ts`). `/wallet`, `/prices`
 * stay 501 stubs until Phase 6 (see docs/IMPLEMENTATION_PLAN.md
 * "Cross-phase dependencies").
 */
export interface MockGateway {
  url: string;
  close(): Promise<void>;
}

// '/auth' itself (and any /auth/* sub-route `mock-auth-routes.ts` doesn't
// recognize) still falls through to this generic 501 — only the specific
// POST sub-routes it implements are handled for real.
const STUBBED_ROUTES = ['/auth', '/wallet', '/llm/stream', '/kho', '/prices'];

export function startMockGateway(port = 0): Promise<MockGateway> {
  const authState = createMockAuthState();

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      void (async () => {
        const url = req.url ?? '/';
        if (url === '/health') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }

        if (url.startsWith('/auth/')) {
          try {
            const handled = await handleMockAuthRoute(authState, req, res, url);
            if (handled) return;
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: { code: 'bad_request', message: 'invalid request body' } }));
            return;
          }
        }

        if (req.method === 'GET' && url.startsWith('/kho')) {
          if (handleMockKhoRoute(req, res, url)) return;
        }

        if (url === '/llm/stream') {
          try {
            if (await handleMockLlmRoute(req, res, url)) return;
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: { code: 'bad_request', message: 'invalid request body' } }));
            return;
          }
        }

        if (STUBBED_ROUTES.some((route) => url.startsWith(route))) {
          res.writeHead(501, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: { code: 'not_implemented', message: `${url} not implemented yet` } }));
          return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: { code: 'not_found', message: `unknown route ${url}` } }));
      })();
    });

    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise<void>((resolveClose, rejectClose) => {
            server.close((err) => (err ? rejectClose(err) : resolveClose()));
          }),
      });
    });
  });
}

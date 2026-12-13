import { describe, expect, it } from 'vitest';
import { startMockGateway } from '../../src/main/gateway/mock-server';
import { gatewayClient } from '../../src/main/gateway/client';

describe('startMockGateway', () => {
  it('answers /health with 200 and ok:true', async () => {
    const gateway = await startMockGateway();
    const res = await fetch(`${gateway.url}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
    await gateway.close();
  });

  it('answers every unimplemented Gateway route with 501', async () => {
    // '/kho' is deliberately excluded from this list: Phase 3 turned GET
    // /kho into a real 200 route (src/main/gateway/mock-kho-routes.ts) per
    // SPEC.md §12 row 3's "Xong khi" — see tests/unit/kho-service.spec.ts
    // for its real-route coverage. '/auth' stays in this list because only
    // '/auth/*' sub-routes are implemented (mock-auth-routes.ts); the bare
    // '/auth' path itself still falls through to this 501 stub.
    const gateway = await startMockGateway();
    for (const route of ['/auth', '/wallet', '/llm/stream', '/prices']) {
      const res = await fetch(`${gateway.url}${route}`);
      expect(res.status).toBe(501);
    }
    await gateway.close();
  });

  it('close() releases the port so a second server can bind the same one', async () => {
    const gateway = await startMockGateway();
    const port = Number(new URL(gateway.url).port);
    await gateway.close();

    const second = await startMockGateway(port);
    expect(new URL(second.url).port).toBe(String(port));
    await second.close();
  });

  it('gatewayClient().health() reflects the mock server state', async () => {
    const gateway = await startMockGateway();
    const client = gatewayClient(gateway.url);
    expect(await client.health()).toBe(true);
    await gateway.close();
    expect(await client.health()).toBe(false);
  });
});

import type { KhoPackageSummary } from '@shared/types';

/**
 * Typed `fetch` wrapper around the Gateway's `/kho` routes (real Gateway in
 * production, `mock-kho-routes.ts` in dev/test — see
 * `src/main/gateway/mock-server.ts`), mirroring `auth-client.ts`'s shape:
 * `KhoService` is the only caller, kept separate so HTTP-shape details don't
 * leak into its business logic (already-installed cross-reference, staff
 * row creation).
 */
export class GatewayKhoError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

interface GatewayEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function get<T>(baseUrl: string, path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`);
  } catch {
    throw new GatewayKhoError('network_error', 'Không thể kết nối tới Kho. Kiểm tra mạng và thử lại.');
  }
  const envelope = (await res.json()) as GatewayEnvelope<T>;
  if (!envelope.ok || !res.ok) {
    const err = envelope.error ?? { code: 'unknown', message: 'Có lỗi xảy ra.' };
    throw new GatewayKhoError(err.code, err.message);
  }
  return envelope.data as T;
}

export function khoClient(baseUrl: string) {
  return {
    list: () => get<KhoPackageSummary[]>(baseUrl, '/kho'),
    detail: (id: string) => get<KhoPackageSummary>(baseUrl, `/kho/${encodeURIComponent(id)}`),
  };
}

export type KhoClient = ReturnType<typeof khoClient>;

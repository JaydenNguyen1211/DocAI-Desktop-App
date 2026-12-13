import http from 'node:http';
import https from 'node:https';
import type { LlmStreamEvent, LlmStreamRequest } from './llm-types';
import { getLogger } from '../logger';

const logger = getLogger('gateway-client');

/**
 * Thin typed wrapper around the Gateway's HTTP API. Phase 1 only implemented
 * `health()`; Phase 4 adds `streamLlm()` — `/auth` was Phase 2's,
 * `/kho` Phase 3's, `/wallet` + `/prices` stay Phase 6's (see
 * docs/IMPLEMENTATION_PLAN.md "Cross-phase dependencies").
 */
export interface GatewayClient {
  health(): Promise<boolean>;
  /** Consumes `POST /llm/stream`'s server-sent events one at a time via
   * `onEvent`, resolving once the stream ends. Implemented with plain
   * `node:http`/`node:https` (not `fetch`'s body stream) because the mock
   * Gateway is plain `http://127.0.0.1:<port>` in dev/test and this needs to
   * work identically against a real `https://` Gateway later — both are
   * exercised through the same `http.IncomingMessage`/`https.get` shape. */
  streamLlm(request: LlmStreamRequest, onEvent: (event: LlmStreamEvent) => void): Promise<void>;
}

export function gatewayClient(baseUrl: string): GatewayClient {
  return {
    async health(): Promise<boolean> {
      try {
        const res = await fetch(`${baseUrl}/health`);
        return res.ok;
      } catch {
        return false;
      }
    },

    streamLlm(request: LlmStreamRequest, onEvent: (event: LlmStreamEvent) => void): Promise<void> {
      return new Promise((resolve, reject) => {
        const url = new URL('/llm/stream', baseUrl);
        const payload = JSON.stringify(request);
        const transport = url.protocol === 'https:' ? https : http;
        const req = transport.request(
          url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
          },
          (res) => {
            let buffer = '';
            res.setEncoding('utf-8');
            res.on('data', (chunk: string) => {
              buffer += chunk;
              let sepIndex = buffer.indexOf('\n\n');
              while (sepIndex !== -1) {
                const rawEvent = buffer.slice(0, sepIndex);
                buffer = buffer.slice(sepIndex + 2);
                const dataLine = rawEvent.split('\n').find((line) => line.startsWith('data: '));
                if (dataLine) {
                  try {
                    onEvent(JSON.parse(dataLine.slice('data: '.length)) as LlmStreamEvent);
                  } catch (err) {
                    logger.warn('gatewayClient.streamLlm.parseError');
                    void err;
                  }
                }
                sepIndex = buffer.indexOf('\n\n');
              }
            });
            res.on('end', () => resolve());
            res.on('error', reject);
          },
        );
        req.on('error', reject);
        req.write(payload);
        req.end();
      });
    },
  };
}

/** Reads `MAZENTAS_GATEWAY_URL`, defaulting to the production Gateway's
 * origin. Tests/dev override this to the mock server's URL. */
export function gatewayBaseUrl(): string {
  return process.env.MAZENTAS_GATEWAY_URL ?? 'https://gateway.mazentas.ai';
}

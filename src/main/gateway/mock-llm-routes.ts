import type { IncomingMessage, ServerResponse } from 'node:http';
import { calculateCostMicro, estimateTokensForText } from '@shared/prices';
import type { GatewayErrorCode, Provider } from '@shared/types';
import type { LlmStreamEvent, LlmStreamRequest } from './llm-types';

/**
 * `/llm/stream` — docs/SPEC.md §7's one real model-call route, §11's
 * "Gateway giả giả lập được từng mã lỗi ở mục 7, mất mạng, ví về 0 và giá
 * đổi" applied to this route specifically. Dev/test-only, same as every
 * other `mock-*-routes.ts` file — never a real provider (§11: "Test không
 * bao giờ gọi hãng AI thật").
 *
 * The mock has to decide, without a real model, whether the "right" tool
 * call is `propose_edit` (an existing file) or `create_file` (a brand-new
 * one) — it reads that straight out of the `messages` text
 * (`prompts/staff.ts`'s `buildTaskUserMessage` embeds a parseable
 * `(file_id: <id>)` marker when `deputy.ts` already resolved an existing
 * file), the same information a real model would have had from the same
 * conversation. This is **not** a second, hidden protocol — everything it
 * reads is already part of the documented `messages` field.
 *
 * `simulate_error` is a narrow, documented test-only extra field (same
 * convention as `mock-auth-routes.ts`'s `devCode`) — a real Gateway would
 * simply never send it; it lets EC-12/EC-01-style tests force a specific
 * `error {code}` event without needing to actually break the TCP
 * connection.
 */
function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf-8');
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const FILE_ID_RE = /\(file_id: ([^)]+)\)/;
const FILE_NAME_RE = /^Tài liệu đã có: (.+?) \(file_id:/m;

function deriveFileName(userText: string): string {
  const xlsxHint = /bảng kê|gtgt|excel|\.xlsx/i.test(userText);
  const ext = xlsxHint ? 'xlsx' : 'docx';
  const slug = userText
    .split('\n')[0]
    ?.replace(/^Việc:\s*/, '')
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .slice(0, 3)
    .join('_') || 'Tai_lieu';
  return `${slug}.${ext}`;
}

export async function handleMockLlmRoute(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
  if (req.method !== 'POST' || pathname !== '/llm/stream') return false;

  const body = (await readBody(req)) as Partial<LlmStreamRequest> & { simulate_error?: GatewayErrorCode };
  const userMessage = (body.messages ?? []).find((m) => m.role === 'user')?.content ?? '';
  const provider = (body.provider ?? 'CL') as Provider;
  const tier = body.tier ?? 'Sonnet';

  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const write = (event: LlmStreamEvent): void => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  if (body.simulate_error) {
    await delay(30);
    write({ type: 'error', code: body.simulate_error });
    res.end();
    return true;
  }

  await delay(40);
  write({ type: 'delta', text: 'Đang xử lý…' });

  await delay(60);
  const existingFileId = FILE_ID_RE.exec(userMessage)?.[1] ?? null;
  if (existingFileId) {
    const fileName = FILE_NAME_RE.exec(userMessage)?.[1] ?? 'tài liệu';
    write({ type: 'tool_call', name: 'propose_edit', args: { fileId: existingFileId, summary: `Cập nhật ${fileName}` } });
  } else {
    const fileName = deriveFileName(userMessage);
    write({ type: 'tool_call', name: 'create_file', args: { fileName, summary: `Tạo ${fileName} theo yêu cầu` } });
  }

  await delay(40);
  const { tokensIn, tokensOut } = estimateTokensForText(userMessage);
  const costMicro = calculateCostMicro(tokensIn, tokensOut, provider, tier);
  write({ type: 'usage', tokens_in: tokensIn, tokens_out: tokensOut, cost_micro: costMicro });

  res.end();
  return true;
}

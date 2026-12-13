import type { GatewayErrorCode } from '@shared/types';

/**
 * `/llm/stream` request/SSE-event shapes, lifted verbatim from docs/SPEC.md
 * §7: "gửi `{staff_id, provider, tier, messages, tools, task_id}`, nhận SSE
 * gồm các sự kiện `delta`, `tool_call`, `usage {tokens_in, tokens_out,
 * cost_micro}`, `error {code}`." Field names stay the spec's literal
 * snake_case on the wire (this is the one Gateway route §7 actually spells
 * out key names for) — everything else in this codebase's JSON bodies is
 * camelCase by ordinary JS convention, so this file is a deliberate,
 * narrow exception, not a style slip.
 */
export interface LlmStreamRequest {
  staff_id: string;
  provider: string;
  tier: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  tools: string[];
  task_id: string;
}

export type LlmStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'tool_call'; name: string; args: Record<string, unknown> }
  | { type: 'usage'; tokens_in: number; tokens_out: number; cost_micro: number }
  | { type: 'error'; code: GatewayErrorCode };

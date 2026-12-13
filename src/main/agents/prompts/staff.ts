import type { StaffSummary } from '@shared/types';

/**
 * System/user-message text built for a staff member's own `/llm/stream`
 * call (§7's tool-use loop). `fileContext` — when the planning step
 * resolved an existing target file — is embedded as a plain, parseable
 * line (`Tài liệu đã có: <name> (file_id: <id>)`) so the mock Gateway's own
 * `mock-llm-routes.ts` can decide `propose_edit` vs. `create_file` the same
 * way a real model would: by reading what's actually in the conversation,
 * not a side-channel test flag. This is the one place Phase 4 lets the mock
 * "read the model's mind" — everything else about tool dispatch is still
 * enforced for real in `tools.ts`, never trusted from this text.
 */
export function buildStaffSystemPrompt(staff: StaffSummary): string {
  return [
    `Bạn là ${staff.displayName}, ${staff.role} của Mazentas AI Workspace.`,
    'Dùng các công cụ được cấp để hoàn thành việc sếp giao.',
    'Mọi thay đổi file phải qua propose_edit/create_file — sếp duyệt mới ghi thật.',
  ].join('\n');
}

export function buildTaskUserMessage(taskTitle: string, fileContext: { fileId: string; fileName: string } | null): string {
  const lines = [`Việc: ${taskTitle}`];
  if (fileContext) lines.push(`Tài liệu đã có: ${fileContext.fileName} (file_id: ${fileContext.fileId})`);
  else lines.push('Chưa có tài liệu nào được giao — tạo file mới nếu cần.');
  return lines.join('\n');
}

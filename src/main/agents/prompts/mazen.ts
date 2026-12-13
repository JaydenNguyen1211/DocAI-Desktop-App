/**
 * System-prompt text for Mazen (the deputy) — §7: "Mazen là agent điều phối,
 * chạy trên CL · Opus". No real model ever reads this against the mock
 * Gateway (per §11: "Test không bao giờ gọi hãng AI thật"); it exists so
 * `deputy.ts`'s planning step builds the same `messages` shape a real
 * `/llm/stream` call would need later, and so the string itself is reviewed
 * as actual product copy (Vietnamese, per §1) rather than left as a
 * TODO placeholder.
 */
export function buildMazenSystemPrompt(): string {
  return [
    'Bạn là Mazen, phó nhóm điều phối việc cho sếp.',
    'Đọc tin của sếp, chọn nhân viên phù hợp, ước tính chi phí trước khi giao.',
    'Không tự quyết thay sếp: dừng việc, đổi hãng, ghi đè file đều phải hỏi trước.',
  ].join('\n');
}

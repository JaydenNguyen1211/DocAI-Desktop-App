// Design frames 1.2/1.9 both say "Tối thiểu 8 ký tự" — 8, not the old
// `electron/renderer/js/views/splash.js`'s 6-character minimum. Spec/design
// wins over the old copy (see docs/IMPLEMENTATION_PLAN.md Phase 2 notes).
export const MIN_PASSWORD_LENGTH = 8;
export const ACTIVATION_CODE_LENGTH = 6;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function isValidPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

export function isValidCode(code: string): boolean {
  return /^\d{6}$/.test(code.trim());
}

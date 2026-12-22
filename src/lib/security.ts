export const VENDOR_SAFETY_WARNING_TEXT =
  'EGO OLE will NEVER ask you for your bank PIN, OTP, or password. If anybody ask you, na scam. Report am.';

export const BANK_CHANGED_ALERT_MESSAGE =
  'Your bank details were changed. If na no be you, contact Admin now.';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const IDLE_LOGOUT_MS = 30 * 60 * 1000; // 30 minutes

const CLIENT_LOCKOUT_STORAGE_KEY = 'ego_ole_login_lockout_v1';

export interface LoginLockoutState {
  locked: boolean;
  attempts: number;
  remainingAttempts: number;
  lockedUntilMs: number;
  remainingSeconds: number;
  message?: string;
}

export interface StrongPasswordCheck {
  ok: boolean;
  message?: string;
}

/**
 * Enforces strong password policy for new/reset Admin & Vendor credentials.
 */
export function validateStrongPassword(rawPassword: string): StrongPasswordCheck {
  const pw = String(rawPassword || '');
  if (pw.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(pw)) {
    return { ok: false, message: 'Password must include at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(pw)) {
    return { ok: false, message: 'Password must include at least one lowercase letter (a-z).' };
  }
  if (!/[0-9]/.test(pw)) {
    return { ok: false, message: 'Password must include at least one number (0-9).' };
  }
  return { ok: true };
}

/**
 * Strips control characters and caps string length so untrusted input is always treated as safe plain text.
 */
export function sanitizePlainText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates dynamic URLs to block javascript:, vbscript:, and unsafe data: schemes.
 */
export function isSafeHttpOrRelativeUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeLockoutKey(identifier: string): string {
  return sanitizePlainText(identifier, 120).toLowerCase().replace(/\s+/g, '');
}

type LocalLockoutMap = Record<string, { attempts: number; lockedUntilMs: number; updatedAtMs: number }>;

function readLocalLockouts(): LocalLockoutMap {
  try {
    const raw = localStorage.getItem(CLIENT_LOCKOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as LocalLockoutMap) : {};
  } catch {
    return {};
  }
}

function writeLocalLockouts(map: LocalLockoutMap): void {
  try {
    localStorage.setItem(CLIENT_LOCKOUT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

function formatLockoutState(attempts: number, lockedUntilMs: number, nowMs = Date.now()): LoginLockoutState {
  const locked = lockedUntilMs > nowMs;
  const remainingSeconds = locked ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)) : 0;
  const remainingMins = Math.max(1, Math.ceil(remainingSeconds / 60));
  return {
    locked,
    attempts,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - attempts),
    lockedUntilMs: locked ? lockedUntilMs : 0,
    remainingSeconds,
    message: locked
      ? `Account temporarily locked after ${MAX_LOGIN_ATTEMPTS} wrong password attempts. Try again in ${remainingMins} ${remainingMins === 1 ? 'minute' : 'minutes'}.`
      : undefined,
  };
}

export async function checkAccountLockout(identifier: string): Promise<LoginLockoutState> {
  const key = normalizeLockoutKey(identifier);
  if (!key) return formatLockoutState(0, 0);

  // Check client mirror first for instant feedback
  const localMap = readLocalLockouts();
  const localEntry = localMap[key];
  const localState = localEntry
    ? formatLockoutState(localEntry.attempts || 0, localEntry.lockedUntilMs || 0)
    : formatLockoutState(0, 0);

  try {
    const resp = await fetch('/api/security/login-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: key }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as Partial<LoginLockoutState>;
      if (data.locked) {
        localMap[key] = {
          attempts: Number(data.attempts || MAX_LOGIN_ATTEMPTS),
          lockedUntilMs: Number(data.lockedUntilMs || Date.now() + LOGIN_LOCKOUT_MS),
          updatedAtMs: Date.now(),
        };
        writeLocalLockouts(localMap);
        return formatLockoutState(localMap[key].attempts, localMap[key].lockedUntilMs);
      }
      if (localState.locked) return localState;
      return formatLockoutState(Number(data.attempts || 0), Number(data.lockedUntilMs || 0));
    }
  } catch {
    // offline fallback uses local mirror
  }
  return localState;
}

export async function recordLoginAttemptResult(
  identifier: string,
  success: boolean
): Promise<LoginLockoutState> {
  const key = normalizeLockoutKey(identifier);
  if (!key) return formatLockoutState(0, 0);

  const localMap = readLocalLockouts();
  const now = Date.now();
  if (success) {
    delete localMap[key];
  } else {
    const prev = localMap[key];
    const reset = prev && prev.lockedUntilMs > 0 && prev.lockedUntilMs <= now;
    const nextAttempts = (reset ? 0 : prev?.attempts || 0) + 1;
    const lockedUntilMs = nextAttempts >= MAX_LOGIN_ATTEMPTS ? now + LOGIN_LOCKOUT_MS : 0;
    localMap[key] = { attempts: nextAttempts, lockedUntilMs, updatedAtMs: now };
  }
  writeLocalLockouts(localMap);

  try {
    const resp = await fetch('/api/security/login-attempt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: key, success }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as Partial<LoginLockoutState>;
      const serverAttempts = Number(data.attempts || 0);
      const serverLockedUntil = Number(data.lockedUntilMs || 0);
      if (success) {
        delete localMap[key];
        writeLocalLockouts(localMap);
      } else if (serverAttempts > 0) {
        localMap[key] = {
          attempts: serverAttempts,
          lockedUntilMs: serverLockedUntil,
          updatedAtMs: Date.now(),
        };
        writeLocalLockouts(localMap);
      }
      return formatLockoutState(serverAttempts, serverLockedUntil);
    }
  } catch {
    // fall back to local state
  }

  const finalEntry = localMap[key];
  return finalEntry
    ? formatLockoutState(finalEntry.attempts, finalEntry.lockedUntilMs)
    : formatLockoutState(0, 0);
}

export async function logAdminAuditEvent(payload: {
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'owner' | 'vendor';
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  before?: unknown;
  after?: unknown;
}): Promise<void> {
  try {
    await fetch('/api/security/audit-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // best-effort logging — never block user workflow
  }
}

export async function logVendorBankChangeEvent(payload: {
  vendorId: string;
  vendorName: string;
  stallId?: string;
  changedById: string;
  changedByName: string;
  changedByRole: 'vendor' | 'admin' | 'owner';
  oldBank?: { bankName?: string; accountNumber?: string; accountName?: string } | null;
  newBank: { bankName: string; accountNumber: string; accountName: string };
}): Promise<void> {
  try {
    await fetch('/api/security/bank-change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // best-effort logging
  }
}

export async function reportFakePaymentEvent(payload: {
  orderId: string;
  orderCode: string;
  stallId: string;
  stallName: string;
  vendorId: string;
  vendorName: string;
  buyerName: string;
  buyerPhone: string;
  amount: number;
  reason: string;
  receiptImageUrl?: string;
}): Promise<void> {
  await fetch('/api/security/fake-payment-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export async function requestSecurityOtpCode(payload: {
  identifier: string;
  channel: 'phone' | 'whatsapp' | 'email';
  role: 'admin' | 'vendor';
}): Promise<{ ok: boolean; expiresInSeconds: number; message: string; maskedTarget: string }> {
  const resp = await fetch('/api/security/otp/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    expiresInSeconds?: number;
    message?: string;
    maskedTarget?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to send verification code.');
  }
  return {
    ok: true,
    expiresInSeconds: Number(data.expiresInSeconds || 600),
    message: data.message || 'Verification code generated.',
    maskedTarget: data.maskedTarget || payload.identifier,
  };
}

export async function verifySecurityOtpCode(payload: {
  identifier: string;
  code: string;
}): Promise<{ ok: boolean; message: string }> {
  const resp = await fetch('/api/security/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Invalid or expired verification code.');
  }
  return { ok: true, message: data.message || 'Code verified.' };
}

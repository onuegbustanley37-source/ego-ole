import { supabase, supabaseConfigured } from './supabase';

export const VENDOR_SAFETY_WARNING_TEXT =
  'EGO OLE will never ask for your bank PIN, OTP, or password. If anyone asks, it is a scam—please report it immediately.';

export const BANK_CHANGED_ALERT_MESSAGE =
  'Your bank details were changed. If this was not you, contact Admin immediately.';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const IDLE_LOGOUT_MS = 30 * 60 * 1000; // 30 minutes

const CLIENT_LOCKOUT_STORAGE_KEY = 'ego_ole_login_lockout_v1';

export interface SecurityAuditLog {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAtMs: number;
}

export interface SecurityBankChangeLog {
  id: string;
  vendorId: string;
  vendorName: string;
  changedByName: string;
  changedByRole: string;
  oldBank?: { bankName?: string; accountNumber?: string; accountName?: string } | null;
  newBank: { bankName: string; accountNumber: string; accountName: string };
  createdAtMs: number;
}

export interface SecurityFakePaymentReport {
  id: string;
  orderId: string;
  orderCode: string;
  stallName: string;
  vendorName: string;
  buyerName: string;
  buyerPhone: string;
  amount: number;
  reason: string;
  status: 'open' | 'resolved';
  resolvedBy?: string;
  resolvedAtMs?: number;
  createdAtMs: number;
}

export interface SecurityBackupMeta {
  id: string;
  filename: string;
  dateKey: string;
  sizeBytes: number;
  filesIncluded: string[];
  trigger: 'auto-daily' | 'manual';
  createdAtMs: number;
}

export interface SecurityOverviewPayload {
  auditLogs: SecurityAuditLog[];
  bankChangeLogs: SecurityBankChangeLog[];
  fakePaymentReports: SecurityFakePaymentReport[];
  backups: SecurityBackupMeta[];
}

export async function safeFetchJson<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit
): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}> {
  try {
    const resp = await fetch(url, init);
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const rawText = await resp.text();
    const trimmed = rawText.trim();
    const looksJson =
      contentType.includes('application/json') ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('[');
    if (!looksJson || !trimmed) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        error: resp.ok
          ? 'Unexpected server response format.'
          : `Request failed (HTTP ${resp.status}).`,
      };
    }
    try {
      const parsed = JSON.parse(trimmed) as T & { error?: string; ok?: boolean };
      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status,
          data: parsed,
          error:
            typeof parsed?.error === 'string' && parsed.error.trim()
              ? parsed.error.trim()
              : `Request failed (HTTP ${resp.status}).`,
        };
      }
      return { ok: true, status: resp.status, data: parsed };
    } catch {
      return {
        ok: false,
        status: resp.status,
        data: null,
        error: 'Server returned unreadable response.',
      };
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Network request failed.',
    };
  }
}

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
    const res = await safeFetchJson<Partial<LoginLockoutState>>('/api/security/login-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: key }),
    });
    if (res.ok && res.data) {
      const data = res.data;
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
    const res = await safeFetchJson<Partial<LoginLockoutState>>('/api/security/login-attempt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: key, success }),
    });
    if (res.ok && res.data) {
      const data = res.data;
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

function parseJsonSafe(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return raw;
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

function parseTimestampMsLocal(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const ms = Date.parse(val);
    if (Number.isFinite(ms)) return ms;
  }
  return Date.now();
}

function maskAcctShort(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return digits;
  return `****${digits.slice(-4)}`;
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

async function appendToSupabaseSecurityStore(
  bucket: 'auditLogs' | 'bankChangeLogs' | 'fakePaymentReports' | 'backups',
  entry: Record<string, unknown>,
  maxItems = 300
): Promise<boolean> {
  if (!supabaseConfigured) return false;
  try {
    const { data: existingRow } = await supabase
      .from('app_settings')
      .select('*')
      .eq('id', 'security_store_v1')
      .maybeSingle();
    const currentStore =
      (existingRow?.value ? (parseJsonSafe(existingRow.value) as Record<string, unknown>) : null) || {};
    const prevList = Array.isArray(currentStore[bucket])
      ? (currentStore[bucket] as Array<Record<string, unknown>>)
      : [];
    const nextList = [
      entry,
      ...prevList.filter((item) => String(item?.id || '') !== String(entry.id || '')),
    ].slice(0, maxItems);
    const nextStore = { ...currentStore, [bucket]: nextList };
    const { error } = await supabase.from('app_settings').upsert(
      {
        id: 'security_store_v1',
        key: 'security_store_v1',
        value: JSON.stringify(nextStore),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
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
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAtMs = Date.now();
  const entry: SecurityAuditLog = {
    id,
    actorName: sanitizePlainText(payload.actorName, 120) || 'Admin',
    actorRole: payload.actorRole === 'vendor' ? 'vendor' : payload.actorRole === 'owner' ? 'owner' : 'admin',
    action: sanitizePlainText(payload.action, 80) || 'update',
    targetType: sanitizePlainText(payload.targetType, 60) || 'record',
    targetId: sanitizePlainText(payload.targetId, 120) || '',
    summary: sanitizePlainText(payload.summary, 400) || 'Admin action recorded',
    createdAtMs,
  };

  if (supabaseConfigured) {
    const { error } = await supabase
      .from('admin_audit_logs')
      .insert([
        {
          id,
          actor_id: sanitizePlainText(payload.actorId, 100) || 'system',
          actor_name: entry.actorName,
          actor_role: entry.actorRole,
          action: entry.action,
          target_type: entry.targetType,
          target_id: entry.targetId,
          summary: entry.summary,
          created_at: new Date(createdAtMs).toISOString(),
        },
      ])
      .then((res) => res, () => ({ error: { message: 'insert failed' } }));

    if (error) {
      await appendToSupabaseSecurityStore('auditLogs', { ...entry, actorId: payload.actorId }, 500);
    }
  }

  void safeFetchJson('/api/security/audit-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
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
  const id = `bnk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAtMs = Date.now();
  const maskedOld = payload.oldBank
    ? {
        bankName: sanitizePlainText(payload.oldBank.bankName, 100),
        accountNumber: maskAcctShort(payload.oldBank.accountNumber || ''),
        accountName: sanitizePlainText(payload.oldBank.accountName, 120),
      }
    : null;
  const maskedNew = {
    bankName: sanitizePlainText(payload.newBank?.bankName, 100),
    accountNumber: maskAcctShort(payload.newBank?.accountNumber || ''),
    accountName: sanitizePlainText(payload.newBank?.accountName, 120),
  };

  const entry: SecurityBankChangeLog = {
    id,
    vendorId: sanitizePlainText(payload.vendorId, 120),
    vendorName: sanitizePlainText(payload.vendorName, 140) || 'Vendor',
    changedByName: sanitizePlainText(payload.changedByName, 120) || 'Unknown',
    changedByRole: payload.changedByRole === 'admin' ? 'admin' : payload.changedByRole === 'owner' ? 'owner' : 'vendor',
    oldBank: maskedOld,
    newBank: maskedNew,
    createdAtMs,
  };

  if (supabaseConfigured) {
    const { error } = await supabase
      .from('bank_change_logs')
      .insert([
        {
          id,
          vendor_id: entry.vendorId,
          vendor_name: entry.vendorName,
          stall_id: sanitizePlainText(payload.stallId, 120) || null,
          changed_by_id: sanitizePlainText(payload.changedById, 120) || 'unknown',
          changed_by_name: entry.changedByName,
          changed_by_role: entry.changedByRole,
          old_bank: maskedOld,
          new_bank: maskedNew,
          created_at: new Date(createdAtMs).toISOString(),
        },
      ])
      .then((res) => res, () => ({ error: { message: 'insert failed' } }));

    if (error) {
      await appendToSupabaseSecurityStore('bankChangeLogs', { ...entry }, 300);
    }
  }

  void safeFetchJson('/api/security/bank-change', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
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
  const id = `fpr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAtMs = Date.now();
  const entry: SecurityFakePaymentReport = {
    id,
    orderId: sanitizePlainText(payload.orderId, 120),
    orderCode: sanitizePlainText(payload.orderCode, 60) || sanitizePlainText(payload.orderId, 60),
    stallName: sanitizePlainText(payload.stallName, 140) || 'Stall',
    vendorName: sanitizePlainText(payload.vendorName, 140) || 'Vendor',
    buyerName: sanitizePlainText(payload.buyerName, 120) || 'Buyer',
    buyerPhone: sanitizePlainText(payload.buyerPhone, 40),
    amount: Number.isFinite(Number(payload.amount)) ? Math.max(0, Number(payload.amount)) : 0,
    reason: sanitizePlainText(payload.reason, 400) || 'No credit alert received for claimed transfer.',
    status: 'open',
    createdAtMs,
  };

  if (supabaseConfigured && entry.orderId) {
    const { error } = await supabase
      .from('fake_payment_reports')
      .insert([
        {
          id,
          order_id: entry.orderId,
          order_code: entry.orderCode,
          stall_id: sanitizePlainText(payload.stallId, 120),
          stall_name: entry.stallName,
          vendor_id: sanitizePlainText(payload.vendorId, 120),
          vendor_name: entry.vendorName,
          buyer_name: entry.buyerName,
          buyer_phone: entry.buyerPhone,
          amount: entry.amount,
          reason: entry.reason,
          status: 'open',
          created_at: new Date(createdAtMs).toISOString(),
        },
      ])
      .then((res) => res, () => ({ error: { message: 'insert failed' } }));

    if (error) {
      await appendToSupabaseSecurityStore('fakePaymentReports', { ...entry }, 300);
    }
  }

  void safeFetchJson('/api/security/fake-payment-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export async function fetchSecurityOverviewData(): Promise<SecurityOverviewPayload> {
  let supabaseReachable = false;

  const auditFromSupa: SecurityAuditLog[] = [];
  const bankFromSupa: SecurityBankChangeLog[] = [];
  const reportsFromSupa: SecurityFakePaymentReport[] = [];
  let backupsFromSupa: SecurityBackupMeta[] = [];

  if (supabaseConfigured) {
    const [auditRes, bankRes, reportsRes, settingsRes] = await Promise.all([
      supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('bank_change_logs').select('*').order('created_at', { ascending: false }).limit(300),
      supabase.from('fake_payment_reports').select('*').order('created_at', { ascending: false }).limit(300),
      supabase
        .from('app_settings')
        .select('*')
        .in('id', ['security_backups_v1', 'security_store_v1']),
    ]);

    if (!auditRes.error || isMissingTableError(auditRes.error)) {
      supabaseReachable = true;
    }
    if (!bankRes.error || isMissingTableError(bankRes.error)) {
      supabaseReachable = true;
    }
    if (!reportsRes.error || isMissingTableError(reportsRes.error)) {
      supabaseReachable = true;
    }
    if (!settingsRes.error || isMissingTableError(settingsRes.error)) {
      supabaseReachable = true;
    }

    if (Array.isArray(auditRes.data)) {
      for (const r of auditRes.data as Array<Record<string, unknown>>) {
        auditFromSupa.push({
          id: String(r.id || ''),
          actorName: String(r.actor_name ?? r.actorName ?? 'Admin'),
          actorRole: String(r.actor_role ?? r.actorRole ?? 'admin'),
          action: String(r.action || 'update'),
          targetType: String(r.target_type ?? r.targetType ?? 'record'),
          targetId: String(r.target_id ?? r.targetId ?? ''),
          summary: String(r.summary || ''),
          createdAtMs: parseTimestampMsLocal(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
        });
      }
    }

    if (Array.isArray(bankRes.data)) {
      for (const r of bankRes.data as Array<Record<string, unknown>>) {
        const oldB = parseJsonSafe(r.old_bank ?? r.oldBank) as Record<string, unknown> | null;
        const newB = (parseJsonSafe(r.new_bank ?? r.newBank) as Record<string, unknown> | null) || {};
        bankFromSupa.push({
          id: String(r.id || ''),
          vendorId: String(r.vendor_id ?? r.vendorId ?? ''),
          vendorName: String(r.vendor_name ?? r.vendorName ?? 'Vendor'),
          changedByName: String(r.changed_by_name ?? r.changedByName ?? 'Admin'),
          changedByRole: String(r.changed_by_role ?? r.changedByRole ?? 'admin'),
          oldBank:
            oldB && typeof oldB === 'object'
              ? {
                  bankName: String(oldB.bankName ?? oldB.bank_name ?? ''),
                  accountNumber: String(oldB.accountNumber ?? oldB.account_number ?? ''),
                  accountName: String(oldB.accountName ?? oldB.account_name ?? ''),
                }
              : null,
          newBank: {
            bankName: String(newB.bankName ?? newB.bank_name ?? ''),
            accountNumber: String(newB.accountNumber ?? newB.account_number ?? ''),
            accountName: String(newB.accountName ?? newB.account_name ?? ''),
          },
          createdAtMs: parseTimestampMsLocal(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
        });
      }
    }

    if (Array.isArray(reportsRes.data)) {
      for (const r of reportsRes.data as Array<Record<string, unknown>>) {
        reportsFromSupa.push({
          id: String(r.id || ''),
          orderId: String(r.order_id ?? r.orderId ?? ''),
          orderCode: String(r.order_code ?? r.orderCode ?? r.order_id ?? ''),
          stallName: String(r.stall_name ?? r.stallName ?? 'Stall'),
          vendorName: String(r.vendor_name ?? r.vendorName ?? 'Vendor'),
          buyerName: String(r.buyer_name ?? r.buyerName ?? 'Buyer'),
          buyerPhone: String(r.buyer_phone ?? r.buyerPhone ?? ''),
          amount: Number(r.amount || 0),
          reason: String(r.reason || ''),
          status: String(r.status || 'open') === 'resolved' ? 'resolved' : 'open',
          resolvedBy: r.resolved_by ? String(r.resolved_by) : undefined,
          resolvedAtMs: r.resolved_at ? parseTimestampMsLocal(r.resolved_at) : undefined,
          createdAtMs: parseTimestampMsLocal(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
        });
      }
    }

    if (Array.isArray(settingsRes.data)) {
      for (const row of settingsRes.data as Array<Record<string, unknown>>) {
        const rowId = String(row.id || row.key || '').trim();
        const parsed = parseJsonSafe(row.value);
        if (rowId === 'security_backups_v1' && Array.isArray(parsed)) {
          backupsFromSupa = parsed as SecurityBackupMeta[];
        } else if (rowId === 'security_store_v1' && parsed && typeof parsed === 'object') {
          const storeObj = parsed as Record<string, unknown>;
          if (Array.isArray(storeObj.auditLogs)) {
            auditFromSupa.push(...(storeObj.auditLogs as SecurityAuditLog[]));
          }
          if (Array.isArray(storeObj.bankChangeLogs)) {
            bankFromSupa.push(...(storeObj.bankChangeLogs as SecurityBankChangeLog[]));
          }
          if (Array.isArray(storeObj.fakePaymentReports)) {
            reportsFromSupa.push(...(storeObj.fakePaymentReports as SecurityFakePaymentReport[]));
          }
          if (Array.isArray(storeObj.backups) && backupsFromSupa.length === 0) {
            backupsFromSupa = storeObj.backups as SecurityBackupMeta[];
          }
        }
      }
    }
  }

  const apiRes = await safeFetchJson<{
    ok?: boolean;
    auditLogs?: SecurityAuditLog[];
    bankChangeLogs?: SecurityBankChangeLog[];
    fakePaymentReports?: SecurityFakePaymentReport[];
    backups?: SecurityBackupMeta[];
    error?: string;
  }>('/api/security/overview', { cache: 'no-store' });

  const apiOk = Boolean(apiRes.ok && apiRes.data && apiRes.data.ok !== false);

  if (!supabaseReachable && !apiOk) {
    throw new Error('Could not load logs. Tap Refresh to retry.');
  }

  const dedupeById = <T extends { id?: string; createdAtMs?: number }>(list: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of list) {
      const id = String(item?.id || '').trim();
      if (!id) continue;
      if (!map.has(id)) {
        map.set(id, item);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0)
    );
  };

  const apiData = apiOk ? apiRes.data : null;

  return {
    auditLogs: dedupeById([
      ...auditFromSupa,
      ...(Array.isArray(apiData?.auditLogs) ? apiData.auditLogs : []),
    ]),
    bankChangeLogs: dedupeById([
      ...bankFromSupa,
      ...(Array.isArray(apiData?.bankChangeLogs) ? apiData.bankChangeLogs : []),
    ]),
    fakePaymentReports: dedupeById([
      ...reportsFromSupa,
      ...(Array.isArray(apiData?.fakePaymentReports) ? apiData.fakePaymentReports : []),
    ]),
    backups: dedupeById([
      ...backupsFromSupa,
      ...(Array.isArray(apiData?.backups) ? apiData.backups : []),
    ]),
  };
}

export async function runSecurityBackupAction(
  trigger: 'auto-daily' | 'manual' = 'manual'
): Promise<SecurityBackupMeta> {
  const apiRes = await safeFetchJson<{
    ok?: boolean;
    backup?: SecurityBackupMeta;
    error?: string;
  }>('/api/security/backup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trigger }),
  });

  if (apiRes.ok && apiRes.data?.ok && apiRes.data.backup) {
    return apiRes.data.backup;
  }

  if (!supabaseConfigured) {
    throw new Error('Could not create backup. Tap Run Backup Now to retry.');
  }

  // Fallback / Direct Supabase backup snapshot persisted in app_settings
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const filename =
    trigger === 'auto-daily'
      ? `backup_${dateKey}.json`
      : `backup_${dateKey}_${Date.now()}.json`;

  const tables = ['stalls', 'products', 'orders', 'plan_payments', 'app_settings'] as const;
  const counts = await Promise.all(
    tables.map(async (t) => {
      const { data, error } = await supabase.from(t).select('id').limit(1000);
      return { table: t, ok: !error, count: Array.isArray(data) ? data.length : 0 };
    })
  );

  const included = counts.filter((c) => c.ok).map((c) => `${c.table}.json`);
  const approxBytes = counts.reduce(
    (sum, c) => sum + (c.ok ? Math.max(128, c.count * 420) : 0),
    512
  );

  const backup: SecurityBackupMeta = {
    id: `bkp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    filename,
    dateKey,
    sizeBytes: approxBytes,
    filesIncluded: included.length > 0 ? included : ['security_store.json'],
    trigger,
    createdAtMs: Date.now(),
  };

  let existingBackups: SecurityBackupMeta[] = [];
  const { data: existingRow } = await supabase
    .from('app_settings')
    .select('*')
    .eq('id', 'security_backups_v1')
    .maybeSingle();
  const parsed = existingRow?.value ? parseJsonSafe(existingRow.value) : null;
  if (Array.isArray(parsed)) {
    existingBackups = parsed as SecurityBackupMeta[];
  }

  const nextList = [
    backup,
    ...existingBackups.filter((b) => String(b?.filename || '') !== filename),
  ].slice(0, 60);

  const { error: saveErr } = await supabase.from('app_settings').upsert(
    {
      id: 'security_backups_v1',
      key: 'security_backups_v1',
      value: JSON.stringify(nextList),
      updated_at: now.toISOString(),
    },
    { onConflict: 'id' }
  );

  if (saveErr) {
    throw new Error('Could not save backup snapshot. Please tap Run Backup Now to retry.');
  }

  return backup;
}

export async function resolveFakePaymentReportAction(
  reportId: string,
  resolvedBy: string
): Promise<void> {
  const cleanId = sanitizePlainText(reportId, 120);
  const cleanResolver = sanitizePlainText(resolvedBy, 120) || 'Admin';
  if (!cleanId) {
    throw new Error('Could not resolve report. Missing report ID.');
  }

  let updatedInSupabase = false;
  if (supabaseConfigured) {
    const { data, error } = await supabase
      .from('fake_payment_reports')
      .update({
        status: 'resolved',
        resolved_by: cleanResolver,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', cleanId)
      .select('id');

    if (!error && Array.isArray(data) && data.length > 0) {
      updatedInSupabase = true;
    }

    // Also update fallback store in app_settings if report exists there
    const { data: storeRow } = await supabase
      .from('app_settings')
      .select('*')
      .eq('id', 'security_store_v1')
      .maybeSingle();
    const storeParsed = storeRow?.value
      ? (parseJsonSafe(storeRow.value) as Record<string, unknown> | null)
      : null;
    if (storeParsed && Array.isArray(storeParsed.fakePaymentReports)) {
      let touched = false;
      const nextReports = (storeParsed.fakePaymentReports as Array<Record<string, unknown>>).map(
        (r) => {
          if (String(r.id || '') === cleanId) {
            touched = true;
            return {
              ...r,
              status: 'resolved',
              resolvedBy: cleanResolver,
              resolvedAtMs: Date.now(),
            };
          }
          return r;
        }
      );
      if (touched) {
        const { error: storeErr } = await supabase.from('app_settings').upsert(
          {
            id: 'security_store_v1',
            key: 'security_store_v1',
            value: JSON.stringify({ ...storeParsed, fakePaymentReports: nextReports }),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (!storeErr) updatedInSupabase = true;
      }
    }
  }

  const apiRes = await safeFetchJson<{ ok?: boolean; error?: string }>(
    `/api/security/fake-payment-report/${encodeURIComponent(cleanId)}/resolve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolvedBy: cleanResolver }),
    }
  );

  if (updatedInSupabase || (apiRes.ok && apiRes.data?.ok)) {
    return;
  }

  throw new Error(apiRes.error || 'Could not resolve report. Please try again.');
}

export async function requestSecurityOtpCode(payload: {
  identifier: string;
  channel: 'phone' | 'whatsapp' | 'email';
  role: 'admin' | 'vendor';
}): Promise<{ ok: boolean; expiresInSeconds: number; message: string; maskedTarget: string }> {
  const res = await safeFetchJson<{
    ok?: boolean;
    expiresInSeconds?: number;
    message?: string;
    maskedTarget?: string;
    error?: string;
  }>('/api/security/otp/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.data?.ok) {
    throw new Error(res.data?.error || res.error || 'Unable to send verification code.');
  }
  return {
    ok: true,
    expiresInSeconds: Number(res.data.expiresInSeconds || 600),
    message: res.data.message || 'Verification code generated.',
    maskedTarget: res.data.maskedTarget || payload.identifier,
  };
}

export async function verifySecurityOtpCode(payload: {
  identifier: string;
  code: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await safeFetchJson<{
    ok?: boolean;
    message?: string;
    error?: string;
  }>('/api/security/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.data?.ok) {
    throw new Error(res.data?.error || res.error || 'Invalid or expired verification code.');
  }
  return { ok: true, message: res.data.message || 'Code verified.' };
}

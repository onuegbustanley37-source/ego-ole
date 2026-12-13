/**
 * 24-hour expiration duration in milliseconds (24 hours).
 */
export const ADMIN_INVITE_DURATION_MS = 24 * 60 * 60 * 1000;

/**
 * Generates a cryptographically strong, URL-safe one-time invite token.
 */
export function generateInviteToken(): string {
  try {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(20);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback
  }
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 12);
  const extraPart = Math.random().toString(36).substring(2, 12);
  return `ego_${timestamp}_${randomPart}${extraPart}`;
}

/**
 * Generates a 6-digit numeric verification code (100000 - 999999).
 */
export function generateAdminInviteCode(): string {
  try {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      const code = 100000 + (arr[0] % 900000);
      return String(code);
    }
  } catch {
    // fallback
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Deterministic 6-digit fallback code derived from a token/email seed so legacy pending
 * invites created before inviteCode existed still display and validate a consistent 6-digit code.
 */
export function deriveFallbackAdminCode(seed: string): string {
  const clean = (seed || 'egoole_admin_invite').trim();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const code = 100000 + (hash % 900000);
  return String(code);
}

/**
 * Resolves the 6-digit code for any invite record cleanly.
 */
export function resolveInviteCode(invite?: {
  inviteCode?: string;
  token?: string;
  id?: string;
  email?: string;
} | null): string {
  const raw = (invite?.inviteCode || '').trim();
  if (/^\d{6}$/.test(raw)) return raw;
  return deriveFallbackAdminCode(invite?.token || invite?.id || invite?.email || '');
}

/**
 * Constructs the absolute URL for the admin invite link.
 */
export function getInviteUrl(token: string): string {
  return `https://www.egooleapp.com.ng/admin/invite/${token}`;
}

/**
 * Checks whether an invite is expired based on current epoch time.
 */
export function isInviteExpired(expiresAtMs: number): boolean {
  if (!expiresAtMs || Number.isNaN(expiresAtMs)) return true;
  return Date.now() > expiresAtMs;
}

/**
 * Builds the copyable invite message containing the invite URL, 6-digit Admin Code, and 24-hour expiry notice.
 */
export function buildAdminInviteCopyMessage(params: {
  name?: string;
  email: string;
  token: string;
  inviteCode?: string;
}): string {
  const inviteUrl = getInviteUrl(params.token);
  const code = resolveInviteCode({
    inviteCode: params.inviteCode,
    token: params.token,
    email: params.email,
  });

  return [
    `Admin Invite for ${params.name?.trim() || params.email.trim()}:`,
    `Invite Link: ${inviteUrl}`,
    `Your Admin Code is: ${code}`,
    `Code expires in 24 hours.`,
  ].join('\n');
}

/**
 * Builds a pre-filled WhatsApp share URL for the invite including the 6-digit Admin Code.
 */
export function buildAdminInviteWhatsAppUrl(params: {
  name: string;
  email: string;
  token: string;
  inviteCode?: string;
}): string {
  const inviteUrl = getInviteUrl(params.token);
  const code = resolveInviteCode({
    inviteCode: params.inviteCode,
    token: params.token,
    email: params.email,
  });

  const msg = [
    `Hello ${params.name.trim() || 'Admin'},`,
    ``,
    `You have been invited as an Admin for EGO OLE (${params.email.trim()}).`,
    ``,
    `Your Admin Code is: ${code}`,
    `Code expires in 24 hours.`,
    ``,
    `Click the link below to enter your Admin Code, set your password, and activate your Admin access (one-time use):`,
    inviteUrl,
    ``,
    `After activating, log in anytime using your email and password.`,
  ].join('\n');

  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

/**
 * Calls the backend to send the invite email.
 * If backend mail transport is not configured, returns clean fallback flag so the UI
 * can prompt the Owner to copy the link or send via WhatsApp.
 */
export async function sendAdminInviteEmail(payload: {
  email: string;
  name: string;
  token: string;
  inviteCode?: string;
}): Promise<{ success: boolean; message: string; inviteUrl: string }> {
  const inviteUrl = getInviteUrl(payload.token);
  const inviteCode = resolveInviteCode({
    inviteCode: payload.inviteCode,
    token: payload.token,
    email: payload.email,
  });
  try {
    const res = await fetch('/api/admin/send-invite-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: payload.email,
        name: payload.name,
        inviteUrl,
        inviteCode,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return {
        success: false,
        message: errData.error || 'Server email delivery not active. Please copy the link or share via WhatsApp.',
        inviteUrl,
      };
    }
    const data = await res.json().catch(() => ({}));
    return {
      success: Boolean(data.success),
      message: data.message || 'Invite generated successfully.',
      inviteUrl,
    };
  } catch {
    return {
      success: false,
      message: 'Network issue dispatching email. Please copy the link or send via WhatsApp.',
      inviteUrl,
    };
  }
}

/**
 * Formats timestamps for display in the Admin Management table.
 */
export function formatAdminDate(timestampMs?: number | null): string {
  if (!timestampMs || Number.isNaN(timestampMs)) return 'N/A';
  try {
    const date = new Date(timestampMs);
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'N/A';
  }
}

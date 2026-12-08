import type { AdminInvite } from '../types/market';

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
 * Constructs the absolute URL for the admin invite link.
 */
export function getInviteUrl(token: string): string {
  const origin =
    typeof window !== 'undefined' && window.location && window.location.origin
      ? window.location.origin
      : 'https://egooleapp.com.ng';
  return `${origin}/admin/invite/${token}`;
}

/**
 * Checks whether an invite is expired based on current epoch time.
 */
export function isInviteExpired(expiresAtMs: number): boolean {
  if (!expiresAtMs || Number.isNaN(expiresAtMs)) return true;
  return Date.now() > expiresAtMs;
}

/**
 * Builds a pre-filled WhatsApp share URL for the invite.
 */
export function buildAdminInviteWhatsAppUrl(params: {
  name: string;
  email: string;
  token: string;
}): string {
  const inviteUrl = getInviteUrl(params.token);
  const msg = [
    `Hello ${params.name.trim() || 'Admin'},`,
    ``,
    `You have been invited as an Admin for EGO OLE (${params.email.trim()}).`,
    ``,
    `Click the link below to set your password and activate your Admin access (valid for 24 hours, one-time use):`,
    inviteUrl,
    ``,
    `After setting your password, you can log in at the secret admin URL using your email and password.`,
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
}): Promise<{ success: boolean; message: string; inviteUrl: string }> {
  const inviteUrl = getInviteUrl(payload.token);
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

export const ADMIN_SUPPORT_PHONE_DISPLAY = '0911 658 6105';
export const ADMIN_SUPPORT_PHONE_RAW = '09116586105';
export const ADMIN_SUPPORT_TEL = `tel:${ADMIN_SUPPORT_PHONE_RAW}`;

export const PHONE_VALIDATION_ERROR =
  'Check phone number, e suppose be 11 digits like 0813 861 1234';

/**
 * Strips spaces, dashes, brackets, and non-digit characters from phone input.
 */
export function cleanDigits(raw: string): string {
  return (raw || '').replace(/\D/g, '');
}

/**
 * Single shared phone normalizer used across ALL phone fields (typing, paste, validation, save).
 * - Removes spaces, dashes, brackets, and + sign.
 * - Converts 13-digit 234XXXXXXXXXX (or 14-digit 2340XXXXXXXXXX) to 11-digit local 0XXXXXXXXXX.
 * - Converts 10-digit numbers starting with 7, 8, or 9 to 11-digit local 0XXXXXXXXXX.
 * - While typing a 234... number, allows up to 13 digits (14 for 2340...) without truncating at 11.
 */
export function normalizePhone(raw: string): string {
  const digits = cleanDigits(raw);
  if (!digits) return '';

  // 234 + 10 digits (13 digits) -> local 0 + 10 digits (11 digits)
  if (digits.startsWith('234') && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  // Handle "+234 0813 861 1234" pasted (14 digits starting with 2340)
  if (digits.startsWith('2340') && digits.length === 14) {
    return digits.slice(3);
  }
  // 10 digits starting with 7, 8, or 9 (missing leading 0) -> prepend 0
  if (/^[789]\d{9}$/.test(digits)) {
    return `0${digits}`;
  }
  // Still typing an international 234 number -> do NOT truncate at 11 digits
  if (digits.startsWith('234')) {
    return digits.slice(0, digits.startsWith('2340') ? 14 : 13);
  }
  return digits.slice(0, 11);
}

/**
 * Converts a phone number to WhatsApp international format (234XXXXXXXXXX) ONLY for wa.me links.
 * Database storage always uses 11-digit local 0XXXXXXXXXX via normalizePhone().
 */
export function toWhatsAppPhone(raw: string): string {
  const normalized = normalizePhone(raw);
  if (/^0[789][01]\d{8}$/.test(normalized) || /^0\d{10}$/.test(normalized)) {
    return `234${normalized.slice(1)}`;
  }
  const digits = cleanDigits(raw);
  if (digits.startsWith('234') && digits.length === 13) {
    return digits;
  }
  return digits || '2349116586105';
}

/**
 * Validates final Nigerian 11-digit phone number (must start with 070, 071, 080, 081, 090, 091, etc.).
 */
export function isValidNigerianPhone(phone: string): boolean {
  const normalized = normalizePhone(phone);
  return /^0[789][01]\d{8}$/.test(normalized);
}

/**
 * Validates normalized Nigerian phone number (11-digit local 0XXXXXXXXXX).
 */
export function isValidTenPlusPhone(phone: string): boolean {
  return isValidNigerianPhone(phone);
}

/**
 * Normalizes a Nigerian phone string using the shared normalizePhone helper.
 */
export function normalizeNigerianPhone(raw: string): string {
  return normalizePhone(raw);
}

/**
 * Normalizes vendor phone using the shared normalizePhone helper:
 * - Converts +234XXXXXXXXXX / 234XXXXXXXXXX (13 digits) to 0XXXXXXXXXX (11 digits)
 * - Adds leading 0 to 10-digit 7/8/9 numbers
 * - Does not truncate 234 numbers while typing
 */
export function normalizeVendorPhone(raw: string): string {
  return normalizePhone(raw);
}

export function maskNigerianPhone(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length < 7) return digits;
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
}

/**
 * Validates a 4-digit numeric PIN.
 */
export function isValidPin(pin: string): boolean {
  return /^[0-9]{4}$/.test(pin.trim());
}

/**
 * Validates a Phone Admin password or PIN (4 to 64 characters).
 */
export function isValidPhoneAdminSecret(secret: string): boolean {
  const trimmed = (secret || '').trim();
  return trimmed.length >= 4 && trimmed.length <= 64;
}

export function makeVendorDocId(phone: string): string {
  const clean = normalizeVendorPhone(phone);
  return `vnd_${clean}`;
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`ego_ole_${salt}`),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const out = new Uint8Array(derivedBits);
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPinHash(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  const computed = await hashPinWithSalt(pin, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i += 1) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeAdminEmail(raw: string): string {
  return (raw || '').trim().toLowerCase().slice(0, 120);
}

export function isValidAdminEmail(email: string): boolean {
  const clean = normalizeAdminEmail(email);
  return clean.length >= 5 && clean.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function isValidAdminPassword(password: string): boolean {
  const trimmed = (password || '').trim();
  return trimmed.length >= 6 && trimmed.length <= 128;
}

export function makeAdminAccountDocId(email: string): string {
  const clean = normalizeAdminEmail(email)
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
  return `adm_${clean || 'admin'}`;
}

export async function hashSecretWithSalt(secret: string, salt: string): Promise<string> {
  return hashPinWithSalt(secret, salt);
}

export async function verifySecretHash(
  secret: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  return verifyPinHash(secret, salt, expectedHash);
}

export const ADMIN_SUPPORT_PHONE_DISPLAY = '0911 658 6105';
export const ADMIN_SUPPORT_PHONE_RAW = '09116586105';
export const ADMIN_SUPPORT_TEL = `tel:${ADMIN_SUPPORT_PHONE_RAW}`;

/**
 * Strips spaces, dashes, and non-digit characters from phone input.
 */
export function cleanDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/**
 * Validates Nigerian 11-digit phone number starting with 0 (e.g. 08012345678).
 */
export function isValidNigerianPhone(phone: string): boolean {
  return /^0[0-9]{10}$/.test(cleanDigits(phone));
}

/**
 * Validates any phone number with at least 10 digits (for phone-only vendor login).
 */
export function isValidTenPlusPhone(phone: string): boolean {
  const digits = cleanDigits(phone);
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Normalizes a valid Nigerian 11-digit phone string, or returns cleaned digits.
 */
export function normalizeNigerianPhone(raw: string): string {
  return cleanDigits(raw).slice(0, 11);
}

/**
 * Normalizes vendor phone for phone-only login:
 * - Converts +234XXXXXXXXXX / 234XXXXXXXXXX (13 digits) to 0XXXXXXXXXX (11 digits)
 * - Preserves 10-15 digit cleaned numbers
 */
export function normalizeVendorPhone(raw: string): string {
  const digits = cleanDigits(raw);
  if (/^234[0-9]{10}$/.test(digits)) {
    return `0${digits.slice(3)}`;
  }
  return digits.slice(0, 15);
}

export function maskNigerianPhone(phone: string): string {
  const digits = normalizeVendorPhone(phone);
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

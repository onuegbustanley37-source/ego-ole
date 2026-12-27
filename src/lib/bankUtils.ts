import type { Stall, VendorAccount, VendorPayoutBankDetails } from '../types/market';

export const OWNER_SAFEPAY_ACCOUNT_NUMBER = '2087484005';
export const LOCAL_VENDOR_PAYOUT_BANKS_KEY = 'ego_ole_vendor_payout_banks_v1';
export const VENDOR_MISSING_BANK_MSG =
  'Vendor has not added bank details yet. Please use Safe Pay or WhatsApp Order.';

export const NIGERIAN_BANKS: string[] = [
  'Opay',
  'Moniepoint',
  'PalmPay',
  'UBA',
  'Access Bank',
  'GTB',
  'FirstBank',
  'Zenith Bank',
  'Kuda Bank',
  'Fidelity Bank',
  'Wema Bank',
  'Polaris Bank',
  'Union Bank',
  'Stanbic IBTC',
  'Ecobank',
  'Keystone Bank',
  'FCMB',
  'Sterling Bank',
  'Providus Bank',
];

export function cleanAccountDigits(val?: string | null): string {
  return (val || '').replace(/\D/g, '');
}

/**
 * Masks bank account numbers so only the last 4 digits show outside an active order/checkout.
 */
export function maskAccountNumber(val?: string | null): string {
  const digits = cleanAccountDigits(val);
  if (!digits) return '';
  if (digits.length <= 4) return digits;
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

export function isOwnerSafePayAccount(
  accountNumber?: string | null,
  configuredSafePayAccount?: string | null
): boolean {
  const digits = cleanAccountDigits(accountNumber);
  if (!digits) return false;
  if (digits === OWNER_SAFEPAY_ACCOUNT_NUMBER) return true;
  const safeDigits = cleanAccountDigits(configuredSafePayAccount);
  if (safeDigits && digits === safeDigits) return true;
  return false;
}

export function isMamaNkechiName(value?: string | null): boolean {
  const s = (value || '').trim().toLowerCase();
  if (!s) return false;
  return s.includes('mama nkechi') || s.includes('nkechi okafor');
}

/**
 * STRICT resolver for Direct Pay vendor bank details.
 * NEVER falls back to Owner / SafePay account (2087484005) or logged-in user bank.
 * Returns null if the vendor has not configured their own valid bank account.
 */
export function resolveVendorDirectPayBank(
  stall: Stall,
  vendor?: VendorAccount | null,
  configuredSafePayAccount?: string | null
): VendorPayoutBankDetails | null {
  const check = (
    bankName?: string | null,
    accountNumber?: string | null,
    accountName?: string | null
  ): VendorPayoutBankDetails | null => {
    const cleanBank = (bankName || '').trim();
    const cleanAcctNum = cleanAccountDigits(accountNumber);
    const cleanAcctName = (accountName || '').trim();
    if (!cleanBank || cleanAcctNum.length < 10 || !cleanAcctName) return null;
    if (isOwnerSafePayAccount(cleanAcctNum, configuredSafePayAccount)) return null;
    return {
      bankName: cleanBank,
      accountNumber: cleanAcctNum,
      accountName: cleanAcctName,
    };
  };

  // 1. Stall's own saved bank details (synced to Supabase)
  const fromStall = check(stall.bankName, stall.accountNumber, stall.accountName);
  if (fromStall) return fromStall;

  // 2. Vendor record's own saved bank details (synced to Supabase)
  if (vendor) {
    const fromVendor = check(vendor.bankName, vendor.accountNumber, vendor.accountName);
    if (fromVendor) return fromVendor;
  }

  // 3. Per-vendor local cache strictly keyed by THIS stall/vendor's own IDs
  try {
    const raw = localStorage.getItem(LOCAL_VENDOR_PAYOUT_BANKS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, VendorPayoutBankDetails>;
    const candidateKeys = [stall.id, stall.vendorId, stall.ownerId, vendor?.id].filter(
      (k): k is string => Boolean(k && k.trim())
    );
    for (const k of candidateKeys) {
      const entry = map[k];
      if (!entry) continue;
      const valid = check(entry.bankName, entry.accountNumber, entry.accountName);
      if (valid) return valid;
    }
  } catch {
    // ignore storage errors
  }

  return null;
}

export function buildCopyAllPaymentText(params: {
  orderCode: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  amount: number;
}): string {
  const formattedAmt = `₦${Math.round(params.amount || 0).toLocaleString('en-NG')}`;
  return `EGO OLE Payment / EGOLE ID: ${params.orderCode} / Bank: ${params.bankName} / Account Name: ${params.accountName} / Account Number: ${params.accountNumber} / Amount: ${formattedAmt} / Narration: ${params.orderCode}`;
}

export interface BankAppLaunchInfo {
  label: string;
  bankShortName: string;
  deepLink: string;
  webFallback: string;
}

export function getBankAppLaunchInfo(bankName?: string | null): BankAppLaunchInfo {
  const lower = (bankName || '').trim().toLowerCase();

  if (lower.includes('opay')) {
    return {
      label: 'Pay with Opay',
      bankShortName: 'Opay',
      deepLink: 'opay://transfer',
      webFallback: 'https://www.opayweb.com',
    };
  }
  if (lower.includes('moniepoint')) {
    return {
      label: 'Pay with Moniepoint',
      bankShortName: 'Moniepoint',
      deepLink: 'moniepoint://',
      webFallback: 'https://moniepoint.com',
    };
  }
  if (lower.includes('palmpay')) {
    return {
      label: 'Pay with PalmPay',
      bankShortName: 'PalmPay',
      deepLink: 'palmpay://',
      webFallback: 'https://www.palmpay.com',
    };
  }
  if (lower.includes('uba')) {
    return {
      label: 'Pay with UBA',
      bankShortName: 'UBA',
      deepLink: 'ubamobile://',
      webFallback: 'https://www.ubagroup.com',
    };
  }
  if (lower.includes('access')) {
    return {
      label: 'Pay with Access',
      bankShortName: 'Access',
      deepLink: 'accessmore://',
      webFallback: 'https://www.accessbankplc.com',
    };
  }
  if (lower.includes('gtb') || lower.includes('gtbank') || lower.includes('guaranty')) {
    return {
      label: 'Pay with GTB',
      bankShortName: 'GTB',
      deepLink: 'gtworld://',
      webFallback: 'https://www.gtbank.com',
    };
  }
  if (lower.includes('first')) {
    return {
      label: 'Pay with FirstBank',
      bankShortName: 'FirstBank',
      deepLink: 'firstmobile://',
      webFallback: 'https://www.firstbanknigeria.com',
    };
  }
  if (lower.includes('zenith')) {
    return {
      label: 'Pay with Zenith',
      bankShortName: 'Zenith',
      deepLink: 'zenithmobile://',
      webFallback: 'https://www.zenithbank.com',
    };
  }
  if (lower.includes('kuda')) {
    return {
      label: 'Pay with Kuda',
      bankShortName: 'Kuda',
      deepLink: 'kuda://',
      webFallback: 'https://kuda.com',
    };
  }

  const displayBank = (bankName || '').trim();
  return {
    label: displayBank ? `Pay with ${displayBank}` : 'Pay with Bank App',
    bankShortName: displayBank || 'Bank App',
    deepLink: '',
    webFallback: '',
  };
}

/**
 * Safely attempts to open a mobile banking app without window.open / window.alert.
 */
export function launchBankAppDeepLink(bankName?: string | null): void {
  const info = getBankAppLaunchInfo(bankName);
  if (!info.deepLink || typeof document === 'undefined') return;
  try {
    const a = document.createElement('a');
    a.href = info.deepLink;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      try {
        document.body.removeChild(a);
      } catch {
        // ignore
      }
    }, 300);
  } catch {
    // ignore deep link restrictions in desktop browsers / iframes
  }
}

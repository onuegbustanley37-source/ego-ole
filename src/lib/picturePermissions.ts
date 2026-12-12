import { normalizeVendorPhone } from './phoneAuth';
import { Stall, VendorAccount } from '../types/market';

export interface BuyerLike {
  id: string;
}

export const ONLY_ADMIN_CAN_CHANGE_MSG = 'Only Admin can change this';
export const BUYER_CANNOT_CHANGE_PICTURE_MSG = 'Buyers cannot change any picture.';
export const VENDOR_OWN_STALL_ONLY_MSG =
  'Vendors can only change their own stall and product pictures.';

export const LOCKED_MARKET_COVER_IDS = new Set<string>([
  'mkt_ariaria_aba',
  'mkt_onitsha_main',
  'mkt_ogbete_enugu',
  'mkt_relief_owerri',
  'mkt_eke_awka',
]);

export function isPureBuyerSession(params: {
  isAdmin: boolean;
  currentVendor: VendorAccount | null | undefined;
  currentBuyer: BuyerLike | null | undefined;
  activeActorId: string | null | undefined;
}): boolean {
  if (params.isAdmin) return false;
  if (params.currentVendor) return false;
  return Boolean(params.currentBuyer || params.activeActorId);
}

export function canVendorOrAdminEditStall(params: {
  isAdmin: boolean;
  currentVendor: VendorAccount | null | undefined;
  currentBuyer: BuyerLike | null | undefined;
  activeActorId: string | null | undefined;
  stall: Pick<Stall, 'id' | 'ownerId' | 'vendorId' | 'phone'> | null | undefined;
}): { allowed: boolean; reason?: string } {
  if (params.isAdmin) {
    return { allowed: true };
  }

  if (!params.activeActorId) {
    return {
      allowed: false,
      reason: 'Please log in as a Vendor to change your own stall or product pictures.',
    };
  }

  if (
    isPureBuyerSession({
      isAdmin: params.isAdmin,
      currentVendor: params.currentVendor,
      currentBuyer: params.currentBuyer,
      activeActorId: params.activeActorId,
    })
  ) {
    return {
      allowed: false,
      reason: BUYER_CANNOT_CHANGE_PICTURE_MSG,
    };
  }

  if (!params.currentVendor) {
    return {
      allowed: false,
      reason: BUYER_CANNOT_CHANGE_PICTURE_MSG,
    };
  }

  if (params.currentVendor.status === 'suspended') {
    return {
      allowed: false,
      reason: 'Your vendor account is suspended. Only verified active Vendors or Admin can edit stalls.',
    };
  }

  const stall = params.stall;
  if (!stall) {
    return { allowed: false, reason: VENDOR_OWN_STALL_ONLY_MSG };
  }

  const vendorId = params.currentVendor.id;
  const actorId = params.activeActorId;
  const matchesId =
    Boolean(stall.ownerId && (stall.ownerId === actorId || stall.ownerId === vendorId)) ||
    Boolean(stall.vendorId && (stall.vendorId === actorId || stall.vendorId === vendorId));

  const stallPhoneNorm = normalizeVendorPhone(stall.phone || '');
  const vendorPhoneNorm = normalizeVendorPhone(params.currentVendor.phone || '');
  const matchesPhone =
    Boolean(stallPhoneNorm) && Boolean(vendorPhoneNorm) && stallPhoneNorm === vendorPhoneNorm;

  if (matchesId || matchesPhone) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: VENDOR_OWN_STALL_ONLY_MSG,
  };
}

export function canChangeMarketCover(isAdmin: boolean): { allowed: boolean; reason?: string } {
  if (isAdmin) return { allowed: true };
  return { allowed: false, reason: ONLY_ADMIN_CAN_CHANGE_MSG };
}

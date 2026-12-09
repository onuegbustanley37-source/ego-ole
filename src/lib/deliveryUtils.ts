import { Order, OrderDeliveryType, SEState, Stall } from '../types/market';

export const SOUTH_EAST_STATES: SEState[] = [
  'Anambra',
  'Enugu',
  'Imo',
  'Abia',
  'Ebonyi',
];

export const DELIVERY_RESPONSIBILITY_NOTE =
  'Buyer pays total to vendor. Vendor pays rider. Ego Ole does not collect delivery fee.';

export interface ResolvedStallDeliveryConfig {
  vendorState: SEState;
  vendorTown: string;
  pickupAvailable: boolean;
  pickupLocation: string;
  deliveryInTownEnabled: boolean;
  deliveryInTownFee: number;
  deliveryInStateEnabled: boolean;
  deliveryInStateFee: number;
  deliveryOtherSEEnabled: boolean;
  deliveryOtherSEFee: number;
  deliveryNote: string;
}

export interface DeliveryOptionChoice {
  type: OrderDeliveryType;
  label: string;
  shortLabel: string;
  fee: number;
  description: string;
}

export function getEffectiveVendorTown(stall: Pick<Stall, 'townOrMarket' | 'marketName' | 'areaName' | 'lga' | 'state'>): string {
  const candidates = [stall.townOrMarket, stall.marketName, stall.areaName, stall.lga, stall.state];
  for (const c of candidates) {
    const clean = (c || '').trim();
    if (clean && clean !== 'Home / Street Shop' && clean !== 'Online / Delivery Only') {
      return clean;
    }
  }
  return stall.state || 'Southeast Market';
}

export function resolveStallDeliveryConfig(stall: Stall): ResolvedStallDeliveryConfig {
  const vendorState: SEState = SOUTH_EAST_STATES.includes(stall.state) ? stall.state : 'Anambra';
  const vendorTown = getEffectiveVendorTown(stall);
  const pickupAvailable = stall.pickupAvailable !== false;
  const pickupLocation = (
    stall.pickupLocation ||
    stall.areaName ||
    (stall.marketName && stall.marketName !== 'Online / Delivery Only' ? stall.marketName : '') ||
    stall.lga ||
    vendorTown
  ).trim();

  const deliveryInTownEnabled = Boolean(stall.deliveryInTownEnabled);
  const deliveryInTownFee = Math.max(0, Math.round(Number(stall.deliveryInTownFee) || 0));
  const deliveryInStateEnabled = Boolean(stall.deliveryInStateEnabled);
  const deliveryInStateFee = Math.max(0, Math.round(Number(stall.deliveryInStateFee) || 0));
  const deliveryOtherSEEnabled = Boolean(stall.deliveryOtherSEEnabled);
  const deliveryOtherSEFee = Math.max(0, Math.round(Number(stall.deliveryOtherSEFee) || 0));
  const deliveryNote = (stall.deliveryNote || '').trim();

  return {
    vendorState,
    vendorTown,
    pickupAvailable,
    pickupLocation,
    deliveryInTownEnabled,
    deliveryInTownFee,
    deliveryInStateEnabled,
    deliveryInStateFee,
    deliveryOtherSEEnabled,
    deliveryOtherSEFee,
    deliveryNote,
  };
}

export function getAvailableDeliveryOptions(stall: Stall): DeliveryOptionChoice[] {
  const cfg = resolveStallDeliveryConfig(stall);
  const options: DeliveryOptionChoice[] = [];

  if (cfg.pickupAvailable) {
    options.push({
      type: 'pickup',
      label: 'Pickup: FREE',
      shortLabel: 'Pickup FREE',
      fee: 0,
      description: cfg.pickupLocation
        ? `Collect in person at ${cfg.pickupLocation}`
        : `Collect at ${cfg.vendorTown}`,
    });
  }

  if (cfg.deliveryInTownEnabled) {
    options.push({
      type: 'in_town',
      label: `Delivery in ${cfg.vendorTown}: ₦${cfg.deliveryInTownFee.toLocaleString()}`,
      shortLabel: `Delivery in ${cfg.vendorTown}`,
      fee: cfg.deliveryInTownFee,
      description: `Local rider delivery inside ${cfg.vendorTown}`,
    });
  }

  if (cfg.deliveryInStateEnabled) {
    options.push({
      type: 'in_state',
      label: `Delivery in ${cfg.vendorState}: ₦${cfg.deliveryInStateFee.toLocaleString()}`,
      shortLabel: `Delivery in ${cfg.vendorState}`,
      fee: cfg.deliveryInStateFee,
      description: `Dispatch delivery anywhere inside ${cfg.vendorState} State`,
    });
  }

  if (cfg.deliveryOtherSEEnabled) {
    options.push({
      type: 'other_se_state',
      label: `Delivery to other SE States: ₦${cfg.deliveryOtherSEFee.toLocaleString()}`,
      shortLabel: 'Delivery to other SE State',
      fee: cfg.deliveryOtherSEFee,
      description: 'Waybill / dispatch to other South East States (Anambra, Enugu, Imo, Abia, Ebonyi)',
    });
  }

  if (options.length === 0) {
    options.push({
      type: 'pickup',
      label: 'Pickup: FREE',
      shortLabel: 'Pickup FREE',
      fee: 0,
      description: cfg.pickupLocation
        ? `Collect in person at ${cfg.pickupLocation}`
        : `Collect at ${cfg.vendorTown}`,
    });
  }

  return options;
}

export function formatDeliveryTypeDisplay(
  deliveryType?: OrderDeliveryType,
  fallbackOption?: string,
  vendorTown?: string,
  vendorState?: string
): string {
  if (deliveryType === 'pickup') {
    return 'Pickup FREE';
  }
  if (deliveryType === 'in_town') {
    return vendorTown ? `Delivery in ${vendorTown}` : fallbackOption || 'Delivery in Town';
  }
  if (deliveryType === 'in_state') {
    return vendorState ? `Delivery in ${vendorState}` : fallbackOption || 'Delivery in State';
  }
  if (deliveryType === 'other_se_state') {
    return 'Delivery to other SE State';
  }
  return fallbackOption || 'Pickup FREE';
}

export function getLowestDeliveryFeeForStall(stall: Stall): number | null {
  const cfg = resolveStallDeliveryConfig(stall);
  const fees: number[] = [];
  if (cfg.deliveryInTownEnabled) fees.push(cfg.deliveryInTownFee);
  if (cfg.deliveryInStateEnabled) fees.push(cfg.deliveryInStateFee);
  if (cfg.deliveryOtherSEEnabled) fees.push(cfg.deliveryOtherSEFee);
  if (fees.length === 0) return null;
  return Math.min(...fees);
}

export function buildOrderDeliverySummaryLine(order: Order): string {
  const label = formatDeliveryTypeDisplay(
    order.deliveryType,
    order.deliveryOption,
    order.vendorTown,
    order.vendorState
  );
  const fee = Math.max(0, Math.round(Number(order.deliveryFee) || 0));
  return fee > 0 ? `${label} (₦${fee.toLocaleString()})` : label;
}

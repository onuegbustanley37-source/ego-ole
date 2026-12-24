import {
  DeliveryCoverageLevel,
  Order,
  OrderDeliveryType,
  SEState,
  Stall,
} from '../types/market';

export const SOUTH_EAST_STATES: SEState[] = [
  'Anambra',
  'Enugu',
  'Imo',
  'Abia',
  'Ebonyi',
];

export const DELIVERY_RESPONSIBILITY_NOTE =
  'Buyer pays total to vendor. Vendor pays rider. Ego Ole does not collect delivery fee.';

export const DELIVERY_COVERAGE_OPTIONS: Array<{
  value: DeliveryCoverageLevel;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'market_only',
    label: 'My Market Only',
    shortLabel: 'My Market',
    description: 'Buyers / delivery within this market',
  },
  {
    value: 'town_only',
    label: 'My Town Only',
    shortLabel: 'My Town',
    description: 'Buyers / delivery anywhere inside this town',
  },
  {
    value: 'lga_only',
    label: 'My LGA Only',
    shortLabel: 'My LGA',
    description: 'Buyers / delivery across this Local Government Area',
  },
  {
    value: 'state_only',
    label: 'My State Only',
    shortLabel: 'My State',
    description: 'Buyers / delivery anywhere inside this State',
  },
  {
    value: 'all_south_east',
    label: 'All South East',
    shortLabel: 'All South East',
    description: 'All 5 South East States (Anambra, Enugu, Imo, Abia, Ebonyi)',
  },
];

export function getTargetAudienceLabel(area?: DeliveryCoverageLevel): string {
  const matched = DELIVERY_COVERAGE_OPTIONS.find((opt) => opt.value === area);
  return matched ? matched.label : '';
}

export interface ResolvedStallDeliveryConfig {
  vendorState: SEState;
  vendorLga: string;
  vendorTown: string;
  vendorMarket: string;
  targetAudienceArea?: DeliveryCoverageLevel;
  pickupAvailable: boolean;
  pickupLocation: string;
  deliveryInMarketEnabled: boolean;
  deliveryInMarketFee: number;
  deliveryInTownEnabled: boolean;
  deliveryInTownFee: number;
  deliveryInLgaEnabled: boolean;
  deliveryInLgaFee: number;
  deliveryInStateEnabled: boolean;
  deliveryInStateFee: number;
  deliveryOtherSEEnabled: boolean;
  deliveryOtherSEFee: number;
  deliveryNote: string;
  offersDelivery: boolean;
  deliveryFee: number;
  deliveryAreas: string;
  estimatedDeliveryTime: string;
}

export function stallOffersDelivery(
  stall: Pick<
    Stall,
    | 'offersDelivery'
    | 'deliveryInMarketEnabled'
    | 'deliveryInTownEnabled'
    | 'deliveryInLgaEnabled'
    | 'deliveryInStateEnabled'
    | 'deliveryOtherSEEnabled'
  >
): boolean {
  const anyTier = Boolean(
    stall.deliveryInMarketEnabled ||
      stall.deliveryInTownEnabled ||
      stall.deliveryInLgaEnabled ||
      stall.deliveryInStateEnabled ||
      stall.deliveryOtherSEEnabled
  );
  if (typeof stall.offersDelivery === 'boolean') {
    return stall.offersDelivery || anyTier;
  }
  return anyTier;
}

export interface DeliveryOptionChoice {
  type: OrderDeliveryType;
  label: string;
  shortLabel: string;
  fee: number;
  description: string;
}

export function getEffectiveVendorTown(
  stall: Pick<Stall, 'town' | 'townOrMarket' | 'marketName' | 'areaName' | 'lga' | 'state'>
): string {
  const candidates = [
    stall.town,
    stall.townOrMarket,
    stall.marketName,
    stall.areaName,
    stall.lga,
    stall.state,
  ];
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
  const vendorLga = (stall.lga || '').trim() || vendorState;
  const vendorTown = getEffectiveVendorTown(stall);
  const vendorMarket = (stall.marketName || '').trim() || vendorTown;
  const pickupAvailable = stall.pickupAvailable !== false;
  const pickupLocation = (
    stall.pickupLocation ||
    stall.areaName ||
    (stall.marketName && stall.marketName !== 'Online / Delivery Only' ? stall.marketName : '') ||
    stall.lga ||
    vendorTown
  ).trim();

  const deliveryInMarketEnabled = Boolean(stall.deliveryInMarketEnabled);
  const deliveryInMarketFee = Math.max(0, Math.round(Number(stall.deliveryInMarketFee) || 0));
  const deliveryInTownEnabled = Boolean(stall.deliveryInTownEnabled);
  const deliveryInTownFee = Math.max(
    0,
    Math.round(Number(stall.deliveryInTownFee ?? stall.deliveryFee) || 0)
  );
  const deliveryInLgaEnabled = Boolean(stall.deliveryInLgaEnabled);
  const deliveryInLgaFee = Math.max(0, Math.round(Number(stall.deliveryInLgaFee) || 0));
  const deliveryInStateEnabled = Boolean(stall.deliveryInStateEnabled);
  const deliveryInStateFee = Math.max(0, Math.round(Number(stall.deliveryInStateFee) || 0));
  const deliveryOtherSEEnabled = Boolean(stall.deliveryOtherSEEnabled);
  const deliveryOtherSEFee = Math.max(0, Math.round(Number(stall.deliveryOtherSEFee) || 0));

  const anySpecificTier =
    deliveryInMarketEnabled ||
    deliveryInTownEnabled ||
    deliveryInLgaEnabled ||
    deliveryInStateEnabled ||
    deliveryOtherSEEnabled;
  const effectiveTownFallback = Boolean(stall.offersDelivery && !anySpecificTier);

  const deliveryNote = (stall.deliveryNote || '').trim();
  const offersDelivery = stallOffersDelivery({
    offersDelivery: stall.offersDelivery,
    deliveryInMarketEnabled,
    deliveryInTownEnabled: deliveryInTownEnabled || effectiveTownFallback,
    deliveryInLgaEnabled,
    deliveryInStateEnabled,
    deliveryOtherSEEnabled,
  });
  const deliveryFee = Math.max(
    0,
    Math.round(
      Number(
        stall.deliveryFee ??
          (deliveryInMarketEnabled ? deliveryInMarketFee : undefined) ??
          stall.deliveryInTownFee
      ) || 0
    )
  );
  const deliveryAreas = (stall.deliveryAreas || '').trim();
  const estimatedDeliveryTime = (stall.estimatedDeliveryTime || '').trim();

  return {
    vendorState,
    vendorLga,
    vendorTown,
    vendorMarket,
    targetAudienceArea: stall.targetAudienceArea,
    pickupAvailable,
    pickupLocation,
    deliveryInMarketEnabled,
    deliveryInMarketFee,
    deliveryInTownEnabled: deliveryInTownEnabled || effectiveTownFallback,
    deliveryInTownFee,
    deliveryInLgaEnabled,
    deliveryInLgaFee,
    deliveryInStateEnabled,
    deliveryInStateFee,
    deliveryOtherSEEnabled,
    deliveryOtherSEFee,
    deliveryNote,
    offersDelivery,
    deliveryFee,
    deliveryAreas,
    estimatedDeliveryTime,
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

  if (cfg.deliveryInMarketEnabled) {
    options.push({
      type: 'in_market',
      label: `My Market (${cfg.vendorMarket}): ₦${cfg.deliveryInMarketFee.toLocaleString()}`,
      shortLabel: `Inside ${cfg.vendorMarket}`,
      fee: cfg.deliveryInMarketFee,
      description: `Delivery inside ${cfg.vendorMarket}`,
    });
  }

  if (cfg.deliveryInTownEnabled) {
    options.push({
      type: 'in_town',
      label: `My Town (${cfg.vendorTown}): ₦${cfg.deliveryInTownFee.toLocaleString()}`,
      shortLabel: `Delivery in ${cfg.vendorTown}`,
      fee: cfg.deliveryInTownFee,
      description: `Local rider delivery inside ${cfg.vendorTown}`,
    });
  }

  if (cfg.deliveryInLgaEnabled) {
    options.push({
      type: 'in_lga',
      label: `My LGA (${cfg.vendorLga}): ₦${cfg.deliveryInLgaFee.toLocaleString()}`,
      shortLabel: `Delivery in ${cfg.vendorLga} LGA`,
      fee: cfg.deliveryInLgaFee,
      description: `Dispatch delivery across ${cfg.vendorLga} LGA`,
    });
  }

  if (cfg.deliveryInStateEnabled) {
    options.push({
      type: 'in_state',
      label: `My State (${cfg.vendorState}): ₦${cfg.deliveryInStateFee.toLocaleString()}`,
      shortLabel: `Delivery in ${cfg.vendorState}`,
      fee: cfg.deliveryInStateFee,
      description: `Dispatch delivery anywhere inside ${cfg.vendorState} State`,
    });
  }

  if (cfg.deliveryOtherSEEnabled) {
    options.push({
      type: 'other_se_state',
      label: `All South East: ₦${cfg.deliveryOtherSEFee.toLocaleString()}`,
      shortLabel: 'All South East Delivery',
      fee: cfg.deliveryOtherSEFee,
      description: 'Waybill / dispatch across Anambra, Enugu, Imo, Abia & Ebonyi',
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
  if (deliveryType === 'in_market') {
    return fallbackOption || 'Delivery in Market';
  }
  if (deliveryType === 'in_town') {
    return vendorTown ? `Delivery in ${vendorTown}` : fallbackOption || 'Delivery in Town';
  }
  if (deliveryType === 'in_lga') {
    return fallbackOption || 'Delivery in LGA';
  }
  if (deliveryType === 'in_state') {
    return vendorState ? `Delivery in ${vendorState}` : fallbackOption || 'Delivery in State';
  }
  if (deliveryType === 'other_se_state') {
    return 'All South East Delivery';
  }
  return fallbackOption || 'Pickup FREE';
}

export function getLowestDeliveryFeeForStall(stall: Stall): number | null {
  const cfg = resolveStallDeliveryConfig(stall);
  const fees: number[] = [];
  if (cfg.deliveryInMarketEnabled) fees.push(cfg.deliveryInMarketFee);
  if (cfg.deliveryInTownEnabled) fees.push(cfg.deliveryInTownFee);
  if (cfg.deliveryInLgaEnabled) fees.push(cfg.deliveryInLgaFee);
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

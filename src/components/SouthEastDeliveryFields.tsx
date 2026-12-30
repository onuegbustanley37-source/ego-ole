import React from 'react';
import { Truck, Users } from 'lucide-react';
import { DeliveryCoverageLevel, SEState } from '../types/market';
import { DELIVERY_COVERAGE_OPTIONS } from '../lib/deliveryUtils';

export interface SouthEastDeliveryFormValue {
  targetAudienceArea: DeliveryCoverageLevel | '';
  offersDelivery: boolean;
  deliveryInMarketEnabled: boolean;
  deliveryInMarketFee: string;
  deliveryInTownEnabled: boolean;
  deliveryInTownFee: string;
  deliveryInLgaEnabled: boolean;
  deliveryInLgaFee: string;
  deliveryInStateEnabled: boolean;
  deliveryInStateFee: string;
  deliveryOtherSEEnabled: boolean;
  deliveryOtherSEFee: string;
  deliveryAreas?: string;
  estimatedDeliveryTime?: string;
  deliveryNote?: string;
}

interface SouthEastDeliveryFieldsProps {
  value: SouthEastDeliveryFormValue;
  onChange: (next: SouthEastDeliveryFormValue) => void;
  selectedState?: SEState | '';
  selectedLga?: string;
  selectedTown?: string;
  selectedMarket?: string;
  audienceTitle?: string;
  deliveryQuestion?: string;
  showExtraFields?: boolean;
  compact?: boolean;
}

export const EMPTY_SOUTH_EAST_DELIVERY_VALUE: SouthEastDeliveryFormValue = {
  targetAudienceArea: '',
  offersDelivery: false,
  deliveryInMarketEnabled: false,
  deliveryInMarketFee: '',
  deliveryInTownEnabled: false,
  deliveryInTownFee: '',
  deliveryInLgaEnabled: false,
  deliveryInLgaFee: '',
  deliveryInStateEnabled: false,
  deliveryInStateFee: '',
  deliveryOtherSEEnabled: false,
  deliveryOtherSEFee: '',
  deliveryAreas: '',
  estimatedDeliveryTime: '',
  deliveryNote: '',
};

type CoverageTierMeta = {
  key: DeliveryCoverageLevel;
  label: string;
  enabledField:
    | 'deliveryInMarketEnabled'
    | 'deliveryInTownEnabled'
    | 'deliveryInLgaEnabled'
    | 'deliveryInStateEnabled'
    | 'deliveryOtherSEEnabled';
  feeField:
    | 'deliveryInMarketFee'
    | 'deliveryInTownFee'
    | 'deliveryInLgaFee'
    | 'deliveryInStateFee'
    | 'deliveryOtherSEFee';
  placeholder: string;
};

const COVERAGE_TIERS: CoverageTierMeta[] = [
  {
    key: 'market_only',
    label: 'My Market Only',
    enabledField: 'deliveryInMarketEnabled',
    feeField: 'deliveryInMarketFee',
    placeholder: 'e.g. 500',
  },
  {
    key: 'town_only',
    label: 'My Town Only',
    enabledField: 'deliveryInTownEnabled',
    feeField: 'deliveryInTownFee',
    placeholder: 'e.g. 1000',
  },
  {
    key: 'lga_only',
    label: 'My LGA Only',
    enabledField: 'deliveryInLgaEnabled',
    feeField: 'deliveryInLgaFee',
    placeholder: 'e.g. 1500',
  },
  {
    key: 'state_only',
    label: 'My State Only',
    enabledField: 'deliveryInStateEnabled',
    feeField: 'deliveryInStateFee',
    placeholder: 'e.g. 2500',
  },
  {
    key: 'all_south_east',
    label: 'All South East',
    enabledField: 'deliveryOtherSEEnabled',
    feeField: 'deliveryOtherSEFee',
    placeholder: 'e.g. 4000',
  },
];

export const SouthEastDeliveryFields: React.FC<SouthEastDeliveryFieldsProps> = ({
  value,
  onChange,
  selectedState,
  selectedLga,
  selectedTown,
  selectedMarket,
  audienceTitle = 'Target Audience Area',
  deliveryQuestion = 'Does this vendor offer delivery?',
  showExtraFields = true,
  compact = false,
}) => {
  const getTierHint = (key: DeliveryCoverageLevel): string => {
    if (key === 'market_only') {
      return selectedMarket ? `Inside ${selectedMarket}` : 'Buyers inside this market';
    }
    if (key === 'town_only') {
      return selectedTown ? `Inside ${selectedTown}` : 'Anywhere in this town';
    }
    if (key === 'lga_only') {
      return selectedLga ? `Across ${selectedLga} LGA` : 'Anywhere in this LGA';
    }
    if (key === 'state_only') {
      return selectedState ? `Across ${selectedState} State` : 'Anywhere in this State';
    }
    return 'Anambra, Enugu, Imo, Abia & Ebonyi';
  };

  return (
    <div className="space-y-4">
      {/* Target Audience Area */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-700 shrink-0" />
          <label className="text-xs font-bold text-slate-900">
            {audienceTitle} <span className="text-rose-600">*</span>
          </label>
        </div>
        <select
          value={value.targetAudienceArea}
          onChange={(e) =>
            onChange({
              ...value,
              targetAudienceArea: e.target.value as DeliveryCoverageLevel | '',
            })
          }
          className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
        >
          <option value="">-- Select Target Audience Area --</option>
          {DELIVERY_COVERAGE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-slate-500">
          Choose the primary customer reach for this store across the South East.
        </p>
      </div>

      {/* Delivery Offer Toggle + 5-Tier Coverage Fees */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="text-xs font-bold text-slate-900">{deliveryQuestion}</span>
          </div>
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
            <button
              type="button"
              onClick={() => onChange({ ...value, offersDelivery: true })}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                value.offersDelivery
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, offersDelivery: false })}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                !value.offersDelivery
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              No
            </button>
          </div>
        </div>

        {value.offersDelivery ? (
          <div className="space-y-2.5 pt-1">
            <p className="text-[11px] font-semibold text-emerald-900">
              Select Delivery Coverage Levels — Delivery Fee (₦) is optional (leave blank to show &ldquo;Delivery: Discuss with seller&rdquo;):
            </p>
            <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
              {COVERAGE_TIERS.map((tier) => {
                const enabled = Boolean(value[tier.enabledField]);
                const feeValue = value[tier.feeField];
                return (
                  <div
                    key={tier.key}
                    className={`rounded-xl border p-2.5 transition ${
                      enabled
                        ? 'border-emerald-400 bg-white shadow-xs'
                        : 'border-slate-200 bg-white/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) =>
                            onChange({
                              ...value,
                              [tier.enabledField]: e.target.checked,
                            })
                          }
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-slate-900">
                            {tier.label}
                          </span>
                          <span className="block text-[11px] text-slate-500 truncate">
                            {getTierHint(tier.key)}
                          </span>
                        </span>
                      </label>

                      <div className="flex items-center gap-1.5 sm:w-44 shrink-0">
                        <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                          Fee (₦) <span className="font-normal text-slate-400">opt.</span>
                        </span>
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={feeValue}
                          onChange={(e) => {
                            const raw = e.target.value;
                            onChange({
                              ...value,
                              [tier.enabledField]: raw.trim() !== '' ? true : enabled,
                              [tier.feeField]: raw,
                            });
                          }}
                          placeholder={`Optional (${tier.placeholder})`}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {showExtraFields && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Specific Delivery Areas (optional)
                  </label>
                  <input
                    type="text"
                    value={value.deliveryAreas || ''}
                    onChange={(e) =>
                      onChange({ ...value, deliveryAreas: e.target.value })
                    }
                    placeholder="e.g. Awka, Onitsha, Enugu"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Estimated Delivery Time (optional)
                  </label>
                  <input
                    type="text"
                    value={value.estimatedDeliveryTime || ''}
                    onChange={(e) =>
                      onChange({ ...value, estimatedDeliveryTime: e.target.value })
                    }
                    placeholder="e.g. 30 - 60 mins or Same day"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-600">
            Customers will see Pickup FREE at store location.
          </p>
        )}
      </div>
    </div>
  );
};

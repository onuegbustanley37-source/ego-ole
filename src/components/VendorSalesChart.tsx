import React, { useMemo, useState } from 'react';
import { formatNaira } from '../lib/utils';
import { DailySalesPoint } from '../lib/trustAndWallet';

interface VendorSalesChartProps {
  series: DailySalesPoint[];
  title?: string;
}

export const VendorSalesChart: React.FC<VendorSalesChartProps> = ({
  series,
  title = 'Daily Sales Trend (Last 14 Days)',
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxAmount = useMemo(() => {
    const peak = series.reduce((m, pt) => Math.max(m, pt.amount), 0);
    return peak > 0 ? peak : 10000;
  }, [series]);

  const totalPeriodSales = useMemo(
    () => series.reduce((sum, pt) => sum + pt.amount, 0),
    [series]
  );

  const activePoint =
    hoveredIdx !== null && series[hoveredIdx]
      ? series[hoveredIdx]
      : series[series.length - 1] || null;

  return (
    <div className="rounded-xl border border-[#E2E8F0] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#0F172A] dark:text-[#FFFFFF]">
            {title}
          </h3>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            Settled &amp; escrow-backed gross merchant volume
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="font-mono text-base sm:text-lg font-extrabold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
            {formatNaira(activePoint && hoveredIdx !== null ? activePoint.amount : totalPeriodSales)}
          </p>
          <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {activePoint && hoveredIdx !== null
              ? `${activePoint.label} · ${activePoint.ordersCount} ${activePoint.ordersCount === 1 ? 'order' : 'orders'}`
              : `14-day cumulative volume`}
          </p>
        </div>
      </div>

      <div className="relative pt-2">
        <div className="grid grid-cols-14 gap-1 sm:gap-2 items-end h-36 sm:h-44 border-b border-[#E2E8F0] dark:border-[#262626] pb-2">
          {series.map((pt, idx) => {
            const pct = pt.amount > 0 ? Math.max(8, Math.round((pt.amount / maxAmount) * 100)) : 4;
            const isActive = hoveredIdx === idx;
            const hasSales = pt.amount > 0;
            return (
              <div
                key={pt.dateKey}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx)}
                className="h-full flex flex-col justify-end items-center group cursor-pointer"
                title={`${pt.label}: ${formatNaira(pt.amount)} (${pt.ordersCount} orders)`}
              >
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full max-w-[22px] rounded-t-md transition-all duration-200 ${
                    isActive
                      ? 'bg-[#15803D] ring-2 ring-[#16A34A]/30'
                      : hasSales
                        ? 'bg-[#16A34A] hover:bg-[#15803D]'
                        : 'bg-[#E2E8F0] dark:bg-[#1E293B]'
                  }`}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] tabular-nums">
          <span>{series[0]?.shortLabel}</span>
          <span className="hidden sm:inline">{series[Math.floor(series.length / 2)]?.shortLabel}</span>
          <span>{series[series.length - 1]?.shortLabel}</span>
        </div>
      </div>
    </div>
  );
};

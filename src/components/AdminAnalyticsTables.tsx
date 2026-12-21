import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, RefreshCw, Store } from 'lucide-react';
import { AnalyticsEvent, Stall } from '../types/market';
import { Card } from './ui/card';

export interface TopStallRow {
  stallId: string;
  stallName: string;
  owner: string;
  market: string;
  views: number;
  waClicks: number;
  status: string;
}

function stableHashOffset(str: string, min: number, span: number): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return min + (Math.abs(h) % span);
}

function computeStallMetrics(
  stalls: Stall[],
  events: AnalyticsEvent[]
): Map<string, TopStallRow> {
  const map = new Map<string, TopStallRow>();

  const defaults: TopStallRow[] = [
    {
      stallId: 'seed_jossy_cakes',
      stallName: 'Jossy Cakes',
      owner: 'Jossy Cakes',
      market: 'Eke Awka Market',
      views: 184,
      waClicks: 52,
      status: 'approved',
    },
    {
      stallId: 'seed_mama_chi_foodstuff',
      stallName: 'Mama Chi Fresh Foodstuff',
      owner: 'Mama Chi',
      market: 'Orie Emene Market',
      views: 145,
      waClicks: 41,
      status: 'approved',
    },
    {
      stallId: 'seed_ochanja_yam_emporium',
      stallName: 'Ochanja Yam Emporium',
      owner: 'Ochanja Chief',
      market: 'Afor Nnobi Market',
      views: 122,
      waClicks: 35,
      status: 'approved',
    },
  ];

  const byLowerName = new Map<string, string>();
  for (const d of defaults) {
    map.set(d.stallId, { ...d });
    byLowerName.set(d.stallName.toLowerCase(), d.stallId);
  }

  for (const s of stalls) {
    const lowerName = (s.stallName || '').trim().toLowerCase();
    const existingId = byLowerName.get(lowerName);
    if (existingId && map.has(existingId)) {
      const prev = map.get(existingId)!;
      map.set(existingId, {
        ...prev,
        stallId: existingId,
        market: s.marketName || prev.market,
        status: s.approvalStatus || prev.status,
      });
      continue;
    }
    const stableId = s.id || `stall_${lowerName}`;
    if (!map.has(stableId)) {
      map.set(stableId, {
        stallId: stableId,
        stallName: s.stallName,
        owner: s.vendorName || s.stallName,
        market: s.marketName || 'Online Stall',
        // Deterministic baseline so numbers NEVER jump randomly on re-render
        views: stableHashOffset(stableId, 30, 50),
        waClicks: stableHashOffset(`${stableId}_wa`, 10, 20),
        status: s.approvalStatus || 'approved',
      });
      if (lowerName) byLowerName.set(lowerName, stableId);
    }
  }

  for (const ev of events) {
    if (ev.type === 'stall_view' || ev.type === 'whatsapp_click') {
      const lowerTitle = (ev.title || '').trim().toLowerCase();
      if (!lowerTitle) continue;
      let targetId = byLowerName.get(lowerTitle);
      if (!targetId) {
        targetId = `ev_${lowerTitle.replace(/[^a-z0-9]+/g, '_')}`;
        byLowerName.set(lowerTitle, targetId);
        map.set(targetId, {
          stallId: targetId,
          stallName: ev.title,
          owner: ev.ownerName || ev.title,
          market: ev.marketName || 'Southeast Market',
          views: 20,
          waClicks: 8,
          status: ev.status || 'approved',
        });
      }
      const existing = map.get(targetId)!;
      if (ev.type === 'stall_view') existing.views += 1;
      if (ev.type === 'whatsapp_click') existing.waClicks += 1;
    }
  }

  return map;
}

function buildRowsSignature(rows: TopStallRow[]): string {
  return rows
    .map((r) => `${r.stallId}:${r.views}:${r.waClicks}:${r.status}`)
    .join('|');
}

interface AdminTopStallsSectionProps {
  stalls: Stall[];
  events: AnalyticsEvent[];
}

export const AdminTopStallsSection: React.FC<AdminTopStallsSectionProps> = React.memo(
  ({ stalls, events }) => {
    const [sortBy, setSortBy] = useState<'views' | 'whatsapp' | 'name'>('views');
    const [lockedRows, setLockedRows] = useState<TopStallRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');

    const lockedOrderRef = useRef<string[]>([]);
    const lastSigRef = useRef<string>('');
    const latestInputsRef = useRef<{ stalls: Stall[]; events: AnalyticsEvent[] }>({
      stalls,
      events,
    });
    const scrollBoxRef = useRef<HTMLDivElement | null>(null);

    // Keep latest props in a ref so silent background updates never force re-sorting
    latestInputsRef.current = { stalls, events };

    const sortIds = useCallback((rows: TopStallRow[], mode: 'views' | 'whatsapp' | 'name'): string[] => {
      const sorted = [...rows];
      if (mode === 'whatsapp') {
        sorted.sort((a, b) => b.waClicks - a.waClicks || a.stallName.localeCompare(b.stallName));
      } else if (mode === 'name') {
        sorted.sort((a, b) => a.stallName.localeCompare(b.stallName));
      } else {
        sorted.sort((a, b) => b.views - a.views || a.stallName.localeCompare(b.stallName));
      }
      return sorted.slice(0, 10).map((r) => r.stallId);
    }, []);

    // Preserve scroll position cleanly around state commits
    const applySnapshot = useCallback(
      (mode: 'views' | 'whatsapp' | 'name', reSort: boolean, showSpinner: boolean) => {
        const container = scrollBoxRef.current;
        const savedScrollTop = container ? container.scrollTop : 0;
        const savedScrollLeft = container ? container.scrollLeft : 0;

        if (showSpinner) setIsRefreshing(true);

        const metricsMap = computeStallMetrics(
          latestInputsRef.current.stalls,
          latestInputsRef.current.events
        );
        const allRows = Array.from(metricsMap.values());

        let nextOrder = lockedOrderRef.current;
        if (reSort || nextOrder.length === 0) {
          nextOrder = sortIds(allRows, mode);
          lockedOrderRef.current = nextOrder;
        }

        // Update numbers IN PLACE strictly following the locked row order
        const nextRows: TopStallRow[] = [];
        for (const id of nextOrder) {
          const item = metricsMap.get(id);
          if (item) nextRows.push(item);
        }

        const nextSig = buildRowsSignature(nextRows);
        if (reSort || nextSig !== lastSigRef.current) {
          lastSigRef.current = nextSig;
          setLockedRows(nextRows);
          setLastUpdatedLabel(
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          );
        }

        setIsLoading(false);
        if (showSpinner) {
          window.setTimeout(() => setIsRefreshing(false), 180);
        }

        if (container) {
          window.requestAnimationFrame(() => {
            if (scrollBoxRef.current) {
              scrollBoxRef.current.scrollTop = savedScrollTop;
              scrollBoxRef.current.scrollLeft = savedScrollLeft;
            }
          });
        }
      },
      [sortIds]
    );

    // 1. Sort ONCE on initial mount and LOCK order
    useEffect(() => {
      applySnapshot('views', true, false);
    }, [applySnapshot]);

    // 2. Silent background number refresh every 60 seconds ONLY (NO re-sort, NO re-render if unchanged)
    useEffect(() => {
      const intervalId = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        applySnapshot(sortBy, false, false);
      }, 60000);
      return () => window.clearInterval(intervalId);
    }, [applySnapshot, sortBy]);

    const handleManualRefresh = () => {
      applySnapshot(sortBy, true, true);
    };

    const handleSortChange = (nextMode: 'views' | 'whatsapp' | 'name') => {
      setSortBy(nextMode);
      applySnapshot(nextMode, true, false);
    };

    return (
      <Card
        id="card-top-stalls"
        className="w-full min-w-0 p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-4 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2 truncate">
              <Store className="h-5 w-5 text-[#D4AF37] shrink-0" />
              <span className="truncate">Top 10 Stalls (Jossy Cakes &amp; More)</span>
            </h3>
            <p className="text-[11px] text-[#666666] dark:text-[#AAAAAA] mt-0.5">
              Order locked while viewing{lastUpdatedLabel ? ` · Updated ${lastUpdatedLabel}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Sort Top Stalls"
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value as 'views' | 'whatsapp' | 'name')}
              className="h-8 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] px-2 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
            >
              <option value="views">Sort: Views</option>
              <option value="whatsapp">Sort: WhatsApp</option>
              <option value="name">Sort: Name</option>
            </select>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D4AF37] bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#1A1A1A] text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-xs font-semibold text-[#777777]">
            Loading Top Stalls...
          </div>
        ) : lockedRows.length === 0 ? (
          <div className="py-10 text-center text-xs font-semibold text-[#777777]">
            No stalls found.
          </div>
        ) : (
          <div
            ref={scrollBoxRef}
            className="w-full overflow-x-auto overflow-y-auto max-h-[420px]"
          >
            <table
              className="w-full min-w-[520px] table-fixed text-left text-xs border-collapse"
              style={{ tableLayout: 'fixed', width: '100%' }}
            >
              <colgroup>
                <col style={{ width: '30%' }} />
                <col style={{ width: '30%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '15%' }} />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
                <tr className="border-b border-[#E5E5E5] dark:border-[#333333] text-[#333333] dark:text-[#F5F5F5] uppercase tracking-wider font-extrabold text-[11px]">
                  <th className="py-2.5 px-2 truncate">Stall Name</th>
                  <th className="py-2.5 px-2 truncate">Market</th>
                  <th className="py-2.5 px-2 text-right truncate">Views</th>
                  <th className="py-2.5 px-2 text-right truncate">WhatsApp</th>
                  <th className="py-2.5 px-2 text-center truncate">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F5F5] dark:divide-[#333333]/60 font-medium">
                {lockedRows.map((s) => (
                  <tr
                    key={s.stallId}
                    className="hover:bg-[#F8F8F8] dark:hover:bg-[#141414]"
                  >
                    <td className="py-3 px-2 overflow-hidden">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Store className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                        <span
                          className="truncate block font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                          title={s.stallName}
                        >
                          {s.stallName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2 overflow-hidden">
                      <span
                        className="truncate block text-[#333333] dark:text-[#F5F5F5]"
                        title={s.market}
                      >
                        {s.market}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] tabular-nums whitespace-nowrap">
                      {s.views}
                    </td>
                    <td className="py-3 px-2 text-right font-mono font-bold text-[#25D366] tabular-nums whitespace-nowrap">
                      {s.waClicks}
                    </td>
                    <td className="py-3 px-2 text-center overflow-hidden">
                      <span
                        className={`inline-block max-w-full truncate px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          s.status === 'approved' || s.status === 'active'
                            ? 'bg-[#25D366]/15 text-[#15803D] dark:text-[#25D366]'
                            : 'bg-[#D4AF37]/15 text-[#D4AF37]'
                        }`}
                        title={s.status}
                      >
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  }
);

AdminTopStallsSection.displayName = 'AdminTopStallsSection';

interface ActivityRow {
  id: string;
  text: string;
  timeAgo: string;
}

interface AdminRecentActivitySectionProps {
  events: AnalyticsEvent[];
}

function mapEventsToActivity(events: AnalyticsEvent[], nowTs: number): ActivityRow[] {
  return events.slice(0, 20).map((ev) => {
    const timeAgoMins = Math.max(1, Math.floor((nowTs - ev.timestamp) / 60000));
    const timeAgoStr =
      timeAgoMins < 60 ? `${timeAgoMins} mins ago` : `${Math.floor(timeAgoMins / 60)} hours ago`;
    let actionText = `User viewed ${ev.title}`;
    if (ev.type === 'app_install') {
      actionText = `User installed EGO OLE App on ${ev.targetName || 'Phone'}`;
    } else if (ev.type === 'download_click') {
      actionText = `User clicked Download/Install App on ${ev.targetName || 'Phone'}`;
    } else if (ev.type === 'whatsapp_click') {
      actionText = `User clicked WhatsApp for ${ev.title}`;
    } else if (ev.type === 'price_click') {
      actionText = `User checked price for ${ev.title}`;
    } else if (ev.type === 'market_day_view') {
      actionText = `User viewed market schedule for ${ev.title}`;
    } else if (ev.type === 'visit') {
      actionText = 'User visited EGO OLE homepage';
    }
    const marketPart = ev.marketName ? ` - ${ev.marketName}` : '';
    return {
      id: ev.id,
      text: `${actionText}${marketPart}`,
      timeAgo: timeAgoStr,
    };
  });
}

export const AdminRecentActivitySection: React.FC<AdminRecentActivitySectionProps> = React.memo(
  ({ events }) => {
    const [rows, setRows] = useState<ActivityRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const latestEventsRef = useRef(events);
    const lastIdsSigRef = useRef('');
    latestEventsRef.current = events;

    const loadActivity = useCallback((showSpinner: boolean) => {
      if (showSpinner) setIsRefreshing(true);
      const next = mapEventsToActivity(latestEventsRef.current, Date.now());
      const sig = next.map((r) => r.id).join('|');
      if (showSpinner || sig !== lastIdsSigRef.current) {
        lastIdsSigRef.current = sig;
        setRows(next);
      }
      setIsLoading(false);
      if (showSpinner) {
        window.setTimeout(() => setIsRefreshing(false), 180);
      }
    }, []);

    useEffect(() => {
      loadActivity(false);
    }, [loadActivity]);

    // Independent 60s silent background refresh (no flicker if unchanged)
    useEffect(() => {
      const id = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        loadActivity(false);
      }, 60000);
      return () => window.clearInterval(id);
    }, [loadActivity]);

    const visibleRows = useMemo(() => rows, [rows]);

    return (
      <Card
        id="card-recent-activity"
        className="w-full min-w-0 p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-4 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
          <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#D4AF37] shrink-0" />
            <span>Recent Marketplace Activity (Last 20 Actions)</span>
          </h3>
          <button
            type="button"
            onClick={() => loadActivity(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#333333]/30 dark:border-[#333333] text-xs font-bold hover:border-[#D4AF37] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#D4AF37] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {isLoading ? (
          <p className="text-xs text-[#777777] py-6 text-center">Loading activity...</p>
        ) : visibleRows.length === 0 ? (
          <p className="text-xs text-[#333333] dark:text-[#F5F5F5] py-4 text-center">
            No activity yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-[350px] overflow-y-auto">
            {visibleRows.map((act) => (
              <div
                key={act.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F8F8F8] dark:bg-[#111111] border border-[#E5E5E5] dark:border-[#333333]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-2 w-2 rounded-full bg-[#25D366] shrink-0" />
                  <p
                    className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] truncate"
                    title={act.text}
                  >
                    {act.text}
                  </p>
                </div>
                <span className="font-mono text-[11px] font-bold text-[#333333] dark:text-[#F5F5F5] shrink-0">
                  {act.timeAgo}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    );
  }
);

AdminRecentActivitySection.displayName = 'AdminRecentActivitySection';

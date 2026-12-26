import { CategoryRecord, PriceEntry, Stall, StallItem } from '../types/market';

export const OTHER_CATEGORY_SENTINEL = '__other__';

export function normalizeCategoryKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function formatCategoryDisplay(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const hasUpper = /[A-Z]/.test(cleaned);
  const hasLower = /[a-z]/.test(cleaned);
  // Preserve deliberate mixed casing like "Meat & Fish", normalize all-lower or all-upper
  if (hasUpper && hasLower) return cleaned;
  return cleaned
    .split(' ')
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function parseTagsInput(raw: string, maxTags = 5): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxTags) break;
  }
  return out;
}

export interface SuggestedCategorySummary {
  name: string;
  normalizedKey: string;
  itemCount: number;
  stallCount: number;
  sampleItems: string[];
  status: 'official' | 'suggested' | 'merged';
  mergedInto?: string;
  recordId?: string;
}

export function buildCategoryDirectory(params: {
  officialDefaults: string[];
  categoryRecords: CategoryRecord[];
  stalls: Stall[];
  stallItems: StallItem[];
  prices: PriceEntry[];
}) {
  const { officialDefaults, categoryRecords, stalls, stallItems, prices } = params;

  const mergeMap = new Map<string, string>();
  const officialMap = new Map<string, string>();
  const rejectedSet = new Set<string>();
  const recordByKey = new Map<string, CategoryRecord>();

  for (const def of officialDefaults) {
    officialMap.set(normalizeCategoryKey(def), def);
  }

  for (const rec of categoryRecords) {
    const key = normalizeCategoryKey(rec.normalizedKey || rec.name);
    if (!key) continue;
    recordByKey.set(key, rec);
    if (rec.status === 'official') {
      officialMap.set(key, formatCategoryDisplay(rec.name));
    } else if (rec.status === 'merged' && rec.mergedInto) {
      mergeMap.set(key, formatCategoryDisplay(rec.mergedInto));
    } else if (rec.status === 'rejected' && !officialMap.has(key)) {
      rejectedSet.add(key);
    }
  }

  const resolveEffectiveCategory = (raw: string): string => {
    const key = normalizeCategoryKey(raw);
    if (!key) return '';
    if (rejectedSet.has(key)) {
      return officialMap.get('other') || 'Other';
    }
    const mergedTarget = mergeMap.get(key);
    if (mergedTarget) {
      const targetKey = normalizeCategoryKey(mergedTarget);
      return officialMap.get(targetKey) || mergedTarget;
    }
    const officialHit = officialMap.get(key);
    if (officialHit) return officialHit;
    const rec = recordByKey.get(key);
    if (rec) return formatCategoryDisplay(rec.name);
    return formatCategoryDisplay(raw);
  };

  // Track usage of every category across active stalls, stallItems, prices, and categoryRecords
  const usageMap = new Map<
    string,
    {
      display: string;
      itemCount: number;
      stallIds: Set<string>;
      sampleItems: Set<string>;
    }
  >();

  const trackUsage = (rawCategory: string, stallId?: string, itemName?: string) => {
    const rawKey = normalizeCategoryKey(rawCategory);
    if (!rawKey || rejectedSet.has(rawKey)) return;
    const effective = resolveEffectiveCategory(rawCategory);
    if (!effective) return;
    const key = normalizeCategoryKey(effective);
    if (rejectedSet.has(key)) return;
    const existing = usageMap.get(key) || {
      display: effective,
      itemCount: 0,
      stallIds: new Set<string>(),
      sampleItems: new Set<string>(),
    };
    if (itemName) {
      existing.itemCount += 1;
      if (existing.sampleItems.size < 4) existing.sampleItems.add(itemName);
    }
    if (stallId) existing.stallIds.add(stallId);
    usageMap.set(key, existing);
  };

  for (const s of stalls) {
    if (s.status !== 'active') continue;
    for (const c of s.categories || []) {
      trackUsage(c, s.id);
    }
  }
  for (const si of stallItems) {
    if (si.status !== 'active') continue;
    trackUsage(si.category, si.stallId, si.itemName);
  }
  for (const pr of prices) {
    if (pr.status !== 'active') continue;
    trackUsage(pr.category, pr.stallId, pr.itemName);
  }

  // Build ordered allCategories for Buyers & Vendors:
  // 1) officialDefaults (excluding any merged into something else)
  // 2) Admin-approved official categories
  // 3) Grouped custom/vendor-suggested categories currently used or recorded
  const allCategories: string[] = [];
  const addedKeys = new Set<string>();

  const pushCategory = (catName: string) => {
    const effective = resolveEffectiveCategory(catName);
    const key = normalizeCategoryKey(effective);
    if (!key || rejectedSet.has(key) || addedKeys.has(key)) return;
    addedKeys.add(key);
    allCategories.push(effective);
  };

  for (const def of officialDefaults) {
    pushCategory(def);
  }
  for (const rec of categoryRecords) {
    if (rec.status === 'official') pushCategory(rec.name);
  }
  for (const rec of categoryRecords) {
    if (rec.status === 'suggested') pushCategory(rec.name);
  }
  for (const entry of usageMap.values()) {
    pushCategory(entry.display);
  }

  const officialCategories = allCategories.filter((c) => officialMap.has(normalizeCategoryKey(c)));

  // Build suggested categories list for Admin > Categories
  const suggestedCategories: SuggestedCategorySummary[] = [];
  const seenSuggestedKeys = new Set<string>();

  for (const rec of categoryRecords) {
    if (rec.status === 'suggested') {
      const key = normalizeCategoryKey(rec.name);
      if (seenSuggestedKeys.has(key) || officialMap.has(key) || rejectedSet.has(key)) continue;
      seenSuggestedKeys.add(key);
      const usage = usageMap.get(key);
      suggestedCategories.push({
        name: formatCategoryDisplay(rec.name),
        normalizedKey: key,
        itemCount: usage?.itemCount || 0,
        stallCount: usage?.stallIds.size || 0,
        sampleItems: usage ? Array.from(usage.sampleItems) : [],
        status: 'suggested',
        recordId: rec.id,
      });
    }
  }

  for (const [key, usage] of usageMap.entries()) {
    if (seenSuggestedKeys.has(key) || officialMap.has(key) || mergeMap.has(key) || rejectedSet.has(key)) continue;
    seenSuggestedKeys.add(key);
    const rec = recordByKey.get(key);
    suggestedCategories.push({
      name: usage.display,
      normalizedKey: key,
      itemCount: usage.itemCount,
      stallCount: usage.stallIds.size,
      sampleItems: Array.from(usage.sampleItems),
      status: 'suggested',
      recordId: rec?.id,
    });
  }

  suggestedCategories.sort((a, b) => b.itemCount - a.itemCount || a.name.localeCompare(b.name));

  return {
    allCategories,
    officialCategories,
    suggestedCategories,
    resolveEffectiveCategory,
  };
}

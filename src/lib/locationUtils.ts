export interface GeoSearchResult {
  areaName: string;
  displayName: string;
  lat: number;
  lng: number;
}

const SE_KNOWN_AREAS: GeoSearchResult[] = [
  { areaName: 'Ifite Awka', displayName: 'Ifite Awka, Anambra State', lat: 6.2456, lng: 7.1104 },
  { areaName: 'Eke Awka', displayName: 'Eke Awka, Awka South, Anambra', lat: 6.2105, lng: 7.0719 },
  { areaName: 'Awka', displayName: 'Awka, Anambra State', lat: 6.2108, lng: 7.0741 },
  { areaName: 'Onitsha Main Market', displayName: 'Onitsha North, Anambra State', lat: 6.1498, lng: 6.7857 },
  { areaName: 'Ose Okwodu', displayName: 'Ose Okwodu, Onitsha, Anambra', lat: 6.1434, lng: 6.7798 },
  { areaName: 'Nkwo Nnewi', displayName: 'Nkwo Nnewi, Nnewi North, Anambra', lat: 6.0195, lng: 6.9173 },
  { areaName: 'Ogbete Main Market', displayName: 'Ogbete, Enugu North, Enugu', lat: 6.4402, lng: 7.4943 },
  { areaName: 'New Haven Enugu', displayName: 'New Haven, Enugu State', lat: 6.4531, lng: 7.5236 },
  { areaName: 'Nsukka', displayName: 'Ogige Market, Nsukka, Enugu', lat: 6.8578, lng: 7.3958 },
  { areaName: 'Ekeonunwa Owerri', displayName: 'Ekeonunwa, Owerri Municipal, Imo', lat: 5.4836, lng: 7.0333 },
  { areaName: 'Relief Market Owerri', displayName: 'Relief Market, Owerri, Imo', lat: 5.4682, lng: 7.0439 },
  { areaName: 'Orlu', displayName: 'Nkwo Orlu, Imo State', lat: 5.7956, lng: 7.0351 },
  { areaName: 'Ariaria Aba', displayName: 'Ariaria International Market, Aba, Abia', lat: 5.1216, lng: 7.3452 },
  { areaName: 'Umuahia', displayName: 'Ubani Ibeku, Umuahia, Abia', lat: 5.5249, lng: 7.4946 },
  { areaName: 'Abakaliki', displayName: 'Abakpa Main Market, Abakaliki, Ebonyi', lat: 6.3249, lng: 8.1137 },
  { areaName: 'Afikpo', displayName: 'Eke Market, Afikpo North, Ebonyi', lat: 5.8926, lng: 7.9353 },
];

export const DEFAULT_SE_COORDS = { lat: 6.2105, lng: 7.0719 };

export function getSeedAreaCoords(marketName?: string, state?: string): { lat: number; lng: number } {
  const haystack = `${marketName || ''} ${state || ''}`.toLowerCase();
  const matched = SE_KNOWN_AREAS.find(
    (a) =>
      haystack.includes(a.areaName.toLowerCase()) ||
      a.displayName.toLowerCase().includes((marketName || '').toLowerCase())
  );
  if (matched) return { lat: matched.lat, lng: matched.lng };
  if (state === 'Imo') return { lat: 5.4836, lng: 7.0333 };
  if (state === 'Enugu') return { lat: 6.4402, lng: 7.4943 };
  if (state === 'Abia') return { lat: 5.1216, lng: 7.3452 };
  if (state === 'Ebonyi') return { lat: 6.3249, lng: 8.1137 };
  return DEFAULT_SE_COORDS;
}

export async function searchAreaOnMap(query: string): Promise<GeoSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const lower = trimmed.toLowerCase();
  const localMatches = SE_KNOWN_AREAS.filter(
    (item) =>
      item.areaName.toLowerCase().includes(lower) ||
      item.displayName.toLowerCase().includes(lower)
  );

  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ng&limit=5&addressdetails=1&q=${encodeURIComponent(
        trimmed
      )}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timeout);

    if (res.ok) {
      const json = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
        name?: string;
        address?: Record<string, string>;
      }>;

      const remoteResults: GeoSearchResult[] = json
        .map((row) => {
          const lat = Number(row.lat);
          const lng = Number(row.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          const addr = row.address || {};
          const shortArea =
            row.name ||
            addr.suburb ||
            addr.neighbourhood ||
            addr.town ||
            addr.city ||
            addr.county ||
            trimmed;
          return {
            areaName: shortArea,
            displayName: row.display_name,
            lat,
            lng,
          };
        })
        .filter((x): x is GeoSearchResult => Boolean(x));

      if (remoteResults.length > 0) {
        return remoteResults;
      }
    }
  } catch {
    // Fall back to known Southeast Nigerian areas
  }

  return localMatches;
}

export async function reverseGeocodeArea(lat: number, lng: number): Promise<string> {
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&zoom=15&lat=${lat}&lon=${lng}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as {
        name?: string;
        address?: Record<string, string>;
      };
      const addr = data.address || {};
      const area =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.village ||
        addr.town ||
        addr.city ||
        addr.county ||
        data.name;
      if (area) return area;
    }
  } catch {
    // Fallback below
  }

  let best = SE_KNOWN_AREAS[0];
  let bestDist = Infinity;
  for (const item of SE_KNOWN_AREAS) {
    const dist = Math.hypot(item.lat - lat, item.lng - lng);
    if (dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return bestDist < 0.35 ? best.areaName : `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

/**
 * If showExactLocation is false (privacy mode for Home-Based vendors),
 * shift coordinates deterministically by ~380m–520m to represent nearest junction.
 */
export function getDisplayCoordinates(params: {
  id?: string;
  areaName?: string;
  latitude?: number;
  longitude?: number;
  showExactLocation?: boolean;
}): { lat: number; lng: number; isApproximate: boolean } | null {
  if (typeof params.latitude !== 'number' || typeof params.longitude !== 'number') {
    return null;
  }
  if (!Number.isFinite(params.latitude) || !Number.isFinite(params.longitude)) {
    return null;
  }

  if (params.showExactLocation !== false) {
    return {
      lat: params.latitude,
      lng: params.longitude,
      isApproximate: false,
    };
  }

  const seedStr = `${params.id || ''}_${params.areaName || 'ego_ole'}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }
  const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
  const offsetDeg = 0.0038; // ~420 meters
  return {
    lat: Number((params.latitude + Math.sin(angle) * offsetDeg).toFixed(5)),
    lng: Number((params.longitude + Math.cos(angle) * offsetDeg).toFixed(5)),
    isApproximate: true,
  };
}

export function getGoogleMapsViewUrl(params: {
  lat?: number;
  lng?: number;
  queryFallback: string;
}): string {
  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    return `https://www.google.com/maps/search/?api=1&query=${params.lat},${params.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(params.queryFallback)}`;
}

export function getGoogleMapsDirectionsUrl(params: {
  lat?: number;
  lng?: number;
  queryFallback: string;
}): string {
  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    return `https://www.google.com/maps/dir/?api=1&destination=${params.lat},${params.lng}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(params.queryFallback)}`;
}

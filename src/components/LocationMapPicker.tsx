import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, Navigation, Search, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_SE_COORDS,
  GeoSearchResult,
  getDisplayCoordinates,
  reverseGeocodeArea,
  searchAreaOnMap,
} from '../lib/locationUtils';
import { Button } from './ui/button';
import { Input } from './ui/input';

function createGoldPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'ego-ole-map-pin',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:#D4AF37;border:3px solid #0A0A0A;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.45);font-size:15px;">📍</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

interface StallMapPreviewProps {
  areaName?: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
  showExactLocation?: boolean;
  stallId?: string;
  heightClass?: string;
}

export const StallMapPreview: React.FC<StallMapPreviewProps> = ({
  areaName,
  landmark,
  latitude,
  longitude,
  showExactLocation = true,
  stallId,
  heightClass = 'h-[160px] max-h-[160px] sm:h-[176px] sm:max-h-[176px]',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [tileError, setTileError] = useState(false);

  const display = getDisplayCoordinates({
    id: stallId,
    areaName,
    latitude,
    longitude,
    showExactLocation,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !display) return;

    setTileError(false);

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(el, {
      center: [display.lat, display.lng],
      zoom: display.isApproximate ? 14 : 16,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      touchZoom: false,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    });
    tileLayer.on('tileerror', () => {
      setTileError(true);
    });
    tileLayer.addTo(map);

    if (display.isApproximate) {
      L.circle([display.lat, display.lng], {
        radius: 380,
        color: '#D4AF37',
        fillColor: '#D4AF37',
        fillOpacity: 0.22,
        weight: 2,
      }).addTo(map);
    }

    L.marker([display.lat, display.lng], { icon: createGoldPinIcon() }).addTo(map);
    mapRef.current = map;

    window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [display?.lat, display?.lng, display?.isApproximate]);

  if (!display) {
    return null;
  }

  return (
    <div className={`relative w-full max-h-[180px] rounded-xl overflow-hidden border border-[#F5F5F5] dark:border-[#333333] bg-[#0A0A0A] ${heightClass}`}>
      <div ref={containerRef} className="w-full h-full z-0" style={{ height: '100%', width: '100%' }} />
      {tileError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0A0A0A] text-center p-4 space-y-1.5">
          <MapPin className="h-6 w-6 text-[#D4AF37]" />
          <p className="text-sm font-bold text-[#FFFFFF]">
            {areaName || 'Pinned Area'}
          </p>
          {landmark && (
            <p className="text-xs text-[#F5F5F5]">{landmark}</p>
          )}
          <p className="text-[11px] font-mono text-[#D4AF37]">
            {display.lat.toFixed(4)}, {display.lng.toFixed(4)}
            {display.isApproximate ? ' (Approximate junction)' : ''}
          </p>
        </div>
      )}
    </div>
  );
};

interface VendorLocationPickerProps {
  stallId?: string;
  areaName: string;
  landmark: string;
  latitude?: number;
  longitude?: number;
  showExactLocation: boolean;
  isHomeBased: boolean;
  onChange: (next: {
    areaName: string;
    landmark: string;
    latitude?: number;
    longitude?: number;
    showExactLocation: boolean;
    isHomeBased: boolean;
  }) => void;
}

export const VendorLocationPicker: React.FC<VendorLocationPickerProps> = ({
  stallId,
  areaName,
  landmark,
  latitude,
  longitude,
  showExactLocation,
  isHomeBased,
  onChange,
}) => {
  const [mapOpen, setMapOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GeoSearchResult[]>([]);
  const [locating, setLocating] = useState(false);
  const [tileFailed, setTileFailed] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const activeLat = typeof latitude === 'number' ? latitude : DEFAULT_SE_COORDS.lat;
  const activeLng = typeof longitude === 'number' ? longitude : DEFAULT_SE_COORDS.lng;

  const updatePinPosition = async (lat: number, lng: number, explicitArea?: string) => {
    const resolvedArea = explicitArea || (await reverseGeocodeArea(lat, lng));
    onChange({
      areaName: resolvedArea,
      landmark,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      showExactLocation,
      isHomeBased,
    });
    setLocationNotice(
      `Pinned: ${resolvedArea} (${lat.toFixed(4)}, ${lng.toFixed(4)})`
    );
  };

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!mapOpen || !el) return;

    setTileFailed(false);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(el, {
      center: [activeLat, activeLng],
      zoom: 15,
    });

    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    });
    tiles.on('tileerror', () => {
      setTileFailed(true);
    });
    tiles.addTo(map);

    const marker = L.marker([activeLat, activeLng], {
      draggable: true,
      icon: createGoldPinIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      void updatePinPosition(pos.lat, pos.lng);
    });

    map.on('click', (evt: L.LeafletMouseEvent) => {
      marker.setLatLng(evt.latlng);
      void updatePinPosition(evt.latlng.lat, evt.latlng.lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    window.setTimeout(() => map.invalidateSize(), 100);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
    // Initialize when mapOpen toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapOpen]);

  // Keep Leaflet marker synced if coords change via search or GPS
  useEffect(() => {
    if (!mapOpen || !mapInstanceRef.current || !markerRef.current) return;
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      markerRef.current.setLatLng([latitude, longitude]);
      mapInstanceRef.current.setView([latitude, longitude], 15, { animate: true });
    }
  }, [mapOpen, latitude, longitude]);

  const handleUseCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocationNotice('GPS is not supported on this device. Search your area or type it below.');
      return;
    }
    setLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await updatePinPosition(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationNotice('Could not read GPS location. Search your area or tap the map to drop your pin.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSearchArea = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setLocationNotice(null);
    const results = await searchAreaOnMap(searchQuery);
    setSearchResults(results);
    if (results.length > 0) {
      const top = results[0];
      await updatePinPosition(top.lat, top.lng, top.areaName);
    } else {
      setLocationNotice('Area not found on map. You can tap the map or type Area Name & Landmark manually below.');
    }
    setSearching(false);
  };

  return (
    <div className="space-y-4 rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
          Edit Location &amp; Map Pin
        </h3>
        <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
          Pin your stall or nearby junction so buyers can find and get directions to you.
        </p>
      </div>

      {/* 1. Primary Button: [ 📍 Pin My Location on Map ] */}
      <Button
        type="button"
        onClick={() => setMapOpen((prev) => !prev)}
        className="w-full min-h-[48px] font-bold"
      >
        <MapPin className="h-4 w-4 shrink-0" />
        <span>📍 Pin My Location on Map</span>
      </Button>

      {/* Interactive Map Picker Panel */}
      {mapOpen && (
        <div className="space-y-3 rounded-xl border border-[#D4AF37] p-3 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              size="sm"
              disabled={locating}
              onClick={handleUseCurrentLocation}
              className="w-full"
            >
              <Crosshair className="h-4 w-4 shrink-0" />
              <span>{locating ? 'Getting Current Location...' : 'Use My Current Location'}</span>
            </Button>

            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchArea();
                    }
                  }}
                  placeholder="Search area e.g. Ifite Awka"
                  className="pl-9 h-10"
                />
              </div>
              <Button
                type="button"
                size="sm"
                disabled={searching}
                onClick={() => void handleSearchArea()}
                className="shrink-0 h-10"
              >
                {searching ? '...' : 'Find'}
              </Button>
            </div>

            {searchResults.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {searchResults.slice(0, 4).map((r) => (
                  <button
                    key={`${r.lat}_${r.lng}_${r.areaName}`}
                    type="button"
                    onClick={() => void updatePinPosition(r.lat, r.lng, r.areaName)}
                    className="px-2.5 py-1 rounded-md bg-[#F5F5F5] dark:bg-[#333333] text-[11px] font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] cursor-pointer"
                  >
                    {r.areaName}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]">
            Tap anywhere on the map or drag the gold pin to your stall or nearby junction / landmark.
          </p>

          <div className="relative h-60 w-full rounded-lg overflow-hidden border border-[#F5F5F5] dark:border-[#333333] bg-[#0A0A0A]">
            <div ref={mapContainerRef} className="w-full h-full z-0" />
            {tileFailed && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0A0A0A]/95 p-4 text-center space-y-2">
                <Navigation className="h-6 w-6 text-[#D4AF37]" />
                <p className="text-xs font-bold text-[#FFFFFF]">
                  Map tiles could not load right now.
                </p>
                <p className="text-[11px] text-[#F5F5F5]">
                  Type your Area Name and nearby Landmark manually below as fallback.
                </p>
              </div>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => setMapOpen(false)}
            className="w-full"
          >
            Done Pinning Location
          </Button>
        </div>
      )}

      {locationNotice && (
        <p className="text-xs font-semibold text-[#D4AF37]">{locationNotice}</p>
      )}

      {/* Manual Area + Landmark Fallback Inputs (Always editable & auto-filled after pin) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Area Name (Auto-filled or Manual)
          </label>
          <Input
            value={areaName}
            onChange={(e) =>
              onChange({
                areaName: e.target.value,
                landmark,
                latitude,
                longitude,
                showExactLocation,
                isHomeBased,
              })
            }
            placeholder="e.g. Ifite Awka"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Nearby Junction / Landmark
          </label>
          <Input
            value={landmark}
            onChange={(e) =>
              onChange({
                areaName,
                landmark: e.target.value,
                latitude,
                longitude,
                showExactLocation,
                isHomeBased,
              })
            }
            placeholder="e.g. Aroma Junction / Unizik Gate"
          />
        </div>
      </div>

      {/* Privacy & Home-Based Vendor Toggles */}
      <div className="space-y-2.5 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Home-Based Vendor
          </span>
          <input
            type="checkbox"
            checked={isHomeBased}
            onChange={(e) =>
              onChange({
                areaName,
                landmark,
                latitude,
                longitude,
                showExactLocation,
                isHomeBased: e.target.checked,
              })
            }
            className="h-4 w-4 accent-[#D4AF37]"
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
              <span>Show exact location</span>
            </p>
            <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]">
              {showExactLocation
                ? 'ON: Buyers see your pinned spot.'
                : 'OFF: Buyers see only Area + Approximate junction (not exact house).'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showExactLocation}
            onClick={() =>
              onChange({
                areaName,
                landmark,
                latitude,
                longitude,
                showExactLocation: !showExactLocation,
                isHomeBased,
              })
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer ${
              showExactLocation
                ? 'bg-[#D4AF37] text-[#0A0A0A]'
                : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
            }`}
          >
            {showExactLocation ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Small Map Preview on Stall */}
      {typeof latitude === 'number' && typeof longitude === 'number' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#333333] dark:text-[#F5F5F5]">
            <span className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Buyer Map Preview ({showExactLocation ? 'Exact Pin' : 'Approximate Junction'})
            </span>
            <span className="font-mono">
              {latitude.toFixed(4)}, {longitude.toFixed(4)}
            </span>
          </div>
          <StallMapPreview
            stallId={stallId}
            areaName={areaName}
            landmark={landmark}
            latitude={latitude}
            longitude={longitude}
            showExactLocation={showExactLocation}
            heightClass="h-36"
          />
        </div>
      )}
    </div>
  );
};

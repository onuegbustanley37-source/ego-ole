import React, { useEffect, useState } from 'react';
import { getDefaultMarketImage } from '../lib/trendingMedia';
import { Market } from '../types/market';
import { cn } from '../lib/utils';

export interface CoverCropMeta {
  panX: number;
  panY: number;
  zoom: number;
  aspectId?: string;
}

const CROP_HASH_PREFIX = 'ego_crop=';

/**
 * Reads optional stall cover crop metadata embedded in a URL hash fragment
 * (`#ego_crop=panX,panY,zoom[,aspectId]`). Browsers strip fragments before HTTP
 * requests, so existing Supabase URLs and caching remain completely unchanged.
 */
export function parseCoverCropFromUrl(url: string | undefined | null): CoverCropMeta | null {
  const clean = (url || '').trim();
  if (!clean) return null;
  const hashIdx = clean.indexOf('#');
  if (hashIdx === -1) return null;
  const fragment = clean.slice(hashIdx + 1);
  const start = fragment.indexOf(CROP_HASH_PREFIX);
  if (start === -1) return null;
  const rawValue = fragment.slice(start + CROP_HASH_PREFIX.length).split('&')[0];
  if (!rawValue) return null;
  const parts = rawValue.split(',');
  if (parts.length < 3) return null;
  const panX = Number(parts[0]);
  const panY = Number(parts[1]);
  const zoom = Number(parts[2]);
  if (!Number.isFinite(panX) || !Number.isFinite(panY) || !Number.isFinite(zoom)) {
    return null;
  }
  const aspectId = parts[3] ? decodeURIComponent(parts[3]).trim() : undefined;
  return {
    panX: Math.max(-2, Math.min(2, panX)),
    panY: Math.max(-2, Math.min(2, panY)),
    zoom: Math.max(1, Math.min(3, zoom)),
    ...(aspectId ? { aspectId } : {}),
  };
}

/**
 * Appends safe crop metadata to an image URL fragment without changing the
 * underlying HTTP path or Supabase Storage schema.
 */
export function attachCoverCropToUrl(url: string, crop: CoverCropMeta): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  const hashIdx = clean.indexOf('#');
  const base = hashIdx === -1 ? clean : clean.slice(0, hashIdx);
  const px = Number.isFinite(crop.panX) ? Math.max(-2, Math.min(2, crop.panX)).toFixed(3) : '0.000';
  const py = Number.isFinite(crop.panY) ? Math.max(-2, Math.min(2, crop.panY)).toFixed(3) : '0.000';
  const z = Number.isFinite(crop.zoom) ? Math.max(1, Math.min(3, crop.zoom)).toFixed(2) : '1.00';
  const aspectSuffix = crop.aspectId ? `,${encodeURIComponent(crop.aspectId.trim())}` : '';
  return `${base}#${CROP_HASH_PREFIX}${px},${py},${z}${aspectSuffix}`;
}

/**
 * Returns true when a stall cover was intentionally framed via the interactive
 * cover crop modal (either tagged with `#ego_crop=` or saved with `_cropped.`).
 * Existing covers without crop data return false and display uncropped with a
 * blurred background fill so business names and flyers are never cut off.
 */
export function isCroppedStallCoverUrl(url: string | undefined | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (parseCoverCropFromUrl(clean) !== null) return true;
  return /_cropped\.[a-z0-9]+([?#]|$)/i.test(clean);
}

interface MarketImageProps {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
  fallbackLabel?: string;
  fallbackSrc?: string;
  fitMode?: 'cover' | 'contain-blur';
  objectPosition?: string;
}

export const MarketImage: React.FC<MarketImageProps> = ({
  src,
  alt,
  className,
  imageClassName,
  fallbackLabel = 'No Picture Yet',
  fallbackSrc,
  fitMode = 'cover',
  objectPosition,
}) => {
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  useEffect(() => {
    setFailedPrimary(false);
    setFailedFallback(false);
  }, [src, fallbackSrc]);

  const cleanPrimary = (src || '').trim();
  const cleanFallback = (fallbackSrc || '').trim();
  const useFallbackSrc =
    Boolean(cleanFallback) &&
    cleanFallback !== cleanPrimary &&
    (!cleanPrimary || failedPrimary) &&
    !failedFallback;

  const activeSrc = !cleanPrimary || failedPrimary ? (useFallbackSrc ? cleanFallback : '') : cleanPrimary;

  const handleImageError = () => {
    if (!failedPrimary && cleanPrimary && activeSrc === cleanPrimary) {
      setFailedPrimary(true);
    } else {
      setFailedFallback(true);
    }
  };

  if (!activeSrc) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel}
        className={cn(
          'flex flex-col items-center justify-center bg-[#0A0A0A] text-[#D4AF37] p-4 text-center border border-[#D4AF37]/30',
          className
        )}
      >
        <div className="h-14 w-14 rounded-full border-2 border-[#D4AF37] bg-[#0A0A0A] p-1 flex items-center justify-center mb-2">
          <img
            src="/logo.png"
            alt="EGO OLE?"
            className="h-full w-full object-contain"
          />
        </div>
        <span className="text-xs font-bold tracking-wide text-[#D4AF37]">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  if (fitMode === 'contain-blur') {
    return (
      <div className={cn('relative h-full w-full overflow-hidden bg-[#140E08]', className)}>
        <img
          src={activeSrc}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover object-center blur-2xl brightness-[0.72] saturate-125"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A0A0A]/55 via-[#2C1B0E]/42 to-[#0A0A0A]/62"
        />
        <img
          src={activeSrc}
          alt={alt}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          style={objectPosition ? { objectPosition } : undefined}
          className={cn(
            'relative z-10 h-full w-full object-contain object-center drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]',
            imageClassName
          )}
        />
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleImageError}
      style={objectPosition ? { objectPosition } : undefined}
      className={cn('object-cover object-top', className, imageClassName)}
    />
  );
};

interface MarketCoverVisualProps {
  market: Pick<
    Market,
    'id' | 'name' | 'image' | 'imageUrl' | 'coverImage' | 'city' | 'state' | 'lga' | 'location' | 'marketDay'
  >;
  className?: string;
  compact?: boolean;
}

/**
 * Displays the Admin-uploaded real market picture when present;
 * otherwise renders a realistic market-specific default AI picture
 * (never an empty black box or blank icon).
 */
export const MarketCoverVisual: React.FC<MarketCoverVisualProps> = ({
  market,
  className,
}) => {
  const [customFailed, setCustomFailed] = useState(false);
  const rawCustom = (market.image || market.imageUrl || market.coverImage || '').trim();

  useEffect(() => {
    setCustomFailed(false);
  }, [rawCustom, market.id]);

  const hasCustom = Boolean(rawCustom) && !customFailed;
  const fallbackSrc = getDefaultMarketImage(market);
  const activeSrc = hasCustom ? rawCustom : fallbackSrc;

  return (
    <img
      key={activeSrc}
      src={activeSrc}
      alt={market.name}
      referrerPolicy="no-referrer"
      onError={() => {
        if (hasCustom) {
          setCustomFailed(true);
        }
      }}
      className={cn('h-full w-full object-cover', className)}
    />
  );
};

interface StallProfileAvatarProps {
  src?: string;
  alt: string;
  sizeClass?: string;
  className?: string;
}

export const StallProfileAvatar: React.FC<StallProfileAvatarProps> = ({
  src,
  alt,
  sizeClass = 'h-12 w-12',
  className,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div
      className={cn(
        'rounded-full overflow-hidden border-2 border-[#D4AF37] bg-[#0A0A0A] shrink-0 flex items-center justify-center',
        sizeClass,
        className
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <img
          src="/logo.png"
          alt="EGO OLE?"
          className="h-full w-full object-contain p-0.5"
        />
      )}
    </div>
  );
};

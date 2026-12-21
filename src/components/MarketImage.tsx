import React, { useEffect, useState } from 'react';
import { getDefaultMarketImage } from '../lib/trendingMedia';
import { Market } from '../types/market';
import { cn } from '../lib/utils';

interface MarketImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackSrc?: string;
}

export const MarketImage: React.FC<MarketImageProps> = ({
  src,
  alt,
  className,
  fallbackLabel = 'No Picture Yet',
  fallbackSrc,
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

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!failedPrimary && cleanPrimary && activeSrc === cleanPrimary) {
          setFailedPrimary(true);
        } else {
          setFailedFallback(true);
        }
      }}
      className={cn('object-contain object-center', className)}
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

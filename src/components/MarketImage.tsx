import React, { useEffect, useState } from 'react';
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
          'flex flex-col items-center justify-center bg-[#0A0A0A] text-[#D9A441] p-4 text-center border border-[#D9A441]/30',
          className
        )}
      >
        <div className="h-14 w-14 rounded-full border-2 border-[#D9A441] bg-[#0A0A0A] p-1 flex items-center justify-center mb-2">
          <img
            src="/logo.png"
            alt="EGO OLE?"
            className="h-full w-full object-contain"
          />
        </div>
        <span className="text-xs font-bold tracking-wide text-[#D9A441]">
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
      className={cn('object-cover', className)}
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
        'rounded-full overflow-hidden border-2 border-[#D9A441] bg-[#0A0A0A] shrink-0 flex items-center justify-center',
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

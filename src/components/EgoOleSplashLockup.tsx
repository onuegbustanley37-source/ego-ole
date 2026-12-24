import React, { useState } from 'react';
import { cn } from '../lib/utils';

const LOGO_FALLBACK_CHAIN = [
  '/logo-1024.png',
  '/logo-512.png',
  '/logo.png',
  '/pwa-512x512.png',
  '/my-uploaded-logo.png',
];

interface EgoOleSplashLockupProps {
  variant?: 'splash' | 'hero';
  className?: string;
}

export const EgoOleSplashLockup: React.FC<EgoOleSplashLockupProps> = ({
  variant = 'splash',
  className,
}) => {
  const isHero = variant === 'hero';
  const [srcIdx, setSrcIdx] = useState(0);
  const allFailed = srcIdx >= LOGO_FALLBACK_CHAIN.length;

  return (
    <div className={cn('flex flex-col items-center text-center select-none', className)}>
      {allFailed ? (
        <div
          aria-label="EGO OLE - Know Before You Buy"
          className={cn(
            'flex items-center justify-center rounded-2xl bg-[#D4AF37] text-[#0A0A0A] font-display font-extrabold tracking-tight px-5 py-4',
            isHero ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
          )}
        >
          EGO OLE
        </div>
      ) : (
        <img
          src={LOGO_FALLBACK_CHAIN[srcIdx]}
          alt="EGO OLE - Know Before You Buy"
          width={220}
          height={220}
          decoding="sync"
          loading="eager"
          onError={() => setSrcIdx((prev) => prev + 1)}
          style={{ imageRendering: 'crisp-edges' }}
          className={cn(
            'h-auto w-full object-contain mx-auto',
            isHero
              ? 'max-w-[140px] sm:max-w-[160px] animate-ego-logo'
              : 'max-w-[220px] sm:max-w-[220px]'
          )}
        />
      )}

      <p
        className={cn(
          'font-sans font-bold uppercase text-[#F5D77A]',
          isHero
            ? 'mt-2.5 text-xs sm:text-sm tracking-[0.22em]'
            : 'mt-4 text-sm sm:text-base tracking-[0.22em]'
        )}
      >
        KNOW BEFORE YOU BUY!
      </p>
    </div>
  );
};

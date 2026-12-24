import React from 'react';
import { cn } from '../lib/utils';

interface EgoOleSplashLockupProps {
  variant?: 'splash' | 'hero';
  className?: string;
}

export const EgoOleSplashLockup: React.FC<EgoOleSplashLockupProps> = ({
  variant = 'splash',
  className,
}) => {
  const isHero = variant === 'hero';

  return (
    <div className={cn('flex flex-col items-center text-center select-none', className)}>
      <img
        src="/logo-1024.png"
        srcSet="/logo-512.png 1x, /logo-1024.png 2x"
        alt="EGO OLE - Know Before You Buy"
        width={220}
        height={220}
        decoding="sync"
        loading="eager"
        style={{ imageRendering: 'crisp-edges' }}
        className={cn(
          'h-auto w-full object-contain mx-auto',
          isHero
            ? 'max-w-[140px] sm:max-w-[160px] animate-ego-logo'
            : 'max-w-[220px] sm:max-w-[220px]'
        )}
      />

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

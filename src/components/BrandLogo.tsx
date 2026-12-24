import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';

interface BrandLogoProps {
  className?: string;
  sizeClass?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className,
  sizeClass = 'h-16 w-auto',
}) => {
  const [missing, setMissing] = useState(false);
  const navigate = useNavigate();
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const handleLogoClick = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      navigate('/stanon-owner-0911');
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1500);
  };

  if (missing) {
    return (
      <div
        onClick={handleLogoClick}
        aria-label="EGO OLE"
        className={cn(
          'flex items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0A] font-display font-extrabold text-xs leading-tight text-center px-2 aspect-square select-none shrink-0 cursor-pointer',
          sizeClass,
          className
        )}
      >
        EGO OLE
      </div>
    );
  }

  return (
    <img
      src="/logo.png"
      srcSet="/pwa-192x192.png 1x, /logo.png 2x"
      alt="EGO OLE"
      style={{ imageRendering: 'crisp-edges' }}
      onClick={handleLogoClick}
      onError={() => setMissing(true)}
      className={cn('object-contain shrink-0 block cursor-pointer', sizeClass, className)}
    />
  );
};


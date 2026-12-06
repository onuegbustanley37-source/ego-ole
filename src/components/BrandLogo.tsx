import React, { useState } from 'react';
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

  if (missing) {
    return (
      <div
        aria-label="EGO OLE"
        className={cn(
          'flex items-center justify-center rounded-full bg-[#D9A441] text-[#0A0A0A] font-display font-extrabold text-xs leading-tight text-center px-2 aspect-square select-none shrink-0',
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
      alt="EGO OLE?"
      onError={() => setMissing(true)}
      className={cn('object-contain shrink-0 block', sizeClass, className)}
    />
  );
};

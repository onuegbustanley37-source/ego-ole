import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-11 w-full rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3.5 py-2 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] placeholder:text-[#333333]/60 dark:placeholder:text-[#F5F5F5]/60 focus:border-[#D9A441] focus-visible:outline-none focus-visible:border-[#D9A441] disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

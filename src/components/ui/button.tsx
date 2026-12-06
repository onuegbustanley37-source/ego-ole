import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A441] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.98] shadow-sm',
  {
    variants: {
      variant: {
        default: 'bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90',
        outline: 'bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90',
        secondary: 'bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90',
        ghost: 'bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90',
        destructive: 'bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3 text-xs',
        lg: 'h-11 px-6 text-sm',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

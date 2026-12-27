import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-4 transition-colors',
  {
    variants: {
      variant: {
        default:
          'border border-[rgba(255,255,255,0.09)] bg-[rgba(17,21,36,0.78)] text-[#94A3B8]',
        greenhouse: 'ats-badge-greenhouse',
        cyan: 'ats-badge-cyan',
        verified: 'pill-verified',
        trap: 'pill-trap',
        mono:
          'font-mono border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] text-[#CBD5E1]',
        beta:
          'border border-[#A78BFA]/40 bg-[#7C3AED]/20 text-[#A78BFA] font-mono tracking-wider',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

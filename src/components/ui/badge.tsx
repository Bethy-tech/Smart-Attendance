import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium tracking-wide transition-colors select-none",
  {
    variants: {
      variant: {
        default: "border-primary-soft-border bg-primary-soft text-primary",
        neutral: "border-border bg-muted text-secondary-foreground",
        present: "border-present-border bg-present-soft text-present",
        warning: "border-warning-border bg-warning-soft text-warning",
        absent: "border-absent-border bg-absent-soft text-absent",
        excused: "border-excused-border bg-excused-soft text-excused",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };

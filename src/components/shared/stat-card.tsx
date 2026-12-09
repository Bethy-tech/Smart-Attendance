import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "present" | "warning" | "absent";
  className?: string;
}

const TONE_ICON_STYLES: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "bg-muted text-primary border-border",
  present: "bg-present-soft text-present border-present-border",
  warning: "bg-warning-soft text-warning border-warning-border",
  absent: "bg-absent-soft text-absent border-absent-border",
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  className,
}: StatCardProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-secondary-foreground">{label}</p>
          <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {value}
          </p>
          {hint ? <p className="truncate text-[11px] text-muted-foreground">{hint}</p> : null}
        </div>
        {Icon ? (
          <div
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-md border",
              TONE_ICON_STYLES[tone],
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

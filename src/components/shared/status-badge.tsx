import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

export type AttendanceStatusValue =
  | "present"
  | "absent"
  | "excused"
  | "pending_correction";

const STATUS_META: Record<
  AttendanceStatusValue,
  { label: string; variant: "present" | "absent" | "excused" | "warning"; dotClass: string }
> = {
  present: {
    label: "Present",
    variant: "present",
    dotClass: "bg-present",
  },
  absent: {
    label: "Absent",
    variant: "absent",
    dotClass: "bg-absent",
  },
  excused: {
    label: "Excused",
    variant: "excused",
    dotClass: "bg-excused",
  },
  pending_correction: {
    label: "Pending correction",
    variant: "warning",
    dotClass: "bg-warning",
  },
};

interface AttendanceStatusBadgeProps {
  status: AttendanceStatusValue;
  className?: string;
}

export function AttendanceStatusBadge({
  status,
  className,
}: AttendanceStatusBadgeProps) {
  const meta = STATUS_META[status];

  return (
    <Badge variant={meta.variant} className={cn("font-medium", className)}>
      <span className={cn("size-1.5 rounded-full", meta.dotClass)} aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

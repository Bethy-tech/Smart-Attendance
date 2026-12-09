import type * as React from "react";

import { cn } from "@/lib/utils/cn";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "animate-pulse motion-reduce:animate-none rounded-md bg-muted/90",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };

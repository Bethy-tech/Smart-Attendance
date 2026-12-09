import type { SVGProps } from "react";

import { cn } from "@/lib/utils/cn";

interface BrandMarkProps extends SVGProps<SVGSVGElement> {
  className?: string;
}

/**
 * Custom geometric reticle mark symbolizing verified attendance presence.
 */
export function BrandMark({ className, ...props }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0", className)}
      {...props}
    >
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="7"
        className="fill-primary-soft stroke-primary-soft-border"
        strokeWidth="1.5"
      />
      <path
        d="M10 9.5H8.5C7.94772 9.5 7.5 9.94772 7.5 10.5V12M22 9.5H23.5C24.0523 9.5 24.5 9.94772 24.5 10.5V12M10 22.5H8.5C7.94772 22.5 7.5 22.0523 7.5 21.5V20M22 22.5H23.5C24.0523 22.5 24.5 22.0523 24.5 21.5V20"
        className="stroke-primary"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12.25 16.25L14.75 18.75L20 13.5"
        className="stroke-primary"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

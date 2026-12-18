import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/layout/brand-mark";
import { PageTransition } from "@/components/motion/primitives";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AuthCardShellProps {
  title: string;
  description: string;
  databaseConfigured: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardShell({
  title,
  description,
  databaseConfigured,
  children,
  footer,
}: AuthCardShellProps) {
  return (
    <PageTransition className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-md flex-col justify-center py-6">
      <div className="mb-6 flex items-center gap-2.5">
        <BrandMark className="h-8 w-8" />
        <div>
          <p className="text-sm font-semibold tracking-tight text-foreground">Smart Attendance</p>
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Institutional Verification Gateway
          </p>
        </div>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!databaseConfigured ? (
            <div className="flex items-start gap-2.5 rounded-md border border-warning-border bg-warning-soft p-3 text-xs text-warning">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">Neon settings required</p>
                <p className="text-secondary-foreground">
                  Add <code className="font-mono text-foreground">NEON_AUTH_BASE_URL</code>,{" "}
                  <code className="font-mono text-foreground">NEON_DATA_API_URL</code> and{" "}
                  <code className="font-mono text-foreground">NEON_AUTH_COOKIE_SECRET</code> to{" "}
                  <code className="font-mono text-foreground">.env.local</code> and apply migrations{" "}
                  <code className="font-mono text-foreground">0001–0006</code> to activate live login.
                </p>
              </div>
            </div>
          ) : null}

          {children}
        </CardContent>
      </Card>

      {footer ? (
        <div className="mt-4 text-center text-xs text-secondary-foreground">{footer}</div>
      ) : (
        <div className="mt-4 text-center text-xs text-secondary-foreground">
          <Link href="/" className="hover:text-foreground hover:underline">
            Return to platform overview
          </Link>
        </div>
      )}
    </PageTransition>
  );
}

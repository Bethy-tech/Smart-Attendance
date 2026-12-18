"use client";

import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";

import { AuthCardShell } from "@/features/auth/components/auth-card-shell";
import { resetPasswordAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, formAction, isPending] = useActionState(resetPasswordAction, null);

  return (
    <AuthCardShell
      title="Set a new password"
      description="Choose a strong password for your institutional account."
      databaseConfigured={true}
      footer={
        <Link href="/login" className="font-medium text-primary hover:underline">
          Continue to sign in
        </Link>
      }
    >
      {state?.ok ? (
        <div className="space-y-2 rounded-md border border-present-border bg-present-soft p-3 text-xs">
          <div className="flex items-center gap-2 font-medium text-present">
            <CheckCircle2 className="size-4" />
            <span>Password updated</span>
          </div>
          <p className="text-secondary-foreground">
            Your password has been securely updated. You may now sign in.
          </p>
        </div>
      ) : (
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          {state && !state.ok ? (
            <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{state.message}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="new-password">New Password</Label>
            <Input
              id="new-password"
              name="password"
              type="password"
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-new-password">Confirm New Password</Label>
            <Input
              id="confirm-new-password"
              name="confirmPassword"
              type="password"
              required
              disabled={isPending}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Updating password...
              </>
            ) : (
              <>
                <KeyRound className="size-4" />
                Update password
              </>
            )}
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}

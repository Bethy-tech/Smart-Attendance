"use client";

import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { AuthCardShell } from "@/features/auth/components/auth-card-shell";
import { forgotPasswordAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, null);

  return (
    <AuthCardShell
      title="Reset your password"
      description="We will send a secure password recovery link to your institutional email."
      databaseConfigured={true}
      footer={
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {state?.ok ? (
        <div className="space-y-2 rounded-md border border-present-border bg-present-soft p-3 text-xs">
          <div className="flex items-center gap-2 font-medium text-present">
            <CheckCircle2 className="size-4" />
            <span>Recovery link dispatched</span>
          </div>
          <p className="text-secondary-foreground">
            Check <span className="font-mono text-foreground">{state.data.sentTo}</span> for
            instructions to set a new password.
          </p>
        </div>
      ) : (
        <form action={formAction} className="space-y-4">
          {state && !state.ok ? (
            <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{state.message}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">Email Address</Label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              required
              placeholder="name@aastu.edu.et"
              disabled={isPending}
            />
          </div>

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Sending link...
              </>
            ) : (
              <>
                <Mail className="size-4" />
                Send recovery link
              </>
            )}
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}

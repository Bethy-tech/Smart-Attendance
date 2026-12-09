"use client";

import { AlertCircle, CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUpAction } from "@/features/auth/actions";

interface RegisterFormProps {
  supabaseConfigured: boolean;
}

export function RegisterForm({ supabaseConfigured }: RegisterFormProps) {
  const [state, formAction, isPending] = useActionState(signUpAction, null);

  if (state?.ok && state.data.requiresEmailVerification) {
    return (
      <div className="space-y-3 rounded-md border border-present-border bg-present-soft p-4 text-xs">
        <div className="flex items-center gap-2 font-medium text-present">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>Verify your email address</span>
        </div>
        <p className="leading-relaxed text-secondary-foreground">
          A verification link has been sent to{" "}
          <span className="font-mono text-foreground">{state.data.email}</span>. Confirm your
          email, then complete institutional ID verification on the onboarding step.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3.5">
      {state && !state.ok ? (
        <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{state.message}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="register-name">Full Name</Label>
        <Input
          id="register-name"
          name="fullName"
          required
          placeholder="Abebe Kebede"
          disabled={!supabaseConfigured || isPending}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-email">Institutional Email</Label>
        <Input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="abebe.kebede@aastustudent.edu.et"
          disabled={!supabaseConfigured || isPending}
        />
        <p className="text-[11px] text-muted-foreground">
          Email verification proves ownership only; institutional access is verified on the next step.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-password">Password</Label>
        <Input
          id="register-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          placeholder="At least 8 characters (upper, lower, number)"
          disabled={!supabaseConfigured || isPending}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-confirm">Confirm Password</Label>
        <Input
          id="register-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          placeholder="Repeat password"
          disabled={!supabaseConfigured || isPending}
        />
      </div>

      <Button type="submit" className="w-full" disabled={!supabaseConfigured || isPending}>
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Creating account...
          </>
        ) : (
          <>
            <UserPlus className="size-4" />
            Create account
          </>
        )}
      </Button>
    </form>
  );
}

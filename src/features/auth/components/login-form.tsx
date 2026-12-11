"use client";

import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInAction } from "@/features/auth/actions";

interface LoginFormProps {
  databaseConfigured: boolean;
  callbackError?: string | null;
}

export function LoginForm({ databaseConfigured, callbackError }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(signInAction, null);

  return (
    <form action={formAction} className="space-y-4">
      {callbackError ? (
        <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>Authentication link expired or invalid. Please sign in again.</span>
        </div>
      ) : null}

      {state && !state.ok ? (
        <div className="flex items-start gap-2 rounded-md border border-absent-border bg-absent-soft p-3 text-xs text-absent">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{state.message}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="login-email">Institutional Email</Label>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="student@aastustudent.edu.et"
          disabled={!databaseConfigured || isPending}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="login-password">Password</Label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <Input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          disabled={!databaseConfigured || isPending}
        />
      </div>

      <Button type="submit" className="w-full" disabled={!databaseConfigured || isPending}>
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Signing in...
          </>
        ) : (
          <>
            Sign in
            <ArrowRight className="size-4" />
          </>
        )}
      </Button>
    </form>
  );
}

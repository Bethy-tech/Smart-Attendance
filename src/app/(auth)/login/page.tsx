import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCardShell } from "@/features/auth/components/auth-card-shell";
import { LoginForm } from "@/features/auth/components/login-form";
import { resolveDefaultHomePath } from "@/lib/auth/guards";
import { getAuthSessionContext } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sign In",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await getAuthSessionContext();
  if (ctx.user) {
    redirect(resolveDefaultHomePath(ctx));
  }

  const params = await searchParams;

  return (
    <AuthCardShell
      title="Sign in to Smart Attendance"
      description="Access your institutional courses, live QR attendance sessions, or club events."
      databaseConfigured={ctx.databaseConfigured}
      footer={
        <span>
          New to your institution?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Create an institutional account
          </Link>
        </span>
      }
    >
      <LoginForm
        databaseConfigured={ctx.databaseConfigured}
        callbackError={params.error ?? null}
      />
    </AuthCardShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCardShell } from "@/features/auth/components/auth-card-shell";
import { RegisterForm } from "@/features/auth/components/register-form";
import { resolveDefaultHomePath } from "@/lib/auth/guards";
import { getAuthSessionContext } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Create Account",
};

export default async function RegisterPage() {
  const ctx = await getAuthSessionContext();
  if (ctx.user) {
    redirect(resolveDefaultHomePath(ctx));
  }

  return (
    <AuthCardShell
      title="Create your Smart Attendance account"
      description="Register with your institutional or university email, then verify your institutional ID."
      databaseConfigured={ctx.databaseConfigured}
      footer={
        <span>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <RegisterForm databaseConfigured={ctx.databaseConfigured} />
    </AuthCardShell>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAuthSessionContext } from "@/lib/auth/session";
import { resolveDefaultHomePath } from "@/lib/auth/guards";
import { getPublicEnvStatus } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  onboardingClaimSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import { formatZodError, type ActionResult } from "@/lib/validation/common";

export async function signInAction(
  _prevState: ActionResult<{ redirectTo: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ redirectTo: string }>> {
  const env = getPublicEnvStatus();
  if (!env.isSupabaseConfigured) {
    return {
      ok: false,
      code: "SUPABASE_NOT_CONFIGURED",
      message: "Hosted Supabase keys are not configured in .env.local yet.",
    };
  }

  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      code: "AUTH_ERROR",
      message: error.message,
    };
  }

  const ctx = await getAuthSessionContext();
  const redirectTo = resolveDefaultHomePath(ctx);
  revalidatePath("/", "layout");
  redirect(redirectTo);
}

export async function signUpAction(
  _prevState: ActionResult<{ requiresEmailVerification: boolean; email: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ requiresEmailVerification: boolean; email: string }>> {
  const env = getPublicEnvStatus();
  if (!env.isSupabaseConfigured) {
    return {
      ok: false,
      code: "SUPABASE_NOT_CONFIGURED",
      message: "Hosted Supabase keys are not configured in .env.local yet.",
    };
  }

  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const supabase = await createSupabaseServerClient();
  const normalizedEmail = parsed.data.email.toLowerCase();

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${env.appUrl}/auth/callback?next=/onboarding`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return {
      ok: false,
      code: "SIGNUP_ERROR",
      message: error.message,
    };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/onboarding");
  }

  return {
    ok: true,
    data: {
      requiresEmailVerification: true,
      email: normalizedEmail,
    },
  };
}

export async function forgotPasswordAction(
  _prevState: ActionResult<{ sentTo: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ sentTo: string }>> {
  const env = getPublicEnvStatus();
  if (!env.isSupabaseConfigured) {
    return {
      ok: false,
      code: "SUPABASE_NOT_CONFIGURED",
      message: "Hosted Supabase keys are not configured in .env.local yet.",
    };
  }

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const supabase = await createSupabaseServerClient();
  const email = parsed.data.email.toLowerCase();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${env.appUrl}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return {
      ok: false,
      code: "RESET_ERROR",
      message: error.message,
    };
  }

  return {
    ok: true,
    data: { sentTo: email },
  };
}

export async function resetPasswordAction(
  _prevState: ActionResult<{ updated: boolean }> | null,
  formData: FormData,
): Promise<ActionResult<{ updated: boolean }>> {
  const env = getPublicEnvStatus();
  if (!env.isSupabaseConfigured) {
    return {
      ok: false,
      code: "SUPABASE_NOT_CONFIGURED",
      message: "Hosted Supabase keys are not configured in .env.local yet.",
    };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      code: "UPDATE_PASSWORD_ERROR",
      message: error.message,
    };
  }

  revalidatePath("/", "layout");
  return {
    ok: true,
    data: { updated: true },
  };
}

export async function submitOnboardingAction(
  _prevState: ActionResult<{ status: string; verificationMethod: string | null }> | null,
  formData: FormData,
): Promise<ActionResult<{ status: string; verificationMethod: string | null }>> {
  const env = getPublicEnvStatus();
  if (!env.isSupabaseConfigured) {
    return {
      ok: false,
      code: "SUPABASE_NOT_CONFIGURED",
      message: "Hosted Supabase keys are not configured in .env.local yet.",
    };
  }

  const parsed = onboardingClaimSchema.safeParse({
    institutionId: formData.get("institutionId"),
    departmentId: formData.get("departmentId") || undefined,
    institutionalIdNumber: formData.get("institutionalIdNumber"),
    intendedRole: formData.get("intendedRole"),
    note: formData.get("note") || undefined,
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Please sign in first.",
    };
  }

  const { data, error } = await supabase.rpc("claim_institutional_onboarding", {
    p_institution_id: parsed.data.institutionId,
    p_institutional_id_number: parsed.data.institutionalIdNumber,
    p_intended_role: parsed.data.intendedRole,
    p_department_id: parsed.data.departmentId || null,
    p_note: parsed.data.note || null,
  });

  if (error) {
    return {
      ok: false,
      code: "ONBOARDING_ERROR",
      message: error.message,
    };
  }

  const result = (data ?? {}) as {
    status?: string;
    verification_method?: string | null;
  };

  revalidatePath("/", "layout");
  revalidatePath("/onboarding");

  if (result.status === "active") {
    const ctx = await getAuthSessionContext();
    redirect(resolveDefaultHomePath(ctx));
  }

  return {
    ok: true,
    data: {
      status: result.status ?? "pending_verification",
      verificationMethod: result.verification_method ?? null,
    },
  };
}

export async function signOutAction(): Promise<void> {
  const env = getPublicEnvStatus();
  if (env.isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}

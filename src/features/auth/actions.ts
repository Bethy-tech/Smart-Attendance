"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAuthSessionContext } from "@/lib/auth/session";
import { resolveDefaultHomePath } from "@/lib/auth/guards";
import { getEnvStatus } from "@/lib/env";
import { getNeonAuth } from "@/lib/neon/auth";
import { createServerClient, getCurrentUser } from "@/lib/neon/server";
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
  const env = getEnvStatus();
  if (!env.isDatabaseConfigured) {
    return {
      ok: false,
      code: "DATABASE_NOT_CONFIGURED",
      message: "Neon Auth and Data API settings are not configured in .env.local yet.",
    };
  }

  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const { error } = await getNeonAuth().signIn.email({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      code: "AUTH_ERROR",
      message: error.message ?? "Something went wrong. Please try again.",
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
  const env = getEnvStatus();
  if (!env.isDatabaseConfigured) {
    return {
      ok: false,
      code: "DATABASE_NOT_CONFIGURED",
      message: "Neon Auth and Data API settings are not configured in .env.local yet.",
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

  const normalizedEmail = parsed.data.email.toLowerCase();

  const { error } = await getNeonAuth().signUp.email({
    email: normalizedEmail,
    password: parsed.data.password,
    name: parsed.data.fullName,
  });

  if (error) {
    return {
      ok: false,
      code: "SIGNUP_ERROR",
      message: error.message ?? "Something went wrong. Please try again.",
    };
  }

  // If email verification is off, Neon Auth signs the user in immediately.
  const signedInUser = await getCurrentUser();
  if (signedInUser) {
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
  const env = getEnvStatus();
  if (!env.isDatabaseConfigured) {
    return {
      ok: false,
      code: "DATABASE_NOT_CONFIGURED",
      message: "Neon Auth and Data API settings are not configured in .env.local yet.",
    };
  }

  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  const email = parsed.data.email.toLowerCase();
  const { error } = await getNeonAuth().requestPasswordReset({
    email,
    redirectTo: `${env.appUrl}/reset-password`,
  });

  if (error) {
    return {
      ok: false,
      code: "RESET_ERROR",
      message: error.message ?? "Something went wrong. Please try again.",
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
  const env = getEnvStatus();
  if (!env.isDatabaseConfigured) {
    return {
      ok: false,
      code: "DATABASE_NOT_CONFIGURED",
      message: "Neon Auth and Data API settings are not configured in .env.local yet.",
    };
  }

  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return formatZodError(parsed.error);
  }

  // The reset link in the email carries a one-time token; the page passes it along.
  const token = formData.get("token");
  if (typeof token !== "string" || token.length === 0) {
    return {
      ok: false,
      code: "UPDATE_PASSWORD_ERROR",
      message: "This reset link is missing or has expired. Please request a new one.",
    };
  }

  const { error } = await getNeonAuth().resetPassword({
    newPassword: parsed.data.password,
    token,
  });

  if (error) {
    return {
      ok: false,
      code: "UPDATE_PASSWORD_ERROR",
      message: error.message ?? "Something went wrong. Please try again.",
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
  const env = getEnvStatus();
  if (!env.isDatabaseConfigured) {
    return {
      ok: false,
      code: "DATABASE_NOT_CONFIGURED",
      message: "Neon Auth and Data API settings are not configured in .env.local yet.",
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

  const db = await createServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Please sign in first.",
    };
  }

  const { data, error } = await db.rpc("claim_institutional_onboarding", {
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
      message: error.message ?? "Something went wrong. Please try again.",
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
  const env = getEnvStatus();
  if (env.isDatabaseConfigured) {
    await getNeonAuth().signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login");
}

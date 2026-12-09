"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { reviewCorrectionSchema, submitCorrectionSchema } from "@/lib/validation/attendance";
import { formatZodError, type ActionResult } from "@/lib/validation/common";

export async function submitCorrectionRequestAction(
  _prevState: ActionResult<{ requestId: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ requestId: string }>> {
  const parsed = submitCorrectionSchema.safeParse({
    attendanceRecordId: formData.get("attendanceRecordId"),
    requestedStatus: formData.get("requestedStatus"),
    reason: formData.get("reason"),
    evidenceNote: formData.get("evidenceNote") || null,
  });

  if (!parsed.success) return formatZodError(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: requestId, error } = await supabase.rpc("submit_correction_request", {
    p_attendance_record_id: parsed.data.attendanceRecordId,
    p_requested_status: parsed.data.requestedStatus,
    p_reason: parsed.data.reason,
    p_evidence_note: parsed.data.evidenceNote ?? null,
  });

  if (error || !requestId) {
    return {
      ok: false,
      code: "CORRECTION_SUBMIT_ERROR",
      message: error?.message ?? "Failed to submit correction request.",
    };
  }

  revalidatePath("/student");
  revalidatePath("/lecturer");
  return { ok: true, data: { requestId } };
}

export async function reviewCorrectionRequestAction(
  _prevState: ActionResult<{ status: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ status: string }>> {
  const parsed = reviewCorrectionSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
    reviewNote: formData.get("reviewNote") || null,
  });

  if (!parsed.success) return formatZodError(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("review_correction_request", {
    p_request_id: parsed.data.requestId,
    p_decision: parsed.data.decision,
    p_review_note: parsed.data.reviewNote ?? null,
  });

  if (error) {
    return {
      ok: false,
      code: "CORRECTION_REVIEW_ERROR",
      message: error.message,
    };
  }

  const res = (data ?? {}) as { status?: string };
  revalidatePath("/lecturer");
  revalidatePath("/student");
  revalidatePath("/notifications");
  return { ok: true, data: { status: res.status ?? parsed.data.decision } };
}

export async function markNotificationReadAction(notificationId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("user_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId);

  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("user_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);

  revalidatePath("/notifications");
}

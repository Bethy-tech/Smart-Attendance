"use server";

import { revalidatePath } from "next/cache";

import { assertApiRole, AuthorizationError } from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function resolveAnomalyAction(
  recordId: string,
  resolution: "cleared" | "confirmed_issue",
): Promise<void> {
  try {
    const { ctx } = await assertApiRole([
      "institution_admin",
      "department_admin",
      "lecturer",
    ]);
    const supabase = await createSupabaseServerClient();

    await supabase
      .from("attendance_records")
      .update({
        anomaly_resolution: resolution,
        anomaly_reviewed_by: ctx.user?.id ?? null,
        anomaly_reviewed_at: new Date().toISOString(),
      })
      .eq("id", recordId);

    revalidatePath("/analytics");
  } catch (err) {
    if (err instanceof AuthorizationError) return;
  }
}

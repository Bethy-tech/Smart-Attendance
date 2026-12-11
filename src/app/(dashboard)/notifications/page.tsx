import type { Metadata } from "next";

import { NotificationsView } from "@/features/notifications/components/notifications-view";
import { requireAuthenticatedContext } from "@/lib/auth/guards";
import { createServerClient } from "@/lib/neon/server";

export const metadata: Metadata = {
  title: "Notifications",
};

export default async function NotificationsPage() {
  const ctx = await requireAuthenticatedContext();
  const db = await createServerClient();

  const { data: rows } = await db
    .from("user_notifications")
    .select("id, category, title, body, action_url, read_at, created_at")
    .eq("user_id", ctx.user.id)
    .order("created_at", { ascending: false })
    .limit(60);

  return (
    <NotificationsView
      items={(rows ?? []).map((r) => ({
        id: r.id,
        category: r.category,
        title: r.title,
        body: r.body,
        actionUrl: r.action_url,
        readAt: r.read_at,
        createdAt: r.created_at,
      }))}
    />
  );
}

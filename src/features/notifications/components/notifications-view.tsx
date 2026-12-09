"use client";

import { Bell, CheckCheck } from "lucide-react";

import { PageTransition } from "@/components/motion/primitives";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/attendance/actions";

export interface NotificationItem {
  id: string;
  category: string;
  title: string;
  body: string;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsView({ items }: { items: NotificationItem[] }) {
  const unreadCount = items.filter((i) => !i.readAt).length;

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <Badge variant="default">Notifications</Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Activity &amp; Alerts</h1>
          <p className="mt-1 text-sm text-secondary-foreground">
            Attendance confirmations, threshold alerts, and correction request decisions.
          </p>
        </div>

        {unreadCount > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <Button variant="outline" size="sm" type="submit">
              <CheckCheck className="size-3.5" />
              Mark all read ({unreadCount})
            </Button>
          </form>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Notification Feed</CardTitle>
          <CardDescription>Real-time account notifications scoped to your user profile.</CardDescription>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No notifications yet"
              description="Attendance check-ins, threshold warnings, and correction approvals will appear here."
            />
          ) : (
            <div className="divide-y divide-border">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      {!item.readAt ? (
                        <span className="size-2 rounded-full bg-primary" aria-label="Unread" />
                      ) : null}
                      <span className="text-sm font-semibold">{item.title}</span>
                      <Badge variant="neutral">{item.category.replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="text-xs text-secondary-foreground">{item.body}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {!item.readAt ? (
                    <form action={markNotificationReadAction.bind(null, item.id)}>
                      <Button variant="ghost" size="sm" type="submit">
                        Mark read
                      </Button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </PageTransition>
  );
}

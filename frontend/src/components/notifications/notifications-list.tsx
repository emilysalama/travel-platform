"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { BellIcon, CheckIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { UNREAD_COUNT_KEY } from "./notification-bell";
import type { NotificationItem, NotificationsPageResponse } from "./types";

function getNotificationId(item: NotificationItem): string {
  return item.id ?? item._id ?? "";
}

function getTargetHref(data?: Record<string, unknown>): string | null {
  if (!data) return null;
  if (typeof data.refundId === "string" && data.refundId) {
    return `/checkout/refunds/${data.refundId}`;
  }
  if (typeof data.bookingId === "string" && data.bookingId) {
    if (data.bookingType === "flight") return `/bookings/flights/${data.bookingId}`;
    if (data.bookingType === "hotel") return `/bookings/hotels/${data.bookingId}`;
  }
  return null;
}

export function NotificationsList({
  initialPage,
  initialUnreadCount,
}: {
  initialPage: NotificationsPageResponse;
  initialUnreadCount: number;
}) {
  const queryClient = useQueryClient();
  const [items, setItems] = useState<NotificationItem[]>(initialPage.data);
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount);
  const [markingId, setMarkingId] = useState<string | null>(null);

  async function handleMarkAsRead(id: string) {
    if (!id || markingId) return;
    setMarkingId(id);
    try {
      const updated = await apiFetch<NotificationItem>(`/notifications/${id}/read`, {
        method: "PATCH",
      });
      setItems((prev) =>
        prev.map((item) =>
          getNotificationId(item) === id
            ? { ...item, isRead: true, readAt: updated.readAt ?? new Date().toISOString() }
            : item,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      await queryClient.invalidateQueries({ queryKey: UNREAD_COUNT_KEY });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark notification as read.");
    } finally {
      setMarkingId(null);
    }
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<BellIcon />}
        title="No notifications yet"
        description="Updates about bookings, cancellations, refunds, and schedule changes will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          Showing {items.length} of {initialPage.meta.total} notification(s)
        </span>
        <Badge variant={unreadCount > 0 ? "default" : "secondary"}>
          {unreadCount} unread
        </Badge>
      </div>

      <div className="space-y-3">
        {items.map((item) => {
          const id = getNotificationId(item);
          const targetHref = getTargetHref(item.data);
          const isMarking = markingId === id;

          return (
            <Card
              key={id}
              className={cn(
                "transition-colors",
                !item.isRead && "border-primary/40 bg-primary/5",
              )}
            >
              <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium">{item.title}</h2>
                    {!item.isRead && <Badge variant="default">New</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{item.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {targetHref && (
                    <Button asChild variant="outline" size="sm">
                      <Link href={targetHref}>View details</Link>
                    </Button>
                  )}
                  {!item.isRead && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isMarking}
                      onClick={() => handleMarkAsRead(id)}
                    >
                      {isMarking ? <Spinner /> : <CheckIcon className="size-4" />}
                      Mark as read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <PaginationBar
        page={initialPage.meta.page}
        totalPages={initialPage.meta.totalPages}
      />
    </div>
  );
}

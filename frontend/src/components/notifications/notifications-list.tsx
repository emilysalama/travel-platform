"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { BellIcon, CheckCheckIcon, CheckIcon, ExternalLinkIcon } from "lucide-react";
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

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function formatTimestamp(iso: string): string {
  return DATE_FORMAT.format(new Date(iso)) + " UTC";
}

function getNotificationId(item: NotificationItem): string {
  return item.id ?? item._id ?? "";
}

function getTargetHref(item: NotificationItem): string | null {
  const data = item.data;
  if (data) {
    if (typeof data.refundId === "string" && data.refundId) {
      return `/checkout/refunds/${data.refundId}`;
    }
    if (typeof data.bookingId === "string" && data.bookingId) {
      if (data.bookingType === "flight") return `/bookings/flights/${data.bookingId}`;
      if (data.bookingType === "hotel") return `/bookings/hotels/${data.bookingId}`;
    }
    if (typeof data.flightId === "string" && data.flightId) {
      return `/flights/${data.flightId}`;
    }
    if (typeof data.accountId === "string" && data.accountId) {
      return "/account";
    }
  }
  if (item.type === "account_suspended") {
    return "/account";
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
  const router = useRouter();
  const queryClient = useQueryClient();
  const [items, setItems] = useState<NotificationItem[]>(initialPage.data);
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  async function markOneAsRead(id: string): Promise<void> {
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
  }

  async function handleMarkAsRead(id: string) {
    if (!id || markingId || markingAll) return;
    setMarkingId(id);
    try {
      await markOneAsRead(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark notification as read.");
    } finally {
      setMarkingId(null);
    }
  }

  async function handleMarkAllAsRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await apiFetch<{ modifiedCount: number }>("/notifications/read-all", {
        method: "PATCH",
      });
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) => (item.isRead ? item : { ...item, isRead: true, readAt: nowIso })),
      );
      setUnreadCount(0);
      await queryClient.invalidateQueries({ queryKey: UNREAD_COUNT_KEY });
      toast.success("All notifications marked as read.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleOpenNotification(item: NotificationItem, href: string) {
    const id = getNotificationId(item);
    if (!item.isRead && id && !markingId && !markingAll) {
      setMarkingId(id);
      try {
        await markOneAsRead(id);
      } catch {
        // Still navigate to the related page even if mark-as-read fails transiently
      } finally {
        setMarkingId(null);
      }
    }
    router.push(href);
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
        <div className="flex items-center gap-2">
          <Badge variant={unreadCount > 0 ? "default" : "secondary"}>
            {unreadCount} unread
          </Badge>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={markingAll}
              onClick={handleMarkAllAsRead}
            >
              {markingAll ? <Spinner /> : <CheckCheckIcon className="size-4" />}
              Mark all as read
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {items.map((item) => {
          const id = getNotificationId(item);
          const targetHref = getTargetHref(item);
          const isMarking = markingId === id;

          return (
            <Card
              key={id}
              onClick={
                targetHref
                  ? () => {
                      void handleOpenNotification(item, targetHref);
                    }
                  : undefined
              }
              className={cn(
                "transition-colors",
                !item.isRead && "border-primary/40 bg-primary/5",
                targetHref && "cursor-pointer hover:border-primary/60",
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
                    {formatTimestamp(item.createdAt)}
                  </p>
                </div>

                <div
                  className="flex shrink-0 flex-wrap items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  {targetHref && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isMarking}
                      onClick={() => void handleOpenNotification(item, targetHref)}
                    >
                      <ExternalLinkIcon className="size-3.5" />
                      Open
                    </Button>
                  )}
                  {!item.isRead && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isMarking || markingAll}
                      onClick={() => void handleMarkAsRead(id)}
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
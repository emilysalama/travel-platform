"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BellIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";

export const UNREAD_COUNT_KEY = ["notifications", "unread-count"] as const;

export function NotificationBell() {
  // Polling uses { noRefresh: true } so background checks never extend the 30-min inactivity session (ACC-06).
  const { data } = useQuery({
    queryKey: UNREAD_COUNT_KEY,
    queryFn: () =>
      apiFetch<{ count: number }>("/notifications/unread-count", { noRefresh: true }),
    refetchInterval: 30_000,
    retry: false,
  });

  const count = data?.count ?? 0;

  return (
    <Button variant="ghost" size="icon" className="relative" asChild>
      <Link
        href="/notifications"
        aria-label={count > 0 ? `Notifications (${count} unread)` : "Notifications"}
      >
        <BellIcon />
        {count > 0 && (
          <span className="bg-primary text-primary-foreground pointer-events-none absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}

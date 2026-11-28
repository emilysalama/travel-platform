"use client";
// STUB owned by M6 (Abdelrahman), GEN-01: replace the body with the unread
// count from GET /notifications/unread-count. If you poll it, call
// apiFetch(..., { noRefresh: true }) so polling never extends the session
// (ACC-06). Keep the export name and props so the header keeps working.
import Link from "next/link";
import { BellIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function NotificationBell() {
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link href="/notifications" aria-label="Notifications">
        <BellIcon />
      </Link>
    </Button>
  );
}

import type { Metadata } from "next";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { NotificationsList } from "@/components/notifications/notifications-list";
import type { NotificationsPageResponse } from "@/components/notifications/types";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Notifications",
};

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);

  let data: NotificationsPageResponse;
  let unread: { count: number };

  try {
    [data, unread] = await Promise.all([
      serverFetch<NotificationsPageResponse>("/notifications", { query: { page } }),
      serverFetch<{ count: number }>("/notifications/unread-count"),
    ]);
  } catch (err) {
    return (
      <PageContainer>
        <PageHeader title="Notifications" />
        <ErrorState title="Could not load notifications" error={err} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Notifications"
        description="Stay updated on bookings, refunds, schedule changes, and account notices."
      />
      <NotificationsList
        key={`${data.meta.page}-${data.data.length}-${unread.count}`}
        initialPage={data}
        initialUnreadCount={unread.count}
      />
    </PageContainer>
  );
}

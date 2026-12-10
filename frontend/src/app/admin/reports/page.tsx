import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DirectModeration, ReportActions, type ReportTarget } from "@/components/reports/moderation";
import { serverFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Reports" };

type Report = {
  _id: string;
  targetType: ReportTarget;
  targetId: string;
  reason: string;
  createdAt: string;
  reporter: { name: string } | null;
  // Where the content can be viewed (a comment opens its post, a review its hotel); null if it no longer exists
  contentUrl?: string | null;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireUser({ roles: ["admin"] });
  const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const { data, meta } = await serverFetch<{
    data: Report[];
    meta: { page: number; totalPages: number };
  }>("/reports/admin/open", { query: { page } });

  return (
    <PageContainer>
      <PageHeader title="Reports" description="Review open reports and moderate content." />
      {data.length ? (
        <ul className="space-y-4">
          {data.map((report) => (
            <li key={report._id}>
              <Card>
                <CardHeader>
                  <CardTitle><Badge variant="secondary" className="capitalize">{report.targetType}</Badge></CardTitle>
                  <p className="break-all text-sm text-muted-foreground">Content ID {report.targetId}</p>
                  <p className="text-sm text-muted-foreground">
                    {report.reporter?.name ?? "Unknown reporter"} · <time dateTime={report.createdAt}>{dateFormat.format(new Date(report.createdAt))}</time>
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="whitespace-pre-wrap wrap-break-word">{report.reason}</p>
                  {report.contentUrl ? (
                    <Link className="text-primary underline" href={report.contentUrl}>View content</Link>
                  ) : (
                    <p className="text-sm text-muted-foreground">This content no longer exists.</p>
                  )}
                  <ReportActions reportId={report._id} targetType={report.targetType} targetId={report.targetId} />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={page === 1 ? "No open reports" : "No reports on this page"}
          action={page > 1 ? <Button asChild variant="outline"><Link href="/admin/reports">Back to first page</Link></Button> : undefined} />
      )}
      <PaginationBar page={meta.page} totalPages={meta.totalPages} />
      <DirectModeration />
    </PageContainer>
  );
}
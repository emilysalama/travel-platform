import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3Icon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { formatMoney } from "@/components/payments/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { serverFetch } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analytics",
};

interface ProviderRow {
  providerId: string;
  providerName: string;
  bookingCount: number;
  revenue: number;
}

interface AdminAnalyticsResponse {
  period: { from: string | null; to: string | null };
  summary: {
    totalBookings: number;
    totalRevenue: number;
    flightBookings: number;
    flightRevenue: number;
    hotelBookings: number;
    hotelRevenue: number;
    currency: string;
  };
  airlines: ProviderRow[];
  hotels: ProviderRow[];
}

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const from = one(sp.from);
  const to = one(sp.to);

  let data: AdminAnalyticsResponse | null = null;
  let loadError: unknown = null;

  try {
    data = await serverFetch<AdminAnalyticsResponse>("/admin/analytics", {
      query: {
        from: from || undefined,
        to: to || undefined,
      },
    });
  } catch (err) {
    loadError = err;
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Platform analytics"
        description="Confirmed and completed bookings and revenue per airline and hotel."
      />

      <Card>
        <CardContent className="pt-6">
          <form method="GET" className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="analytics-from">From</Label>
              <Input
                id="analytics-from"
                name="from"
                type="date"
                defaultValue={from}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="analytics-to">To</Label>
              <Input
                id="analytics-to"
                name="to"
                type="date"
                defaultValue={to}
              />
            </div>
            <Button type="submit">Apply period</Button>
            {(from || to) && (
              <Button asChild variant="outline">
                <Link href="/admin/analytics">Clear</Link>
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {loadError ? (
        <ErrorState title="Could not load analytics" error={loadError} />
      ) : !data ? null : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Total bookings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {data.summary.totalBookings}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Total revenue
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatMoney(data.summary.totalRevenue, data.summary.currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Flight revenue ({data.summary.flightBookings})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatMoney(data.summary.flightRevenue, data.summary.currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Hotel revenue ({data.summary.hotelBookings})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatMoney(data.summary.hotelRevenue, data.summary.currency)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Revenue by airline</CardTitle>
              </CardHeader>
              <CardContent>
                {data.airlines.length === 0 ? (
                  <EmptyState
                    icon={<BarChart3Icon />}
                    title="No airline bookings"
                    description="No confirmed or completed flight bookings in this period."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Airline</TableHead>
                        <TableHead className="text-right">Bookings</TableHead>
                        <TableHead className="text-right">Revenue</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.airlines.map((row) => (
                        <TableRow key={row.providerId}>
                          <TableCell className="font-medium">{row.providerName}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.bookingCount}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatMoney(row.revenue, data.summary.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Revenue by hotel</CardTitle>
              </CardHeader>
              <CardContent>
                {data.hotels.length === 0 ? (
                  <EmptyState
                    icon={<BarChart3Icon />}
                    title="No hotel reservations"
                    description="No confirmed or completed hotel reservations in this period."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Hotel</TableHead>
                        <TableHead className="text-right">Bookings</TableHead>
                        <TableHead className="text-right">Revenue</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.hotels.map((row) => (
                        <TableRow key={row.providerId}>
                          <TableCell className="font-medium">{row.providerName}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.bookingCount}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatMoney(row.revenue, data.summary.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}

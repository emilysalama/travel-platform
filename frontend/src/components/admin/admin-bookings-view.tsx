"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarX2Icon, PlaneIcon, HotelIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  AdminBookingItem,
  AdminBookingsResponse,
  AdminBookingStatus,
} from "./bookings-types";

const STATUS_OPTIONS: AdminBookingStatus[] = [
  "Pending Payment",
  "Confirmed",
  "Completed",
  "Cancelled",
  "Expired",
];

function statusBadgeProps(status: AdminBookingStatus): {
  variant: "default" | "secondary" | "destructive" | "outline";
  className?: string;
} {
  if (status === "Confirmed") return { variant: "default" };
  if (status === "Completed") return { variant: "secondary" };
  if (status === "Cancelled") return { variant: "destructive" };
  if (status === "Pending Payment") {
    return { variant: "outline", className: "border-primary/40 bg-primary/10 text-primary" };
  }
  return { variant: "outline", className: "text-muted-foreground" };
}

function formatMoney(amount: number, currency: string): string {
  const code = (currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function AdminBookingsView({
  initialData,
  initialFilters,
}: {
  initialData: AdminBookingsResponse;
  initialFilters: {
    type: string;
    status: string;
    from: string;
    to: string;
  };
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [type, setType] = useState(initialFilters.type || "all");
  const [status, setStatus] = useState(initialFilters.status || "all");
  const [from, setFrom] = useState(initialFilters.from);
  const [to, setTo] = useState(initialFilters.to);
  const [dateError, setDateError] = useState<string | null>(null);

  function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    if (from && to && from > to) {
      setDateError("From date cannot be after To date.");
      return;
    }
    setDateError(null);

    const params = new URLSearchParams();
    if (type !== "all") params.set("type", type);
    if (status !== "all") params.set("status", status);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", "1");

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function resetFilters() {
    setType("all");
    setStatus("all");
    setFrom("");
    setTo("");
    setDateError(null);
    router.push(pathname);
  }

  const hasActiveFilters =
    Boolean(initialFilters.type) ||
    Boolean(initialFilters.status) ||
    Boolean(initialFilters.from) ||
    Boolean(initialFilters.to);

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={applyFilters} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="filter-type">Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="filter-type" className="w-full">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="flight">Flight</SelectItem>
                  <SelectItem value="hotel">Hotel</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-status">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="filter-status" className="w-full">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-from">From date</Label>
              <Input
                id="filter-from"
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setDateError(null);
                }}
                aria-invalid={Boolean(dateError)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-to">To date</Label>
              <Input
                id="filter-to"
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setDateError(null);
                }}
                aria-invalid={Boolean(dateError)}
              />
            </div>

            <div className="flex items-end gap-2">
              <Button type="submit" className="flex-1">
                Filter
              </Button>
              {hasActiveFilters && (
                <Button type="button" variant="outline" onClick={resetFilters}>
                  Reset
                </Button>
              )}
            </div>

            {dateError && (
              <p className="text-sm text-destructive sm:col-span-2 lg:col-span-5">
                {dateError}
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      {initialData.data.length === 0 ? (
        <EmptyState
          icon={<CalendarX2Icon />}
          title="No bookings found"
          description={
            hasActiveFilters
              ? "Try adjusting or clearing your booking filters."
              : "No flight or hotel bookings have been created yet."
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Showing {initialData.data.length} of {initialData.meta.total} booking(s)
          </p>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Reference</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {initialData.data.map((item: AdminBookingItem) => {
                      const badge = statusBadgeProps(item.status);
                      return (
                        <TableRow key={`${item.type}-${item.id}`}>
                          <TableCell className="font-mono text-xs font-medium">
                            {item.reference ?? item.id.slice(-8)}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1.5 capitalize">
                              {item.type === "flight" ? (
                                <PlaneIcon className="size-3.5 text-primary" />
                              ) : (
                                <HotelIcon className="size-3.5 text-primary" />
                              )}
                              {item.type}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-medium">
                              {item.user.name || "Unknown user"}
                            </div>
                            {item.user.email && (
                              <div className="text-xs text-muted-foreground">
                                {item.user.email}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{item.provider.name || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDate(item.dates.start)} → {formatDate(item.dates.end)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-medium">
                            {formatMoney(item.amount, item.currency)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={badge.variant} className={badge.className}>
                              {item.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <PaginationBar
            page={initialData.meta.page}
            totalPages={initialData.meta.totalPages}
          />
        </div>
      )}
    </div>
  );
}

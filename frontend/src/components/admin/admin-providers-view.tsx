"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2Icon, HotelIcon, PlaneIcon, PowerIcon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { apiFetch } from "@/lib/api/client";
import type { AdminProviderItem, ProviderKind, ProviderStatus } from "./providers-types";

const PAGE_SIZE = 10;
const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

function statusBadge(status: ProviderStatus) {
  if (status === "active") return <Badge variant="default">Active</Badge>;
  if (status === "deactivated") return <Badge variant="destructive">Deactivated</Badge>;
  return (
    <Badge variant="outline" className="text-muted-foreground">
      Status unknown
    </Badge>
  );
}

export function AdminProvidersView({
  providers,
}: {
  providers: AdminProviderItem[];
}) {
  const router = useRouter();

  const [typeFilter, setTypeFilter] = useState<"all" | ProviderKind>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [lookupType, setLookupType] = useState<ProviderKind>("airline");
  const [lookupId, setLookupId] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [confirmLookupAction, setConfirmLookupAction] = useState<
    "deactivate" | "reactivate" | null
  >(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.subtitle?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [providers, typeFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function toggleProvider(
    type: ProviderKind,
    id: string,
    action: "deactivate" | "reactivate",
  ) {
    await apiFetch(`/admin/providers/${type}/${id}/${action}`, {
      method: "PATCH",
      body: {},
    });
    toast.success(
      `${type === "airline" ? "Airline" : "Hotel"} ${
        action === "deactivate" ? "deactivated" : "reactivated"
      }.`,
    );
    router.refresh();
  }

  function requestLookupAction(action: "deactivate" | "reactivate") {
    const trimmed = lookupId.trim();
    if (!OBJECT_ID_RE.test(trimmed)) {
      setLookupError("Enter a valid 24-character provider ObjectId.");
      return;
    }
    setLookupError(null);
    setConfirmLookupAction(action);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Manage Provider by ID</CardTitle>
          <CardDescription>
            Deactivate or reactivate any airline or hotel using its provider ID.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="lookup-type">Provider type</Label>
              <Select
                value={lookupType}
                onValueChange={(v) => setLookupType(v as ProviderKind)}
              >
                <SelectTrigger id="lookup-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="airline">Airline</SelectItem>
                  <SelectItem value="hotel">Hotel</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="lookup-id">Provider ID</Label>
              <Input
                id="lookup-id"
                placeholder="24-character MongoDB ID"
                value={lookupId}
                onChange={(e) => {
                  setLookupId(e.target.value);
                  setLookupError(null);
                }}
                aria-invalid={Boolean(lookupError)}
              />
              {lookupError && <p className="text-xs text-destructive">{lookupError}</p>}
            </div>

            <div className="flex items-end gap-2">
              <Button
                type="button"
                variant="destructive"
                className="flex-1"
                onClick={() => requestLookupAction("deactivate")}
              >
                Deactivate
              </Button>
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => requestLookupAction("reactivate")}
              >
                Reactivate
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmLookupAction !== null}
        onOpenChange={(open) => !open && setConfirmLookupAction(null)}
        title={
          confirmLookupAction === "deactivate"
            ? `Deactivate ${lookupType}?`
            : `Reactivate ${lookupType}?`
        }
        description={
          confirmLookupAction === "deactivate"
            ? "Deactivating this provider hides its listings from search and prevents new bookings. Existing Confirmed bookings remain valid, and affected users/moderators receive an in-app notification."
            : "Reactivating this provider makes it visible in search and able to accept bookings again."
        }
        confirmLabel={
          confirmLookupAction === "deactivate" ? "Deactivate provider" : "Reactivate provider"
        }
        destructive={confirmLookupAction === "deactivate"}
        onConfirm={async () => {
          if (!confirmLookupAction) return;
          await toggleProvider(lookupType, lookupId.trim(), confirmLookupAction);
          setConfirmLookupAction(null);
        }}
      />

      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="provider-type-filter">Filter by type</Label>
              <Select
                value={typeFilter}
                onValueChange={(v) => {
                  setTypeFilter(v as "all" | ProviderKind);
                  setPage(1);
                }}
              >
                <SelectTrigger id="provider-type-filter" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All providers</SelectItem>
                  <SelectItem value="airline">Airlines</SelectItem>
                  <SelectItem value="hotel">Hotels</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="provider-search">Search providers</Label>
              <Input
                id="provider-search"
                placeholder="Search by name, code, city, or ID…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2Icon />}
          title="No providers found"
          description="No matching airlines or hotels were found. You can still manage any provider directly using its ID above."
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Showing {pageItems.length} of {filtered.length} provider(s)
          </p>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Provider</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead>Provider ID</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageItems.map((item) => (
                      <TableRow key={`${item.type}-${item.id}`}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 capitalize">
                            {item.type === "airline" ? (
                              <PlaneIcon className="size-3.5 text-primary" />
                            ) : (
                              <HotelIcon className="size-3.5 text-primary" />
                            )}
                            {item.type}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {item.subtitle || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{item.id}</TableCell>
                        <TableCell>{statusBadge(item.status)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            {item.status !== "deactivated" && (
                              <ConfirmDialog
                                trigger={
                                  <Button type="button" variant="destructive" size="sm">
                                    <PowerIcon className="size-3.5" />
                                    Deactivate
                                  </Button>
                                }
                                title={`Deactivate ${item.name}?`}
                                description="Listings will be hidden from search and new bookings will be blocked. Existing Confirmed bookings stay valid, and affected parties receive an in-app notification."
                                confirmLabel="Deactivate"
                                destructive
                                onConfirm={() =>
                                  toggleProvider(item.type, item.id, "deactivate")
                                }
                              />
                            )}
                            {item.status !== "active" && (
                              <ConfirmDialog
                                trigger={
                                  <Button type="button" variant="outline" size="sm">
                                    <RotateCcwIcon className="size-3.5" />
                                    Reactivate
                                  </Button>
                                }
                                title={`Reactivate ${item.name}?`}
                                description="This provider's listings will become visible and bookable again."
                                confirmLabel="Reactivate"
                                onConfirm={() =>
                                  toggleProvider(item.type, item.id, "reactivate")
                                }
                              />
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            onPageChange={(next) => setPage(next)}
          />
        </div>
      )}
    </div>
  );
}
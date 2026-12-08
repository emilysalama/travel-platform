"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { EyeIcon, FileSearchIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/empty-state";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api/client";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  type AuditLogItem,
  type AuditLogsResponse,
} from "./audit-types";

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function formatTimestamp(iso: string): string {
  return TIMESTAMP_FORMAT.format(new Date(iso)) + " UTC";
}

function formatLabel(value: string): string {
  return value
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

function actionVariant(
  action: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (
    action.includes("suspended") ||
    action.includes("deactivated") ||
    action.includes("deleted") ||
    action.includes("hidden")
  ) {
    return "destructive";
  }
  if (action.includes("reactivated") || action.includes("restored")) {
    return "default";
  }
  return "secondary";
}

function getEntryId(item: AuditLogItem): string {
  return item.id ?? item._id ?? "";
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// Full ObjectIds made the table scroll sideways: show the first 8 characters (full ID on hover).
function shortId(value: string): string {
  return OBJECT_ID.test(value) ? `${value.slice(0, 8)}…` : value;
}

function formatActor(actor: AuditLogItem["actor"]): string {
  if (typeof actor === "string") return actor;
  return actor?.email ?? actor?.name ?? actor?._id ?? "Unknown";
}

function summarizeDetails(details?: Record<string, unknown>): string {
  if (!details || Object.keys(details).length === 0) return "—";
  const entries = Object.entries(details)
    .slice(0, 2)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  return entries.join(", ");
}

export function AdminAuditLogView({
  initialData,
  initialFilters,
}: {
  initialData: AuditLogsResponse;
  initialFilters: {
    action: string;
    targetType: string;
  };
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [action, setAction] = useState(initialFilters.action || "all");
  const [targetType, setTargetType] = useState(initialFilters.targetType || "all");
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const [loadingEntryId, setLoadingEntryId] = useState<string | null>(null);

  function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (action !== "all") params.set("action", action);
    if (targetType !== "all") params.set("targetType", targetType);
    params.set("page", "1");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function resetFilters() {
    setAction("all");
    setTargetType("all");
    router.push(pathname);
  }

  async function inspectEntry(item: AuditLogItem) {
    const id = getEntryId(item);
    if (!id || loadingEntryId) return;
    setLoadingEntryId(id);
    try {
      const full = await apiFetch<AuditLogItem>(`/admin/audit-logs/${id}`);
      setSelected(full);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load audit entry.");
    } finally {
      setLoadingEntryId(null);
    }
  }

  const hasActiveFilters =
    Boolean(initialFilters.action) || Boolean(initialFilters.targetType);

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={applyFilters} className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="filter-action">Action</Label>
              <Select value={action} onValueChange={setAction}>
                <SelectTrigger id="filter-action" className="w-full">
                  <SelectValue placeholder="All actions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All actions</SelectItem>
                  {AUDIT_ACTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {formatLabel(opt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-target">Target type</Label>
              <Select value={targetType} onValueChange={setTargetType}>
                <SelectTrigger id="filter-target" className="w-full">
                  <SelectValue placeholder="All targets" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All targets</SelectItem>
                  {AUDIT_TARGET_TYPES.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {formatLabel(opt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
          </form>
        </CardContent>
      </Card>

      {initialData.data.length === 0 ? (
        <EmptyState
          icon={<FileSearchIcon />}
          title="No audit entries found"
          description={
            hasActiveFilters
              ? "No audit log entries match your selected filters."
              : "Admin actions such as suspensions, provider toggles, and content moderation will appear here."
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
            Showing {initialData.data.length} of {initialData.meta.total} audit entry(s)
          </p>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead>Target ID</TableHead>
                      <TableHead>Admin ID</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead className="text-right">Inspect</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {initialData.data.map((item) => {
                      const id = getEntryId(item);
                      const isInspecting = loadingEntryId === id;
                      return (
                        <TableRow key={id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatTimestamp(item.createdAt)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={actionVariant(item.action)}>
                              {formatLabel(item.action)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{formatLabel(item.targetType)}</Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs" title={item.targetId}>
                            {shortId(item.targetId)}
                          </TableCell>
                          <TableCell className="font-mono text-xs" title={formatActor(item.actor)}>
                            <span className="block max-w-56 truncate">{shortId(formatActor(item.actor))}</span>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground" title={summarizeDetails(item.details)}>
                            <span className="line-clamp-2 min-w-48 max-w-64 whitespace-normal wrap-anywhere">
                              {summarizeDetails(item.details)}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isInspecting}
                              onClick={() => inspectEntry(item)}
                            >
                              {isInspecting ? <Spinner /> : <EyeIcon className="size-4" />}
                              View
                            </Button>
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

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Audit Entry Details</DialogTitle>
            <DialogDescription>
              Recorded administrative action and metadata.
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Action</span>
                <Badge variant={actionVariant(selected.action)}>
                  {formatLabel(selected.action)}
                </Badge>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Target type</span>
                <span className="font-medium">{formatLabel(selected.targetType)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Target ID</span>
                <span className="font-mono text-xs">{selected.targetId}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Admin ID</span>
                <span className="font-mono text-xs">{formatActor(selected.actor)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Timestamp</span>
                <span>{formatTimestamp(selected.createdAt)}</span>
              </div>
              {selected.details && Object.keys(selected.details).length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-muted-foreground">Details</p>
                  <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs">
                    {JSON.stringify(selected.details, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
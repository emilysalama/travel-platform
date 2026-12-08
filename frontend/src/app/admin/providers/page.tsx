import type { Metadata } from "next";
import { AdminProvidersView } from "@/components/admin/admin-providers-view";
import type { AdminBookingItem } from "@/components/admin/bookings-types";
import type {
  AdminProviderItem,
  ProviderKind,
  ProviderStatus,
} from "@/components/admin/providers-types";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Providers",
};

interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface AccountsListResponse {
  data: Array<{
    id: string;
    role: string;
    providerType?: ProviderKind;
    providerId?: string;
  }>;
  meta: PaginatedMeta;
}

interface AuditLogEntry {
  action: string;
  targetType: string;
  targetId: string;
}


interface PublicAirline {
  id: string;
  name: string;
  code: string;
}

interface HotelDetailsResponse {
  hotel?: {
    _id?: string;
    id?: string;
    name?: string;
    city?: string;
    country?: string;
    isActive?: boolean;
  };
}

async function fetchAllPages<T>(
  path: string,
  baseQuery: Record<string, string>,
  maxPages = 20,
): Promise<T[]> {
  try {
    const first = await serverFetch<{ data: T[]; meta?: PaginatedMeta }>(path, {
      query: { ...baseQuery, page: 1 },
    });
    const items = [...(first.data ?? [])];
    const totalPages = Math.min(first.meta?.totalPages ?? 1, maxPages);
    if (totalPages <= 1) return items;

    const restPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        serverFetch<{ data: T[] }>(path, {
          query: { ...baseQuery, page: i + 2 },
        }).catch(() => ({ data: [] as T[] })),
      ),
    );
    for (const page of restPages) {
      items.push(...(page.data ?? []));
    }
    return items;
  } catch {
    return [];
  }
}

async function loadProviders(): Promise<AdminProviderItem[]> {
  const [airlineMods, hotelMods, bookings, airlineLogs, hotelLogs] = await Promise.all([
    fetchAllPages<AccountsListResponse["data"][number]>("/admin/accounts", {
      role: "airline_moderator",
    }),
    fetchAllPages<AccountsListResponse["data"][number]>("/admin/accounts", {
      role: "hotel_moderator",
    }),
    fetchAllPages<AdminBookingItem>("/admin/bookings", {}),
    fetchAllPages<AuditLogEntry>("/admin/audit-logs", { targetType: "airline" }),
    fetchAllPages<AuditLogEntry>("/admin/audit-logs", { targetType: "hotel" }),
  ]);

  const candidates = new Map<string, { id: string; type: ProviderKind; nameHint?: string }>();

  for (const acc of [...airlineMods, ...hotelMods]) {
    if (
      acc.providerId &&
      acc.providerId !== "000000000000000000000000" &&
      (acc.providerType === "airline" || acc.providerType === "hotel")
    ) {
      candidates.set(`${acc.providerType}:${acc.providerId}`, {
        id: acc.providerId,
        type: acc.providerType,
      });
    }
  }

  for (const b of bookings) {
    if (b.provider?.id && b.provider.id !== "000000000000000000000000") {
      const providerKind: ProviderKind = b.type === "flight" ? "airline" : "hotel";
      const key = `${providerKind}:${b.provider.id}`;
      const existing = candidates.get(key);
      candidates.set(key, {
        id: b.provider.id,
        type: providerKind,
        nameHint: existing?.nameHint ?? b.provider.name ?? undefined,
      });
    }
  }

  const latestAuditStatus = new Map<string, ProviderStatus>();
  for (const log of [...airlineLogs, ...hotelLogs]) {
    if (log.targetType !== "airline" && log.targetType !== "hotel") continue;
    if (!log.targetId || log.targetId === "000000000000000000000000") continue;
    const key = `${log.targetType}:${log.targetId}`;
    if (!candidates.has(key)) {
      candidates.set(key, { id: log.targetId, type: log.targetType });
    }
    if (!latestAuditStatus.has(key)) {
      if (log.action === "provider_deactivated") {
        latestAuditStatus.set(key, "deactivated");
      } else if (log.action === "provider_reactivated") {
        latestAuditStatus.set(key, "active");
      }
    }
  }

  const resolved = await Promise.all(
    Array.from(candidates.entries()).map(async ([key, entry]): Promise<AdminProviderItem> => {
      const auditStatus = latestAuditStatus.get(key);
      if (entry.type === "airline") {
        try {
          // GET /api/airlines/:id returns 200 { id, name, code, logo } even when deactivated
          const airline = await serverFetch<PublicAirline>(`/airlines/${entry.id}`);
          return {
            id: entry.id,
            type: "airline",
            name: airline.name,
            subtitle: airline.code ? `Code: ${airline.code}` : undefined,
            status: auditStatus ?? "active",
          };
        } catch {
          return {
            id: entry.id,
            type: "airline",
            name: entry.nameHint ?? `Airline (${entry.id.slice(-6)})`,
            status: auditStatus ?? "unknown",
          };
        }
      }

      try {
        const res = await serverFetch<HotelDetailsResponse>(`/hotels/${entry.id}`);
        const hotel = res.hotel;
        const status: ProviderStatus =
          typeof hotel?.isActive === "boolean"
            ? hotel.isActive
              ? "active"
              : "deactivated"
            : (auditStatus ?? "unknown");
        const location = [hotel?.city, hotel?.country].filter(Boolean).join(", ");
        return {
          id: entry.id,
          type: "hotel",
          name: hotel?.name ?? entry.nameHint ?? `Hotel (${entry.id.slice(-6)})`,
          subtitle: location || undefined,
          status,
        };
      } catch {
        return {
          id: entry.id,
          type: "hotel",
          name: entry.nameHint ?? `Hotel (${entry.id.slice(-6)})`,
          status: auditStatus ?? "unknown",
        };
      }
    }),
  );

  return resolved.sort((a, b) => a.name.localeCompare(b.name));
}

export default async function AdminProvidersPage() {
  let providers: AdminProviderItem[];
  try {
    providers = await loadProviders();
  } catch (err) {
    return (
      <>
        <PageHeader
          title="Providers"
          description="Deactivate or reactivate airline and hotel providers."
        />
        <ErrorState title="Could not load providers" error={err} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Providers"
        description="Deactivate or reactivate airline and hotel providers."
      />
      <AdminProvidersView providers={providers} />
    </>
  );
}
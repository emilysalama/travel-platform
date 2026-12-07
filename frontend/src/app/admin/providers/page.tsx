import type { Metadata } from "next";
import { AdminProvidersView } from "@/components/admin/admin-providers-view";
import type { AdminBookingItem, AdminBookingsResponse } from "@/components/admin/bookings-types";
interface AuditLogEntry {
  action: string;
  targetType: string;
  targetId: string;
}
interface AuditLogsListResponse {
  data: AuditLogEntry[];
}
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

interface AccountsListResponse {
  data: Array<{
    id: string;
    role: string;
    providerType?: ProviderKind;
    providerId?: string;
  }>;
}

interface PublicAirline {
  id: string;
  name: string;
  code: string;
}

interface HotelDetails {
  _id?: string;
  id?: string;
  name?: string;
  city?: string;
  country?: string;
  isActive?: boolean;
}

async function loadProviders(): Promise<AdminProviderItem[]> {
  const [airlineMods, hotelMods, bookings, airlineLogs, hotelLogs] = await Promise.all([
    serverFetch<AccountsListResponse>("/admin/accounts", {
      query: { role: "airline_moderator", page: 1 },
    }).catch(() => ({ data: [] })),
    serverFetch<AccountsListResponse>("/admin/accounts", {
      query: { role: "hotel_moderator", page: 1 },
    }).catch(() => ({ data: [] })),
    serverFetch<AdminBookingsResponse>("/admin/bookings", {
      query: { page: 1 },
    }).catch(() => ({ data: [] as AdminBookingItem[] })),
    serverFetch<AuditLogsListResponse>("/admin/audit-logs", {
      query: { targetType: "airline", page: 1 },
    }).catch(() => ({ data: [] as AuditLogEntry[] })),
    serverFetch<AuditLogsListResponse>("/admin/audit-logs", {
      query: { targetType: "hotel", page: 1 },
    }).catch(() => ({ data: [] as AuditLogEntry[] })),
  ]);

  const candidates = new Map<string, { id: string; type: ProviderKind; nameHint?: string }>();

  for (const acc of [...airlineMods.data, ...hotelMods.data]) {
    if (acc.providerId && (acc.providerType === "airline" || acc.providerType === "hotel")) {
      candidates.set(`${acc.providerType}:${acc.providerId}`, {
        id: acc.providerId,
        type: acc.providerType,
      });
    }
  }

  for (const b of bookings.data) {
    if (b.provider?.id) {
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
  for (const log of [...airlineLogs.data, ...hotelLogs.data]) {
    if (log.targetType !== "airline" && log.targetType !== "hotel") continue;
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
        const hotel = await serverFetch<HotelDetails>(`/hotels/${entry.id}`);
        const status: ProviderStatus =
          typeof hotel.isActive === "boolean"
            ? hotel.isActive
              ? "active"
              : "deactivated"
            : (auditStatus ?? "active");
        const location = [hotel.city, hotel.country].filter(Boolean).join(", ");
        return {
          id: entry.id,
          type: "hotel",
          name: hotel.name ?? entry.nameHint ?? `Hotel (${entry.id.slice(-6)})`,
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
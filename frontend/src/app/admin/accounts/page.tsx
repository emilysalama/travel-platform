// Admin accounts (M1): search, role/status filters, pagination (ACC-14),
// suspend/reactivate (ACC-15, ACC-16) and password reset (ACC-07a).
// Dynamic SSR: the admin guard reads the session; filters live in the URL.
import type { Metadata } from "next";
import Link from "next/link";
import { AccountActions, type AdminAccount } from "@/components/admin/account-actions";
import { ROLE_OPTIONS, STATUS_OPTIONS } from "@/components/admin/account-labels";
import { AccountsFilters } from "@/components/admin/accounts-filters";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { withQuery } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = { title: "Accounts" };

interface AccountsPage {
  data: AdminAccount[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

type SearchParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const ROLE_LABEL = Object.fromEntries(ROLE_OPTIONS.map((o) => [o.value, o.label]));
const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.label]));
const STATUS_VARIANT = { active: "secondary", suspended: "destructive", deactivated: "outline" } as const;

export default async function AdminAccountsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const search = one(sp.search).trim();
  const role = one(sp.role);
  const status = one(sp.status);
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);
  const filtered = Boolean(search || role || status);

  let result: AccountsPage | null = null;
  let error: unknown = null;
  try {
    result = await serverFetch<AccountsPage>(withQuery("/admin/accounts", { search, role, status, page }));
  } catch (e) {
    error = e;
  }

  return (
    <>
      <PageHeader title="Accounts" description="Search accounts, suspend or reactivate them, and reset passwords." />
      <AccountsFilters search={search} role={role} status={status} />

      {error || !result ? (
        <ErrorState title="Could not load accounts" error={error} />
      ) : result.data.length === 0 ? (
        <EmptyState
          title={filtered ? "No accounts match these filters" : page > 1 ? "This page is empty" : "No accounts yet"}
          description={filtered ? "Try another search or clear the filters." : undefined}
          action={
            filtered || page > 1 ? (
              <Button asChild variant="outline">
                <Link href="/admin/accounts">Show all accounts</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {result.meta.total} account{result.meta.total === 1 ? "" : "s"}
          </p>
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="md:w-2/5">Name</TableHead>
                  <TableHead className="hidden md:table-cell">Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Registered</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.data.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="max-w-0 whitespace-normal md:max-w-none">
                      <div className="truncate font-medium">{a.name}</div>
                      <div className="truncate text-muted-foreground">{a.email}</div>
                      <div className="text-xs text-muted-foreground md:hidden">{ROLE_LABEL[a.role] ?? a.role}</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{ROLE_LABEL[a.role] ?? a.role}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[a.status as keyof typeof STATUS_VARIANT] ?? "outline"}>
                        {STATUS_LABEL[a.status] ?? a.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">
                      {a.createdAt
                        ? new Date(a.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <AccountActions account={a} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationBar page={result.meta.page} totalPages={result.meta.totalPages} />
        </div>
      )}
    </>
  );
}

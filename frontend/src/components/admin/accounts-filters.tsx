"use client";
// Filters for /admin/accounts (ACC-14). They live in the URL; any change goes back to page 1.
import { SearchIcon, XIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { ROLE_OPTIONS, STATUS_OPTIONS } from "./account-labels";

const ALL = "all";

export function AccountsFilters({ search, role, status }: { search: string; role: string; status: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(search);
  const [pending, startTransition] = useTransition();

  function go(next: { search?: string; role?: string; status?: string }) {
    const values = { search, role, status, ...next };
    const params = new URLSearchParams();
    if (values.search.trim()) params.set("search", values.search.trim());
    if (values.role) params.set("role", values.role);
    if (values.status) params.set("status", values.status);
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname));
  }

  const filtered = Boolean(search || role || status);

  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
      <form
        role="search"
        className="relative md:max-w-sm md:flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          go({ search: text });
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search by name or email"
          placeholder="Search name or email, press Enter"
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="pl-9"
        />
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <Select value={role || ALL} onValueChange={(v) => go({ role: v === ALL ? "" : v })}>
          <SelectTrigger aria-label="Filter by role" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All roles</SelectItem>
            {ROLE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status || ALL} onValueChange={(v) => go({ status: v === ALL ? "" : v })}>
          <SelectTrigger aria-label="Filter by status" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {STATUS_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {filtered && (
          <Button
            variant="ghost"
            onClick={() => {
              setText("");
              startTransition(() => router.push(pathname));
            }}
          >
            <XIcon />
            Clear
          </Button>
        )}
        {pending && <Spinner className="text-muted-foreground" />}
      </div>
    </div>
  );
}

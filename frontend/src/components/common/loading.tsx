// Loading states (GEN-16). Use PageLoading in loading.tsx files, and
// ListSkeleton while a client query loads.
// Put loading.tsx only BELOW a section's guard layout (e.g.
// app/admin/accounts/loading.tsx), never in app/ itself or above a guarded
// layout: it would stream the page early and turn the guard's 307 redirects
// into slower client-side redirects.
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full" />
      ))}
    </div>
  );
}

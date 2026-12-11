"use client";
// Pagination for every list longer than 10 rows (GEN-05, page size 10).
// - Server-rendered lists: <PaginationBar page={page} totalPages={totalPages} />
//   builds links that keep the current query string and change ?page=.
// - Client lists: pass onPageChange to get buttons instead of links.
// Renders nothing when there is only one page.
import { usePathname, useSearchParams } from "next/navigation";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

// 1 … 4 5 6 … 12
function pageWindow(page: number, total: number): (number | "gap")[] {
  const pages = new Set([1, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

export function PaginationBar({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (totalPages <= 1) return null;

  const href = (p: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(p));
    return `${pathname}?${params.toString()}`;
  };
  const linkProps = (p: number) =>
    onPageChange
      ? {
          href: "#",
          onClick: (e: React.MouseEvent) => {
            e.preventDefault();
            onPageChange(p);
          },
        }
      : { href: href(p) };
  const disabled = "pointer-events-none opacity-50";

  return (
    <Pagination className="mt-6">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            {...linkProps(Math.max(1, page - 1))}
            aria-disabled={page <= 1}
            className={page <= 1 ? disabled : undefined}
          />
        </PaginationItem>
        {pageWindow(page, totalPages).map((p, i) =>
          p === "gap" ? (
            <PaginationItem key={`gap-${i}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={p}>
              <PaginationLink {...linkProps(p)} isActive={p === page}>
                {p}
              </PaginationLink>
            </PaginationItem>
          ),
        )}
        <PaginationItem>
          <PaginationNext
            {...linkProps(Math.min(totalPages, page + 1))}
            aria-disabled={page >= totalPages}
            className={page >= totalPages ? disabled : undefined}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

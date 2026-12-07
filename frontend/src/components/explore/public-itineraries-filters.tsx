"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PublicItinerariesFilters({
  initialQ,
  initialCountry,
}: {
  initialQ: string;
  initialCountry: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [q, setQ] = useState(initialQ);
  const [country, setCountry] = useState(initialCountry);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (country.trim()) params.set("country", country.trim());
    params.set("page", "1");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function handleReset() {
    setQ("");
    setCountry("");
    router.push(pathname);
  }

  const hasFilters = Boolean(initialQ || initialCountry);

  return (
    <Card className="mb-6">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="search-q">Keyword</Label>
            <Input
              id="search-q"
              placeholder="Search title or destination…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="search-country">Country</Label>
            <Input
              id="search-country"
              placeholder="Exact country (e.g. Egypt)"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
          </div>

          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1">
              <SearchIcon className="size-4" />
              Search
            </Button>
            {hasFilters && (
              <Button type="button" variant="outline" onClick={handleReset}>
                Reset
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
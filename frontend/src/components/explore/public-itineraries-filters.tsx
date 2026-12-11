"use client";
// ITN-21 search filters: keyword, country, city (official lists, GEN-12) and number of days.
// The filters live in the URL, so results are shareable and the server page does the search.
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SearchIcon } from "lucide-react";

import { useCities, useCountries } from "@/components/airline/use-reference-data";
import { NATIVE_SELECT_CLASS } from "@/components/itineraries/reference-selects";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Backend limit: an itinerary has at most 60 days */
const DAYS_MAX = 60;

export type PublicItineraryFilterValues = {
  q: string;
  country: string;
  city: string;
  minDays: string;
  maxDays: string;
};

export function PublicItinerariesFilters({ initial }: { initial: PublicItineraryFilterValues }) {
  const router = useRouter();
  const pathname = usePathname();
  const countries = useCountries();
  const cities = useCities();

  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof PublicItineraryFilterValues) => (value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  const countryCode = countries.data?.find((c) => c.name === values.country)?.code;
  // With a country chosen, only its cities are offered
  const cityOptions = (cities.data ?? []).filter((c) => !countryCode || c.countryCode === countryCode);

  function validDays(v: string) {
    if (v === "") return true;
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= DAYS_MAX;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { minDays, maxDays } = values;
    if (!validDays(minDays) || !validDays(maxDays)) {
      setError(`Days must be whole numbers between 1 and ${DAYS_MAX}.`);
      return;
    }
    if (minDays && maxDays && Number(minDays) > Number(maxDays)) {
      setError("Minimum days can't be more than maximum days.");
      return;
    }
    setError(null);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value.trim()) params.set(key, value.trim());
    }
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function handleReset() {
    setValues({ q: "", country: "", city: "", minDays: "", maxDays: "" });
    setError(null);
    router.push(pathname);
  }

  const hasFilters = Object.values(initial).some(Boolean);

  return (
    <Card className="mb-6">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="search-q">Keyword</Label>
              <Input
                id="search-q"
                placeholder="Search title or destination…"
                value={values.q}
                onChange={(e) => set("q")(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="search-country">Country</Label>
              <select
                id="search-country"
                className={NATIVE_SELECT_CLASS}
                value={values.country}
                onChange={(e) => {
                  const country = e.target.value;
                  const code = countries.data?.find((c) => c.name === country)?.code;
                  const city = cities.data?.find((c) => c.name === values.city);
                  // Drop a city that isn't in the newly chosen country
                  setValues((v) => ({
                    ...v,
                    country,
                    city: code && city && city.countryCode !== code ? "" : v.city,
                  }));
                }}
              >
                <option value="">Any country</option>
                {(countries.data ?? []).map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="search-city">City</Label>
              <select
                id="search-city"
                className={NATIVE_SELECT_CLASS}
                value={values.city}
                onChange={(e) => set("city")(e.target.value)}
              >
                <option value="">Any city</option>
                {cityOptions.map((c) => (
                  <option key={c.cityId} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="search-min-days">Min days</Label>
                <Input
                  id="search-min-days"
                  type="number"
                  min={1}
                  max={DAYS_MAX}
                  value={values.minDays}
                  onChange={(e) => set("minDays")(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="search-max-days">Max days</Label>
                <Input
                  id="search-max-days"
                  type="number"
                  min={1}
                  max={DAYS_MAX}
                  value={values.maxDays}
                  onChange={(e) => set("maxDays")(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-end gap-2 lg:col-span-2">
              <Button type="submit">
                <SearchIcon className="size-4" />
                Search
              </Button>
              {hasFilters && (
                <Button type="button" variant="outline" onClick={handleReset}>
                  Reset
                </Button>
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

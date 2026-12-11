"use client";
// Official city dropdown for the itinerary editor (GEN-12, ITN-05, ITN-16).
// Cities come from GET /api/cities; the itinerary's own countries are listed first.
import { forwardRef, type ComponentProps } from "react";

import { useCities, useCountries } from "@/components/airline/use-reference-data";
import { cn } from "@/lib/utils";

/** Same look as the Input component, for plain <select> elements. */
export const NATIVE_SELECT_CLASS =
  "flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive";

type CitySelectProps = Omit<ComponentProps<"select">, "children"> & {
  /** Country names of the itinerary; their cities are shown first */
  countries?: string[];
  placeholder?: string;
  /** A current value that isn't official (older data) stays selectable so the form doesn't silently change it */
  current?: string;
};

export const CitySelect = forwardRef<HTMLSelectElement, CitySelectProps>(function CitySelect(
  { countries = [], placeholder = "Choose a city", current, className, ...props },
  ref,
) {
  const cities = useCities();
  const allCountries = useCountries();

  const codes = new Set(
    (allCountries.data ?? [])
      .filter((c) => countries.some((name) => name.toLowerCase() === c.name.toLowerCase()))
      .map((c) => c.code),
  );
  const list = cities.data ?? [];
  const inTrip = list.filter((c) => codes.has(c.countryCode));
  const others = list.filter((c) => !codes.has(c.countryCode));
  const countryName = (code: string) =>
    allCountries.data?.find((c) => c.code === code)?.name ?? code;
  const legacy =
    current && !list.some((c) => c.name.toLowerCase() === current.toLowerCase()) ? current : null;

  const option = (c: (typeof list)[number]) => (
    <option key={c.cityId} value={c.name}>
      {c.name}, {countryName(c.countryCode)}
    </option>
  );

  return (
    <select ref={ref} className={cn(NATIVE_SELECT_CLASS, className)} {...props}>
      <option value="">
        {cities.isPending ? "Loading cities…" : cities.isError ? "Could not load the city list" : placeholder}
      </option>
      {legacy && (
        <option value={legacy} disabled>
          {legacy} (not an official city)
        </option>
      )}
      {inTrip.length > 0 && others.length > 0 ? (
        <>
          <optgroup label="In this itinerary's countries">{inTrip.map(option)}</optgroup>
          <optgroup label="Other cities">{others.map(option)}</optgroup>
        </>
      ) : (
        list.map(option)
      )}
    </select>
  );
});

"use client";
// HTL-01 / GEN-12: hotel country and city from the official lists (GET /api/countries, /api/cities).
// The city list only shows cities of the chosen country; changing the country clears a city
// that isn't in it. The backend checks both again and stores the official ids.
import { useController, type Control, type FieldValues, type Path } from "react-hook-form";

import { useCities, useCountries } from "@/components/airline/use-reference-data";
import { NATIVE_SELECT_CLASS } from "@/components/itineraries/reference-selects";
import { Label } from "@/components/ui/label";

type LocationValues = { city: string; country: string };

export function HotelLocationFields<T extends FieldValues & LocationValues>({
  control,
  idPrefix = "hotel",
}: {
  control: Control<T>;
  idPrefix?: string;
}) {
  const countries = useCountries();
  const cities = useCities();

  const {
    field: { ref: countryRef, name: countryName, value: countryRaw, onChange: setCountry, onBlur: countryBlur },
    fieldState: { error: countryError },
  } = useController({
    control,
    name: "country" as Path<T>,
    rules: { validate: (v: string) => v.trim() !== "" || "Choose a country." },
  });
  const {
    field: { ref: cityRef, name: cityName, value: cityRaw, onChange: setCity, onBlur: cityBlur },
    fieldState: { error: cityError },
  } = useController({
    control,
    name: "city" as Path<T>,
    rules: { validate: (v: string) => v.trim() !== "" || "Choose a city." },
  });

  const countryValue = String(countryRaw ?? "");
  const cityValue = String(cityRaw ?? "");
  const code = countries.data?.find((c) => c.name.toLowerCase() === countryValue.toLowerCase())?.code;
  const cityOptions = (cities.data ?? []).filter((c) => c.countryCode === code);

  // Older free-text values stay visible until changed
  const legacyCountry =
    countryValue && countries.data && !code ? countryValue : null;
  const legacyCity =
    cityValue && cities.data && !cityOptions.some((c) => c.name.toLowerCase() === cityValue.toLowerCase())
      ? cityValue
      : null;

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-country`}>Country</Label>
        <select
          id={`${idPrefix}-country`}
          ref={countryRef}
          name={countryName}
          className={NATIVE_SELECT_CLASS}
          value={countryValue}
          aria-invalid={!!countryError}
          onBlur={countryBlur}
          onChange={(e) => {
            const next = e.target.value;
            setCountry(next);
            const nextCode = countries.data?.find((c) => c.name === next)?.code;
            const current = cities.data?.find((c) => c.name.toLowerCase() === cityValue.toLowerCase());
            if (!current || current.countryCode !== nextCode) setCity("");
          }}
        >
          <option value="">{countries.isPending ? "Loading countries…" : "Choose a country"}</option>
          {legacyCountry && (
            <option value={legacyCountry} disabled>
              {legacyCountry} (not in the official list)
            </option>
          )}
          {(countries.data ?? []).map((c) => (
            <option key={c.code} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        {countryError && (
          <p className="text-sm text-destructive">{countryError.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-city`}>City</Label>
        <select
          id={`${idPrefix}-city`}
          ref={cityRef}
          name={cityName}
          className={NATIVE_SELECT_CLASS}
          value={cityValue}
          aria-invalid={!!cityError}
          disabled={!code}
          onBlur={cityBlur}
          onChange={(e) => setCity(e.target.value)}
        >
          <option value="">{code ? "Choose a city" : "Choose a country first"}</option>
          {legacyCity && (
            <option value={legacyCity} disabled>
              {legacyCity} (not an official city of this country)
            </option>
          )}
          {cityOptions.map((c) => (
            <option key={c.cityId} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        {cityError && <p className="text-sm text-destructive">{cityError.message}</p>}
      </div>
    </>
  );
}

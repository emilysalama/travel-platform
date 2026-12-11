"use client";
// Country chips used by the Create form and the Details card (ITN-01).
// Only countries from the official list (GET /api/countries, GEN-12) can be added.
import { useState } from "react";

import { useCountries } from "@/components/airline/use-reference-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { COUNTRIES_MAX } from "./limits";
import { NATIVE_SELECT_CLASS } from "./reference-selects";

/** react-hook-form rule: at least one country. The picker only offers official ones; the backend checks again. */
export function validateCountries(value: string[]): true | string {
  return value.length > 0 || "Add at least one country.";
}

/** Trimmed names, as sent to the backend (it answers with the official spelling). */
export function canonicalCountries(value: string[]): string[] {
  return value.map((c) => c.trim());
}

export function CountryPicker({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (countries: string[]) => void;
  invalid: boolean;
}) {
  const { data: countries = [], isPending, isError } = useCountries();
  const [draft, setDraft] = useState("");

  const isOfficial = (name: string) =>
    countries.some((c) => c.name.toLowerCase() === name.toLowerCase());
  const chosen = new Set(value.map((c) => c.toLowerCase()));
  const options = countries.filter((c) => !chosen.has(c.name.toLowerCase()));
  const full = value.length >= COUNTRIES_MAX;

  function add() {
    if (!draft || full) return;
    onChange([...value, draft]);
    setDraft("");
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <select
          id={id}
          className={NATIVE_SELECT_CLASS}
          value={draft}
          aria-invalid={invalid}
          disabled={isPending || isError || full || options.length === 0}
          onChange={(e) => setDraft(e.target.value)}
        >
          <option value="">
            {isPending
              ? "Loading countries…"
              : isError
                ? "Could not load the country list"
                : options.length === 0
                  ? "All countries added"
                  : "Choose a country"}
          </option>
          {options.map((c) => (
            <option key={c.code} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <Button type="button" variant="outline" onClick={add} disabled={!draft || full}>
          Add
        </Button>
      </div>

      {full && <p className="text-sm text-muted-foreground">You can add at most {COUNTRIES_MAX} countries.</p>}

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Selected countries">
          {value.map((country) => {
            // Older free-text values that aren't official are shown in red until removed
            const unknown = countries.length > 0 && !isOfficial(country);
            return (
              <li key={country} className="flex items-center gap-1">
                <Badge
                  variant={unknown ? "destructive" : "secondary"}
                  title={unknown ? "Not in the official country list. Remove it." : undefined}
                >
                  {country}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${country}`}
                  onClick={() => onChange(value.filter((c) => c !== country))}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

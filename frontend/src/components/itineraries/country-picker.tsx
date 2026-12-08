"use client";
// Country chips used by the Create form and the Details card (ITN-01).
// Only countries from the static ISO list can be added.
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { COUNTRIES, findCountry } from "./countries";
import { COUNTRIES_MAX } from "./limits";

/** react-hook-form rule: at least one country, and every chip must be a real country */
export function validateCountries(value: string[]): true | string {
  if (value.length === 0) return "Add at least one country.";
  const unknown = value.filter((c) => !findCountry(c));
  if (unknown.length > 0) {
    return `Remove ${unknown.join(", ")} and pick ${unknown.length === 1 ? "a country" : "countries"} from the list.`;
  }
  return true;
}

/** Spell every country exactly as in the list before sending it to the backend */
export function canonicalCountries(value: string[]): string[] {
  return value.map((c) => findCountry(c) ?? c);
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
  const listId = useId();
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState<string | null>(null);

  function add() {
    const typed = draft.trim();
    if (!typed) return;
    const name = findCountry(typed);

    if (!name) {
      setHint(`"${typed}" isn't a country. Pick one from the list.`);
      return;
    }
    if (value.some((c) => findCountry(c) === name)) {
      setHint(`${name} is already in the list.`);
      return;
    }
    if (value.length >= COUNTRIES_MAX) {
      setHint(`You can add at most ${COUNTRIES_MAX} countries.`);
      return;
    }
    onChange([...value, name]);
    setDraft("");
    setHint(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id={id}
          list={listId}
          value={draft}
          placeholder="Start typing, e.g. Italy"
          autoComplete="off"
          aria-invalid={invalid}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the country instead of submitting the form
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add}>
          Add
        </Button>
      </div>
      <datalist id={listId}>
        {COUNTRIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Selected countries">
          {value.map((country) => (
            <li key={country} className="flex items-center gap-1">
              {/* Old free-text values that aren't countries are shown in red until removed */}
              <Badge variant={findCountry(country) ? "secondary" : "destructive"}>{country}</Badge>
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
          ))}
        </ul>
      )}
    </div>
  );
}
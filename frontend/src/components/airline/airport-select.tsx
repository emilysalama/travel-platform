"use client";
// GEN-12 / FLT-02 shared airport picker (Member 2, Halla).
// Lists the airports from useAirports() as "CAI — Cairo International Airport, Cairo, Egypt".
// Built on the shadcn Select: with the list open, typing jumps to the airport whose label starts
// with what you type (the IATA code comes first, so typing "LHR" finds Heathrow).
// Works with react-hook-form:
//   <Controller name="departureAirport" control={control} render={({ field, fieldState }) => (
//     <AirportSelect id="departureAirport" value={field.value} onChange={field.onChange}
//       onBlur={field.onBlur} invalid={!!fieldState.error} />
//   )} />
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Airport } from "./reference-types";
import { useAirports } from "./use-reference-data";

export interface AirportSelectProps {
  /** Selected airport's IATA code (e.g. "CAI"), or null when nothing is selected. */
  value: string | null;
  /** Called with the chosen IATA code, or null when the selection is cleared. */
  onChange: (iataCode: string | null) => void;
  onBlur?: () => void;
  /** Pair with <Label htmlFor={id}>. */
  id?: string;
  name?: string;
  /** Defaults to "Select an airport". */
  placeholder?: string;
  /** e.g. airports locked once a flight has a booking (FLT-05). */
  disabled?: boolean;
  /** IATA codes to leave out, e.g. the airport picked at the other end of the flight. */
  excludeCodes?: string[];
  /** Marks the field invalid (aria-invalid), e.g. from react-hook-form's fieldState.error. */
  invalid?: boolean;
  /** id of the element describing the field, e.g. its error message. */
  "aria-describedby"?: string;
}

/** "CAI — Cairo International Airport, Cairo, Egypt" */
export function airportLabel(airport: Airport): string {
  return `${airport.iataCode} — ${airport.name}, ${airport.city}, ${airport.country}`;
}

export function AirportSelect({
  value,
  onChange,
  onBlur,
  id,
  name,
  placeholder = "Select an airport",
  disabled,
  excludeCodes = [],
  invalid,
  "aria-describedby": describedBy,
}: AirportSelectProps) {
  const { data: airports, isPending, isError } = useAirports();
  const options = (airports ?? []).filter(
    (airport) => airport.iataCode === value || !excludeCodes.includes(airport.iataCode),
  );
  const shownPlaceholder = isPending ? "Loading airports…" : isError ? "Couldn't load airports" : placeholder;

  return (
    <Select
      name={name}
      value={value ?? ""}
      onValueChange={(code) => onChange(code || null)}
      onOpenChange={(open) => {
        if (!open) onBlur?.();
      }}
      disabled={disabled || isPending || isError}
    >
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid || undefined} aria-describedby={describedBy}>
        <SelectValue placeholder={shownPlaceholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((airport) => (
          <SelectItem key={airport.iataCode} value={airport.iataCode}>
            {airportLabel(airport)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

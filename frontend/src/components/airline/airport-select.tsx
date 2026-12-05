"use client";
// GEN-12 / FLT-02 shared airport picker (Member 2, Halla; searchable version by Member 1, Emily).
// Lists the airports from useAirports() as "CAI — Cairo International Airport, Cairo, Egypt".
// Searchable combobox (shadcn Popover + Command): click it and type any part of the code, airport
// name, city or country ("lhr", "heathrow", "london", "united kingdom"); arrow keys + Enter pick.
// Works with react-hook-form:
//   <Controller name="departureAirport" control={control} render={({ field, fieldState }) => (
//     <AirportSelect id="departureAirport" value={field.value} onChange={field.onChange}
//       onBlur={field.onBlur} invalid={!!fieldState.error} />
//   )} />
import { useId, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "cn";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { data: airports, isPending, isError } = useAirports();
  const options = (airports ?? []).filter(
    (airport) => airport.iataCode === value || !excludeCodes.includes(airport.iataCode),
  );
  const selected = value ? options.find((airport) => airport.iataCode === value) : undefined;
  const shownPlaceholder = isPending ? "Loading airports…" : isError ? "Couldn't load airports" : placeholder;
  const isDisabled = disabled || isPending || isError;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onBlur?.();
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={isDisabled}
          className={cn(
            "flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-2.5 py-1 text-left text-sm transition-colors outline-none",
            "enabled:hover:border-ring/60 enabled:hover:bg-muted/60 dark:enabled:hover:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_8%)] aria-expanded:border-ring/60",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50",
            "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
            "dark:bg-muted dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
          )}
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected ? airportLabel(selected) : shownPlaceholder}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 opacity-50" aria-hidden />
        </button>
      </PopoverTrigger>
      {name ? <input type="hidden" name={name} value={value ?? ""} /> : null}
      <PopoverContent id={listId} align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command>
          <CommandInput placeholder="Search by code, airport, city or country" />
          <CommandList>
            <CommandEmpty>No airport found.</CommandEmpty>
            {options.map((airport) => (
              <CommandItem
                key={airport.iataCode}
                value={airport.iataCode}
                keywords={[airport.name, airport.city, airport.country]}
                data-checked={airport.iataCode === value}
                onSelect={() => {
                  onChange(airport.iataCode);
                  handleOpenChange(false);
                }}
              >
                <span className="w-9 shrink-0 font-medium">{airport.iataCode}</span>
                <span className="truncate text-muted-foreground">
                  {airport.name}, {airport.city}, {airport.country}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

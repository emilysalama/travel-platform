"use client";
// Currency dropdown for the itinerary forms, from GET /api/currencies (GEN-12).
// `current` is always listed, so the form's default value is selectable before the list loads.
import { forwardRef, type ComponentProps } from "react";

import { useCurrencies } from "@/components/airline/use-reference-data";
import { cn } from "@/lib/utils";

import { NATIVE_SELECT_CLASS } from "./reference-selects";

type CurrencySelectProps = Omit<ComponentProps<"select">, "children"> & { current?: string };

export const CurrencySelect = forwardRef<HTMLSelectElement, CurrencySelectProps>(function CurrencySelect(
  { current, className, ...props },
  ref,
) {
  const { data = [] } = useCurrencies();
  const codes = [...new Set([...data, ...(current ? [current.toUpperCase()] : [])])].sort();
  return (
    <select ref={ref} className={cn(NATIVE_SELECT_CLASS, className)} {...props}>
      <option value="">Currency</option>
      {codes.map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
    </select>
  );
});

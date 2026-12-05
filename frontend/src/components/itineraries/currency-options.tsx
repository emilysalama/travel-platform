"use client";
// Suggestions for currency inputs from Halla's useCurrencies() (GEN-12).
// Empty while that hook is a stub; the input still accepts a typed code.
import { useCurrencies } from "@/components/airline/use-reference-data";

export function CurrencyOptions({ id }: { id: string }) {
  const { data = [] } = useCurrencies();
  return (
    <datalist id={id}>
      {data.map((code) => (
        <option key={code} value={code} />
      ))}
    </datalist>
  );
}
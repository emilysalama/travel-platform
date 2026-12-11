"use client";
// Hotel search form and filters (HTL-11, HTL-12). Everything lives in the URL.
// The backend validates the same rules again (GEN-13).
import { SearchIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

export interface HotelSearchValues {
  destination: string;
  checkIn: string;
  checkOut: string;
  guests: string;
  rooms: string;
  minPrice: string;
  maxPrice: string;
  minRating: string;
  sortBy: string;
  order: string;
}

type Errors = Partial<Record<keyof HotelSearchValues, string>>;
const ANY = "any";

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function validate(v: HotelSearchValues): Errors {
  const e: Errors = {};
  if (!v.destination.trim()) e.destination = "Enter a city or country.";
  else if (v.destination.trim().length < 2) e.destination = "Use at least 2 characters.";
  else if (v.destination.trim().length > 100) e.destination = "Use at most 100 characters.";
  if (!v.checkIn) e.checkIn = "Choose a check-in date.";
  else if (v.checkIn < today()) e.checkIn = "Check-in cannot be in the past.";
  if (!v.checkOut) e.checkOut = "Choose a check-out date.";
  else if (v.checkIn && v.checkOut <= v.checkIn) e.checkOut = "Check-out must be after check-in.";
    if (!Number.isInteger(Number(v.guests)) || Number(v.guests) < 1) e.guests = "At least 1 guest.";
  else if (Number(v.guests) > 40) e.guests = "At most 40 guests.";
  if (!Number.isInteger(Number(v.rooms)) || Number(v.rooms) < 1) e.rooms = "At least 1 room.";
  else if (Number(v.rooms) > 10) e.rooms = "At most 10 rooms."; 
  if (v.minPrice && Number(v.minPrice) < 0) e.minPrice = "Cannot be negative.";
  if (v.maxPrice && Number(v.maxPrice) < 0) e.maxPrice = "Cannot be negative.";
  if (v.minPrice && v.maxPrice && Number(v.minPrice) > Number(v.maxPrice)) e.maxPrice = "Maximum must be at least the minimum.";
  return e;
}

export function HotelSearchForm({ values }: { values: HotelSearchValues }) {
  const router = useRouter();
  const pathname = usePathname();
  const [v, setV] = useState(values);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();
  const set = (key: keyof HotelSearchValues) => (value: string) => setV((s) => ({ ...s, [key]: value }));
  const err = (key: keyof HotelSearchValues) => [errors[key] ? { message: errors[key] } : undefined];

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const found = validate(v);
    setErrors(found);
    if (Object.keys(found).length) return;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(v)) if (value && value !== ANY) params.set(key, value);
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mb-8 space-y-4 rounded-xl border bg-card p-4">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Field data-invalid={!!errors.destination} className="lg:col-span-2">
          <FieldLabel htmlFor="destination">Destination</FieldLabel>
          <Input id="destination" placeholder="City or country" value={v.destination}
            onChange={(e) => set("destination")(e.target.value)} aria-invalid={!!errors.destination} />
          <FieldError errors={err("destination")} />
        </Field>
        <Field data-invalid={!!errors.checkIn}>
          <FieldLabel htmlFor="checkIn">Check-in</FieldLabel>
          <Input id="checkIn" type="date" min={today()} value={v.checkIn}
            onChange={(e) => set("checkIn")(e.target.value)} aria-invalid={!!errors.checkIn} />
          <FieldError errors={err("checkIn")} />
        </Field>
        <Field data-invalid={!!errors.checkOut}>
          <FieldLabel htmlFor="checkOut">Check-out</FieldLabel>
          <Input id="checkOut" type="date" min={v.checkIn || today()} value={v.checkOut}
            onChange={(e) => set("checkOut")(e.target.value)} aria-invalid={!!errors.checkOut} />
          <FieldError errors={err("checkOut")} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field data-invalid={!!errors.guests}>
            <FieldLabel htmlFor="guests">Guests</FieldLabel>
            <Input id="guests" type="number" min={1} max={40} value={v.guests}
              onChange={(e) => set("guests")(e.target.value)} aria-invalid={!!errors.guests} />
            <FieldError errors={err("guests")} />
          </Field>
          <Field data-invalid={!!errors.rooms}>
            <FieldLabel htmlFor="rooms">Rooms</FieldLabel>
            <Input id="rooms" type="number" min={1} max={10} value={v.rooms}
              onChange={(e) => set("rooms")(e.target.value)} aria-invalid={!!errors.rooms} />
            <FieldError errors={err("rooms")} />
          </Field>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Field data-invalid={!!errors.minPrice}>
          <FieldLabel htmlFor="minPrice">Min price / night</FieldLabel>
          <Input id="minPrice" type="number" min={0} value={v.minPrice}
            onChange={(e) => set("minPrice")(e.target.value)} aria-invalid={!!errors.minPrice} />
          <FieldError errors={err("minPrice")} />
        </Field>
        <Field data-invalid={!!errors.maxPrice}>
          <FieldLabel htmlFor="maxPrice">Max price / night</FieldLabel>
          <Input id="maxPrice" type="number" min={0} value={v.maxPrice}
            onChange={(e) => set("maxPrice")(e.target.value)} aria-invalid={!!errors.maxPrice} />
          <FieldError errors={err("maxPrice")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="minRating">Minimum rating</FieldLabel>
          <Select value={v.minRating || ANY} onValueChange={set("minRating")}>
            <SelectTrigger id="minRating" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any rating</SelectItem>
              {[1, 2, 3, 4, 5].map((n) => (
                <SelectItem key={n} value={String(n)}>{n}+ stars</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="sortBy">Sort by</FieldLabel>
          <Select value={v.sortBy || ANY} onValueChange={set("sortBy")}>
            <SelectTrigger id="sortBy" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Default</SelectItem>
              <SelectItem value="price">Price</SelectItem>
              <SelectItem value="rating">Rating</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="order">Order</FieldLabel>
          <Select value={v.order || "asc"} onValueChange={set("order")}>
            <SelectTrigger id="order" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="asc">Low to high</SelectItem>
              <SelectItem value="desc">High to low</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? <Spinner /> : <SearchIcon />}
          Search hotels
        </Button>
        <Button type="button" variant="ghost" onClick={() => startTransition(() => router.push(pathname))}>
          Clear
        </Button>
      </div>
    </form>
  );
}
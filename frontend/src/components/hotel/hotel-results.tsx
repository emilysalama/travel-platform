// Shared list of hotel results (HTL-11). Used by /hotels and by Arwa's /itineraries/[id]/hotels (ITN-25).
import { HotelIcon, StarIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { HotelSearchItem, StayQuery } from "./types";

// TODO: replace with Abdelrahman's money formatter once it is merged
const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export function HotelResults({ hotels, stay }: { hotels: HotelSearchItem[]; stay: StayQuery }) {
  const qs = new URLSearchParams({ ...stay }).toString();
  return (
    <ul className="grid gap-4">
      {hotels.map((h) => (
        <li key={h.id}>
          <Card className="overflow-hidden py-0">
            <CardContent className="flex flex-col gap-4 p-0 sm:flex-row">
              <div className="relative h-44 bg-muted sm:h-auto sm:w-64 sm:shrink-0">
                {h.photos?.[0] ? (
                  <Image src={h.photos[0]} alt={h.name} fill unoptimized sizes="256px" className="object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">
                    <HotelIcon className="size-10" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-1">
                  <h3 className="font-heading text-xl">{h.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {h.city}, {h.country} · {h.starClass}-star
                  </p>
                  {h.averageRating != null ? (
                    <Badge variant="secondary" className="gap-1">
                      <StarIcon className="size-3" />
                      {h.averageRating.toFixed(1)} ({h.ratingCount ?? 0})
                    </Badge>
                  ) : (
                    <Badge variant="outline">No ratings yet</Badge>
                  )}
                </div>
                <div className="flex items-end justify-between gap-3">
                  {h.startingPricePerNight != null && (
                    <p className="text-sm text-muted-foreground">
                      from <span className="text-lg font-medium text-foreground">{money(h.startingPricePerNight)}</span> / night
                    </p>
                  )}
                  <Link
                    href={`/hotels/${h.id}?${qs}`}
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    View rooms
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
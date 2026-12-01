import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * What ItineraryCard needs to render. Build it from either response:
 * - GET /api/itineraries (owner list): pass isPublic, leave author out.
 * - GET /api/itineraries/public/search: pass author, leave isPublic out.
 * The backend currently returns a single `country`; pass `[item.country]`
 * until it returns an array (ITN-01, one or more countries).
 */
export type ItineraryCardData = {
  id: string;
  title: string;
  countries: string[];
  /** ISO date string from the API, e.g. "2026-12-20T00:00:00.000Z" */
  startDate: string;
  dayCount?: number;
  /** Owner views only: shows a Public/Private badge. */
  isPublic?: boolean;
  /** Public views only. */
  author?: { id: string; name: string };
  /** Title of the original itinerary if this one is a clone (ITN-21). */
  clonedFromTitle?: string;
};

export type ItineraryCardProps = {
  itinerary: ItineraryCardData;
  /** Where the card links: "/itineraries/<id>" (owner) or "/explore/itineraries/<id>" (public). */
  href: string;
  /** Optional buttons rendered in the footer, e.g. Edit / Delete on the owner list. */
  actions?: ReactNode;
};

// Fixed locale and UTC so server and client render the same text (no hydration mismatch).
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Placeholder body: final props, simple layout. The full design comes in the My itineraries PR. */
export function ItineraryCard({ itinerary, href, actions }: ItineraryCardProps) {
  const { title, countries, startDate, dayCount, isPublic, author, clonedFromTitle } = itinerary;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Link href={href} className="hover:underline">
            {title}
          </Link>
        </CardTitle>
        <CardDescription>
          {countries.join(", ")} · from {dateFormatter.format(new Date(startDate))}
          {dayCount !== undefined && ` · ${dayCount} ${dayCount === 1 ? "day" : "days"}`}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-wrap items-center gap-2">
        {isPublic !== undefined && (
          <Badge variant={isPublic ? "default" : "secondary"}>
            {isPublic ? "Public" : "Private"}
          </Badge>
        )}
        {author && <span className="text-sm text-muted-foreground">by {author.name}</span>}
        {clonedFromTitle && (
          <span className="text-sm text-muted-foreground">copied from “{clonedFromTitle}”</span>
        )}
      </CardContent>

      {actions && <CardFooter className="gap-2">{actions}</CardFooter>}
    </Card>
  );
}
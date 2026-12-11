// ITN-01: itineraries have one or more countries. Documents created before this
// change only have the legacy single `country`; these helpers hide that difference.

type WithCountries = { countries?: string[] | null; country?: string | null };

/** The itinerary's countries, falling back to the legacy single country. */
export function countriesOf(itinerary: WithCountries): string[] {
  if (Array.isArray(itinerary.countries) && itinerary.countries.length > 0) {
    return itinerary.countries;
  }
  return itinerary.country ? [itinerary.country] : [];
}

/** Response shape: always `countries`, never the legacy `country`. Accepts a document or a lean object. */
export function toItineraryView(itinerary: any): Record<string, any> {
  const plain = typeof itinerary?.toObject === 'function' ? itinerary.toObject() : { ...itinerary };
  const view = { ...plain, countries: countriesOf(plain) };
  delete view.country;
  return view;
}
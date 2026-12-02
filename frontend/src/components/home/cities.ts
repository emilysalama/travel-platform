// City photos in public/images/cities (Unsplash, free to use). Reusable for city banners.
// Riyadh has no photo yet.
export type CityPhoto = { city: string; country: string; src: string; alt: string };

export const CITY_PHOTOS = {
  cairo: { city: "Cairo", country: "Egypt", src: "/images/cities/cairo.jpg", alt: "Lanterns and lamps in a Khan el-Khalili bazaar arch, Cairo" },
  london: { city: "London", country: "United Kingdom", src: "/images/cities/london.jpg", alt: "Big Ben and Westminster Bridge under a cloudy sky" },
  newYork: { city: "New York", country: "United States", src: "/images/cities/new-york.jpg", alt: "Manhattan skyline with the Empire State Building at sunset" },
  dubai: { city: "Dubai", country: "United Arab Emirates", src: "/images/cities/dubai.jpg", alt: "Burj Khalifa and downtown Dubai at dusk" },
  paris: { city: "Paris", country: "France", src: "/images/cities/paris.jpg", alt: "Paris rooftops with the Eiffel Tower behind them" },
  tokyo: { city: "Tokyo", country: "Japan", src: "/images/cities/tokyo.jpg", alt: "Neon-lit street in Shinjuku, Tokyo, at night" },
  frankfurt: { city: "Frankfurt", country: "Germany", src: "/images/cities/frankfurt.jpg", alt: "Frankfurt skyline above the Hauptwache square at dusk" },
} satisfies Record<string, CityPhoto>;

// Where a destination tile leads. Public itinerary search (M6) filters by ?q=.
export const cityHref = (city: string) => `/explore/itineraries?q=${encodeURIComponent(city)}`;

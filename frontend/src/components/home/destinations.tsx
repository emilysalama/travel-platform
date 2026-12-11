// "Where to next" photo mosaic of the seeded cities.
import Image from "next/image";
import Link from "next/link";
import { CITY_PHOTOS, cityHref, type CityPhoto } from "./cities";

// [photo, grid placement on large screens]
const TILES: [CityPhoto, string][] = [
  [CITY_PHOTOS.dubai, "lg:col-span-2 lg:row-span-2"],
  [CITY_PHOTOS.paris, "lg:row-span-2"],
  [CITY_PHOTOS.tokyo, "lg:row-span-2"],
  [CITY_PHOTOS.cairo, ""],
  [CITY_PHOTOS.london, ""],
  [CITY_PHOTOS.newYork, ""],
  // full width on phones so the 7th tile isn't left alone in its row
  [CITY_PHOTOS.frankfurt, "col-span-2 lg:col-span-1"],
];

export function Destinations() {
  return (
    <div className="grid auto-rows-[11rem] grid-cols-2 gap-3 lg:grid-cols-4">
      {TILES.map(([photo, span]) => (
        <Link
          key={photo.src}
          href={cityHref(photo.city)}
          className={`group relative overflow-hidden rounded-2xl bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none ${span}`}
        >
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(min-width: 1024px) 50vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0" />
          <div className="absolute bottom-3 left-4 text-white">
            <p className="font-heading text-2xl leading-tight">{photo.city}</p>
            <p className="text-sm text-white/80">{photo.country}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

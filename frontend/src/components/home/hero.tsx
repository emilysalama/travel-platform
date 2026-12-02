// Home hero: full-width photo that slowly crossfades between cities (CSS only, so the page stays static).
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CITY_PHOTOS } from "./cities";
import styles from "./hero.module.css";

const SLIDES = [CITY_PHOTOS.cairo, CITY_PHOTOS.london, CITY_PHOTOS.newYork, CITY_PHOTOS.dubai];
const SECONDS_PER_SLIDE = 6;

export function Hero() {
  return (
    <section className="px-4 pt-4 sm:px-6 sm:pt-6">
      <div className="relative mx-auto h-[30rem] max-w-7xl overflow-hidden rounded-3xl bg-muted sm:h-[34rem]">
        {SLIDES.map((photo, i) => (
          <div
            key={photo.src}
            className={`${styles.slide} absolute inset-0`}
            // Start the first slide already faded in, the rest one after another.
            style={{ animationDelay: `${i * SECONDS_PER_SLIDE - 1.44}s` }}
          >
            <Image src={photo.src} alt={photo.alt} fill preload={i === 0} loading={i === 0 ? "eager" : "lazy"} sizes="(min-width: 1280px) 1280px, 100vw" className="object-cover" />
            <span className="absolute right-5 bottom-4 text-sm text-white/85 drop-shadow">
              {photo.city}, {photo.country}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent" />

        <div className="relative flex h-full max-w-xl flex-col justify-center px-6 text-white sm:px-12">
          <h1 className="text-5xl leading-[1.02] font-normal sm:text-6xl">Somewhere new, planned properly.</h1>
          <p className="mt-5 max-w-md text-lg text-white/90">
            Flights, hotels and a day-by-day plan for the whole trip, booked from one account.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/flights">Search flights</Link>
            </Button>
            {/* Always on a dark photo, so a fixed light button instead of a theme color */}
            <Button size="lg" variant="secondary" className="bg-white/90 text-neutral-900 hover:bg-white" asChild>
              <Link href="/hotels">Find hotels</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

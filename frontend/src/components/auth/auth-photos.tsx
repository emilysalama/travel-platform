"use client";
// Photo column of the auth pages: starts at a random city on every visit, then keeps
// crossfading through the others (CSS only). The random start is picked after mount,
// so the static HTML stays the same for everyone; the column fades in once it's chosen.
import Image from "next/image";
import { useEffect, useState } from "react";
import { CITY_PHOTOS } from "@/components/home/cities";
import styles from "./auth-photos.module.css";

const SLIDES = Object.values(CITY_PHOTOS);
const SECONDS_PER_SLIDE = 6;
// Fade-in part of a slide (3.57% of the 42s loop): a negative delay this size starts it fully visible
const FADE_SECONDS = 1.5;

export function AuthPhotos() {
  const [start, setStart] = useState<number | null>(null);

  useEffect(() => {
    // Picked on the next frame (client only); a new pick on every visit to the page
    const frame = requestAnimationFrame(() => setStart(Math.floor(Math.random() * SLIDES.length)));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className={`absolute inset-0 transition-opacity duration-700 ${start === null ? "opacity-0" : "opacity-100"}`}
    >
      {SLIDES.map((photo, i) => {
        const position = (i - (start ?? 0) + SLIDES.length) % SLIDES.length;
        return (
          <div
            key={photo.src}
            className={`${styles.slide} ${position === 0 ? styles.current : ""} absolute inset-0`}
            style={{ animationDelay: `${position * SECONDS_PER_SLIDE - FADE_SECONDS}s` }}
          >
            <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 560px, 0px" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0 to-black/0" />
            <p className="absolute bottom-5 left-6 font-heading text-2xl text-white">
              {photo.city}, {photo.country}
            </p>
          </div>
        );
      })}
    </div>
  );
}

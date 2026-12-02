// Two-column layout for the login and register pages: a city photo beside the form.
// The photo column is hidden on small screens.
import Image from "next/image";
import type { CityPhoto } from "@/components/home/cities";

export function AuthShell({
  photo,
  title,
  description,
  children,
}: {
  photo: CityPhoto;
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-14">
      <div className="relative hidden min-h-[36rem] overflow-hidden rounded-3xl bg-muted lg:block">
        <Image src={photo.src} alt={photo.alt} fill preload loading="eager" sizes="(min-width: 1024px) 560px, 0px" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0 to-black/0" />
        <p className="absolute bottom-5 left-6 font-heading text-2xl text-white">
          {photo.city}, {photo.country}
        </p>
      </div>
      <div className="flex flex-col justify-center lg:px-8">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-4xl font-medium">{title}</h1>
          <p className="mt-2 mb-8 text-muted-foreground">{description}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

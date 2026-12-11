// Home page: static (no data, photos from /public), so it is prerendered at build time.
import Link from "next/link";
import { BedDoubleIcon, MapIcon, NotebookPenIcon, PlaneIcon } from "lucide-react";
import { PageContainer } from "@/components/common/page";
import { Destinations } from "@/components/home/destinations";
import { Hero } from "@/components/home/hero";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const FEATURES = [
  { href: "/flights", icon: PlaneIcon, title: "Flights", text: "Search one-way and round-trip flights and book in a few steps." },
  { href: "/hotels", icon: BedDoubleIcon, title: "Hotels", text: "Find hotels with free rooms for your dates and book several rooms at once." },
  { href: "/explore/itineraries", icon: MapIcon, title: "Itineraries", text: "Plan your trip day by day with a budget, or copy a public itinerary." },
  { href: "/blog", icon: NotebookPenIcon, title: "Blog", text: "Read travel stories from other travellers and share your own." },
];

export default function Home() {
  return (
    <>
      <Hero />
      <PageContainer className="py-14">
        <section>
          <h2 className="mb-5 text-3xl font-medium">Where to next</h2>
          <Destinations />
        </section>
      </PageContainer>
      {/* Full-width sand band to break up the page */}
      <section className="bg-sand dark:bg-secondary">
        <PageContainer className="py-12">
          <h2 className="mb-5 text-3xl font-medium">Everything for the trip</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ href, icon: Icon, title, text }) => (
              <Link key={href} href={href} className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <Card className="h-full transition-colors hover:ring-primary/40">
                  <CardHeader>
                    <span className="mb-2 flex size-10 items-center justify-center rounded-full bg-sand text-sand-foreground">
                      <Icon className="size-5" />
                    </span>
                    <CardTitle className="text-lg">{title}</CardTitle>
                    <CardDescription>{text}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </PageContainer>
      </section>
    </>
  );
}

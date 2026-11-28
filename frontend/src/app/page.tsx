// Home page: static (no data), so it is prerendered at build time.
import Link from "next/link";
import { BedDoubleIcon, MapIcon, NotebookPenIcon, PlaneIcon } from "lucide-react";
import { PageContainer } from "@/components/common/page";
import { Button } from "@/components/ui/button";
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
      <section className="border-b bg-muted/40">
        <PageContainer className="py-16 text-center sm:py-24">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Plan, book and share your trips</h1>
          <p className="mx-auto mt-4 max-w-2xl text-muted-foreground sm:text-lg">
            Flights, hotels, day-by-day itineraries with budgets, and a travel community, all in one place.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/flights">Search flights</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/hotels">Find hotels</Link>
            </Button>
          </div>
        </PageContainer>
      </section>
      <PageContainer>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
              <Card className="h-full transition-colors hover:border-primary">
                <CardHeader>
                  <Icon className="mb-2 size-6 text-primary" />
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>{text}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </PageContainer>
    </>
  );
}

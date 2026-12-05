"use client";
// Tabs of the per-flight manage page (Member 2, Halla). The panels are rendered on the server and
// passed in; this only switches between them and keeps the choice in ?tab= (no server round trip).
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface FlightTab {
  value: string;
  label: string;
  content: React.ReactNode;
}

export function FlightTabs({ tabs, defaultTab }: { tabs: FlightTab[]; defaultTab: string }) {
  function remember(value: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    if (value !== "bookings") url.searchParams.delete("page");
    window.history.replaceState(null, "", url);
  }

  return (
    <Tabs defaultValue={defaultTab} onValueChange={remember} className="gap-6">
      <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value}>
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}

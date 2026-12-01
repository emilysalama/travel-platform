// Date formatting for itinerary pages. Fixed locale and UTC so the server and
// the browser render the same text (dates are stored as UTC midnight).
const short = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const withWeekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(iso: string, weekday = false): string {
  return (weekday ? withWeekday : short).format(new Date(iso));
}
const DAY_MS = 24 * 60 * 60 * 1000;

// Dates are derived, never stored: date = startDate + (dayNumber - 1) days (ITN-05, 07, 08)
export const addDays = (start: Date, n: number) => new Date(start.getTime() + n * DAY_MS);

// Groups CONSECUTIVE days in the same city
export function groupCities(days: { city: string; dayNumber: number }[]) {
  const groups: { city: string; fromDay: number; toDay: number; dayCount: number }[] = [];
  for (const d of days) {
    const last = groups[groups.length - 1];
    if (last && last.city.toLowerCase() === d.city.toLowerCase()) {
      last.toDay = d.dayNumber;
      last.dayCount++;
    } else {
      groups.push({ city: d.city, fromDay: d.dayNumber, toDay: d.dayNumber, dayCount: 1 });
    }
  }
  return groups;
}
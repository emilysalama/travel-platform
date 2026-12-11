// Read-only view of an itinerary's days and city route.
// No hooks or fetching, so both the private page and the editor can use it.
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { formatDate } from "./format";
import { formatMoney } from "./money";
import type { Activity, CityGroup, DayView } from "./types";

/** "Cairo · days 1–2 → Dubai · day 3 → London · day 4" */
export function CityRoute({ groups }: { groups: CityGroup[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {groups.map((g, i) => (
        <span key={`${g.city}-${g.fromDay}`} className="flex items-center gap-2">
          {i > 0 && (
            <span aria-hidden className="text-muted-foreground">
              →
            </span>
          )}
          <Badge variant="secondary">
            {g.city} · {g.dayCount === 1 ? `day ${g.fromDay}` : `days ${g.fromDay}–${g.toDay}`}
          </Badge>
        </span>
      ))}
    </div>
  );
}

export function ItineraryDays({ days }: { days: DayView[] }) {
  return (
    <ol className="space-y-4">
      {days.map((day) => (
        <li key={day._id} className="print:break-inside-avoid">
          <Card className="print:shadow-none">
            <CardHeader>
              <CardTitle>
                Day {day.dayNumber} · {day.city}
              </CardTitle>
              <CardDescription>{formatDate(day.date, true)}</CardDescription>
              {day.notes && <p className="whitespace-pre-line text-sm text-muted-foreground">{day.notes}</p>}
            </CardHeader>
            <CardContent>
              {day.activities.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activities planned.</p>
              ) : (
                <ul className="space-y-4">
                  {day.activities.map((activity) => (
                    <ActivityItem key={activity._id} activity={activity} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </li>
      ))}
    </ol>
  );
}

function ActivityItem({ activity }: { activity: Activity }) {
  const { title, description, startTime, endTime, images, cost, currency } = activity;
  const time = startTime ? (endTime ? `${startTime}–${endTime}` : startTime) : null;

  return (
    <li className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        {time && <span className="text-sm tabular-nums text-muted-foreground">{time}</span>}
        <span className="font-medium">{title}</span>
        {cost != null && currency && (
          <span className="text-sm tabular-nums text-muted-foreground">· {formatMoney(cost, currency)}</span>
        )}
      </div>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded images are served by the backend through /api
            <img
              key={src}
              src={src}
              alt={title}
              loading="lazy"
              className="size-24 rounded-md object-cover"
            />
          ))}
        </div>
      )}
    </li>
  );
}
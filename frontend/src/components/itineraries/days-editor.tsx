"use client";
// Editor for an itinerary's days: add (one or several), change city and notes, reorder, delete (ITN-05, 07, 08).
// Cities come from the official list (GEN-12).
// After every change the server page is refreshed, so dates and city groups always come from the backend.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import { applyApiErrors } from "@/lib/api/form";

import { formatDate } from "./format";
import { DAYS_AT_ONCE_MAX } from "./limits";
import { CitySelect } from "./reference-selects";
import type { DayView } from "./types";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Backend limit for a day's notes (ITN-05). */
const DAY_NOTES_MAX = 1000;

export function DaysEditor({
  itineraryId,
  days,
  countries,
}: {
  itineraryId: string;
  days: DayView[];
  /** The itinerary's countries; their cities are listed first */
  countries: string[];
}) {
  const router = useRouter();
  const [moving, setMoving] = useState(false);

  async function move(index: number, direction: -1 | 1) {
    const dayIds = days.map((d) => d._id);
    const target = index + direction;
    [dayIds[index], dayIds[target]] = [dayIds[target], dayIds[index]];

    setMoving(true);
    try {
      // The backend needs every day id in the new order.
      await apiFetch(`/itineraries/${itineraryId}/days/reorder`, {
        method: "PATCH",
        body: { dayIds },
      });
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not reorder the days."));
    } finally {
      setMoving(false);
    }
  }

  return (
    <div className="space-y-6">
      <AddDayForm itineraryId={itineraryId} dayCount={days.length} countries={countries} />

      {days.length === 0 ? (
        <p className="text-sm text-muted-foreground">No days yet. Add the first one above.</p>
      ) : (
        <ol className="space-y-3">
          {days.map((day, index) => (
            <DayRow
              key={day._id}
              itineraryId={itineraryId}
              day={day}
              countries={countries}
              canMoveUp={index > 0}
              canMoveDown={index < days.length - 1}
              moving={moving}
              onMove={(direction) => move(index, direction)}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

type AddDayValues = { city: string; count: string; position: string; notes: string };

function AddDayForm({
  itineraryId,
  dayCount,
  countries,
}: {
  itineraryId: string;
  dayCount: number;
  countries: string[];
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddDayValues>({ defaultValues: { city: "", count: "1", position: "", notes: "" } });

  const maxPosition = dayCount + 1;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const city = values.city.trim();
    const count = Number(values.count);
    const start = values.position === "" ? null : Number(values.position);
    const notes = values.notes.trim();
    let added = 0;

    try {
      // One request per day, in order; with a position each next day goes right after the previous one
      for (let i = 0; i < count; i++) {
        setProgress(count > 1 ? `Adding ${i + 1} of ${count}…` : "Adding…");
        await apiFetch(`/itineraries/${itineraryId}/days`, {
          method: "POST",
          body: {
            city,
            ...(start === null ? {} : { position: start + i }),
            ...(notes ? { notes } : {}),
          },
        });
        added++;
      }
      toast.success(count === 1 ? `Added ${city}` : `Added ${count} days in ${city}`);
      reset();
    } catch (error) {
      if (added === 0) {
        setFormError(applyApiErrors(error, setError));
      } else {
        setFormError(
          `Added ${added} of ${count} days, then it stopped: ${errorMessage(error, "something went wrong.")}`,
        );
      }
    } finally {
      setProgress(null);
      // Refresh once at the end, also when only some days were added
      if (added > 0) router.refresh();
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormAlert message={formError} />
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem_10rem_auto] sm:items-start">
        <Field data-invalid={!!errors.city}>
          <FieldLabel htmlFor="day-city">City</FieldLabel>
          <CitySelect
            id="day-city"
            countries={countries}
            aria-invalid={!!errors.city}
            {...register("city", {
              validate: (v) => v.trim() !== "" || "Choose a city.",
            })}
          />
          <FieldError errors={[errors.city]} />
        </Field>

        <Field data-invalid={!!errors.count}>
          <FieldLabel htmlFor="day-count">Number of days</FieldLabel>
          <Input
            id="day-count"
            type="number"
            min={1}
            max={DAYS_AT_ONCE_MAX}
            aria-invalid={!!errors.count}
            {...register("count", {
              validate: (v) => {
                const n = Number(v);
                return (
                  (v !== "" && Number.isInteger(n) && n >= 1 && n <= DAYS_AT_ONCE_MAX) ||
                  `Between 1 and ${DAYS_AT_ONCE_MAX}.`
                );
              },
            })}
          />
          <FieldError errors={[errors.count]} />
        </Field>

        <Field data-invalid={!!errors.position}>
          <FieldLabel htmlFor="day-position">Position</FieldLabel>
          <Input
            id="day-position"
            type="number"
            min={1}
            max={maxPosition}
            placeholder={String(maxPosition)}
            aria-invalid={!!errors.position}
            {...register("position", {
              validate: (v) => {
                if (v === "") return true;
                const n = Number(v);
                return (Number.isInteger(n) && n >= 1 && n <= maxPosition) || `Between 1 and ${maxPosition}.`;
              },
            })}
          />
          <FieldDescription>Empty = at the end</FieldDescription>
          <FieldError errors={[errors.position]} />
        </Field>

        <Button type="submit" disabled={isSubmitting} className="sm:mt-6">
          {isSubmitting ? (progress ?? "Adding…") : "Add day"}
        </Button>
      </div>

      <Field data-invalid={!!errors.notes}>
        <FieldLabel htmlFor="day-notes">Notes (optional)</FieldLabel>
        <Textarea
          id="day-notes"
          rows={2}
          placeholder="e.g. Arrive early, check in at 14:00"
          aria-invalid={!!errors.notes}
          {...register("notes", {
            maxLength: { value: DAY_NOTES_MAX, message: `At most ${DAY_NOTES_MAX} characters.` },
          })}
        />
        <FieldDescription>Added to every new day.</FieldDescription>
        <FieldError errors={[errors.notes]} />
      </Field>
    </form>
  );
}

function DayRow({
  itineraryId,
  day,
  countries,
  canMoveUp,
  canMoveDown,
  moving,
  onMove,
}: {
  itineraryId: string;
  day: DayView;
  countries: string[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  moving: boolean;
  onMove: (direction: -1 | 1) => void;
}) {
  const router = useRouter();
  const savedNotes = day.notes ?? "";
  const [city, setCity] = useState(day.city);
  const [notes, setNotes] = useState(savedNotes);
  const [saving, setSaving] = useState(false);

  const cityChanged = city !== "" && city !== day.city;
  const notesChanged = notes.trim() !== savedNotes.trim();
  const tooLong = notes.length > DAY_NOTES_MAX;
  const changed = (cityChanged || notesChanged) && !tooLong;
  const activityCount = day.activities.length;

  async function save() {
    setSaving(true);
    try {
      await apiFetch(`/itineraries/${itineraryId}/days/${day._id}`, {
        method: "PATCH",
        // An empty string clears the notes
        body: {
          ...(cityChanged ? { city } : {}),
          ...(notesChanged ? { notes: notes.trim() } : {}),
        },
      });
      toast.success(cityChanged ? `Day ${day.dayNumber} is now ${city}` : `Notes for day ${day.dayNumber} saved`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the day."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <li>
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="sm:w-40">
            <p className="font-medium">Day {day.dayNumber}</p>
            <p className="text-sm text-muted-foreground">{formatDate(day.date, true)}</p>
          </div>

          <form
            className="flex flex-1 flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (changed) void save();
            }}
          >
            <CitySelect
              aria-label={`City for day ${day.dayNumber}`}
              countries={countries}
              current={day.city}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Textarea
              aria-label={`Notes for day ${day.dayNumber}`}
              aria-invalid={tooLong}
              rows={2}
              placeholder="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            {tooLong && (
              <p className="text-sm text-destructive">At most {DAY_NOTES_MAX} characters.</p>
            )}
            <div>
              <Button type="submit" variant="outline" size="sm" disabled={!changed || saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!canMoveUp || moving}
              onClick={() => onMove(-1)}
              aria-label={`Move day ${day.dayNumber} up`}
            >
              Up
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!canMoveDown || moving}
              onClick={() => onMove(1)}
              aria-label={`Move day ${day.dayNumber} down`}
            >
              Down
            </Button>
            <ConfirmDialog
              trigger={
                <Button variant="destructive" size="sm">
                  Delete
                </Button>
              }
              title={`Delete day ${day.dayNumber} (${day.city})?`}
              description={
                activityCount > 0
                  ? `Its ${activityCount} ${activityCount === 1 ? "activity" : "activities"} and budget entries will be deleted too. The days after it move up one day.`
                  : "Its budget entries will be deleted too. The days after it move up one day."
              }
              confirmLabel="Delete day"
              destructive
              onConfirm={async () => {
                await apiFetch(`/itineraries/${itineraryId}/days/${day._id}`, { method: "DELETE" });
                toast.success(`Deleted day ${day.dayNumber}`);
                router.refresh();
              }}
            />
          </div>
        </CardContent>
      </Card>
    </li>
  );
}
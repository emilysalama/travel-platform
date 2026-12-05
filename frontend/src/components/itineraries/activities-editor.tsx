"use client";
// Editor for each day's activities (ITN-10) and their images (ITN-12).
// After each change the server page is refreshed, so the list always matches the backend.
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ImageUploader } from "@/components/blog/image-uploader";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import { applyApiErrors } from "@/lib/api/form";

import { formatDate } from "./format";
import type { Activity, DayView } from "./types";

/** Backend limit per activity (ITN-12). */
export const MAX_ACTIVITY_IMAGES = 5;

type ActivityValues = { title: string; startTime: string; endTime: string; description: string };

const emptyValues: ActivityValues = { title: "", startTime: "", endTime: "", description: "" };

/**
 * Request body. Empty optional fields are left out when creating (POST).
 * When editing (PATCH), pass { clear: true } so they are sent as null:
 * leaving them out would keep the old values on the backend.
 */
function toBody(values: ActivityValues, { clear = false }: { clear?: boolean } = {}) {
  const body: Record<string, string | null> = { title: values.title.trim() };
  const optional = {
    startTime: values.startTime,
    endTime: values.endTime,
    description: values.description.trim(),
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value) body[key] = value;
    else if (clear) body[key] = null;
  }
  return body;
}

export function ActivitiesEditor({ itineraryId, days }: { itineraryId: string; days: DayView[] }) {
  if (days.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a day first, then plan its activities.</p>;
  }

  return (
    <ol className="space-y-4">
      {days.map((day) => (
        <li key={day._id}>
          <DayActivities itineraryId={itineraryId} day={day} />
        </li>
      ))}
    </ol>
  );
}

function DayActivities({ itineraryId, day }: { itineraryId: string; day: DayView }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Day {day.dayNumber} · {day.city}
        </CardTitle>
        <CardDescription>{formatDate(day.date, true)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {day.activities.length === 0 && !adding && (
          <p className="text-sm text-muted-foreground">No activities planned.</p>
        )}

        {day.activities.length > 0 && (
          <ul className="space-y-6">
            {day.activities.map((activity) => (
              <ActivityRow key={activity._id} activity={activity} />
            ))}
          </ul>
        )}

        {adding ? (
          <ActivityForm
            submitLabel="Add activity"
            defaultValues={emptyValues}
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              await apiFetch(`/itineraries/${itineraryId}/days/${day._id}/activities`, {
                method: "POST",
                body: toBody(values),
              });
              toast.success(`Added "${values.title.trim()}"`);
              setAdding(false);
              router.refresh();
            }}
          />
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            Add activity
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function ActivityRow({ activity }: { activity: Activity }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const time = activity.startTime
    ? activity.endTime
      ? `${activity.startTime}–${activity.endTime}`
      : activity.startTime
    : null;

  if (editing) {
    return (
      <li>
        <ActivityForm
          submitLabel="Save changes"
          defaultValues={{
            title: activity.title,
            startTime: activity.startTime ?? "",
            endTime: activity.endTime ?? "",
            description: activity.description ?? "",
          }}
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            // { clear: true }: emptied fields are sent as null so the backend removes them
            await apiFetch(`/activities/${activity._id}`, {
              method: "PATCH",
              body: toBody(values, { clear: true }),
            });
            toast.success("Activity updated");
            setEditing(false);
            router.refresh();
          }}
        />
      </li>
    );
  }

  return (
    <li className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            {time && <span className="text-sm tabular-nums text-muted-foreground">{time}</span>}
            <span className="font-medium">{activity.title}</span>
          </div>
          {activity.description && (
            <p className="text-sm text-muted-foreground">{activity.description}</p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="destructive" size="sm">
                Delete
              </Button>
            }
            title={`Delete "${activity.title}"?`}
            description="This activity and its images will be removed from the day. This can't be undone."
            confirmLabel="Delete activity"
            destructive
            onConfirm={async () => {
              await apiFetch(`/activities/${activity._id}`, { method: "DELETE" });
              toast.success("Activity deleted");
              router.refresh();
            }}
          />
        </div>
      </div>

      <ActivityImages activity={activity} />
    </li>
  );
}

/** Thumbnails with Remove, and Sara's uploader for new images (ITN-12). */
function ActivityImages({ activity }: { activity: Activity }) {
  const router = useRouter();
  const [showUploader, setShowUploader] = useState(false);
  const remaining = MAX_ACTIVITY_IMAGES - activity.images.length;

  return (
    <div className="space-y-3">
      {activity.images.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {activity.images.map((src) => {
            // The backend identifies an image by its filename (last part of the URL)
            const filename = src.split("/").pop() ?? "";
            return (
              <li key={src} className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded images are served by the backend through /api */}
                <img
                  src={src}
                  alt={activity.title}
                  loading="lazy"
                  className="size-24 rounded-md object-cover"
                />
                <ConfirmDialog
                  trigger={
                    <Button variant="outline" size="sm">
                      Remove
                    </Button>
                  }
                  title="Remove this image?"
                  description={`It will be removed from "${activity.title}".`}
                  confirmLabel="Remove image"
                  destructive
                  onConfirm={async () => {
                    await apiFetch(`/activities/${activity._id}/images/${encodeURIComponent(filename)}`, {
                      method: "DELETE",
                    });
                    toast.success("Image removed");
                    router.refresh();
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}

      {remaining <= 0 ? (
        <p className="text-sm text-muted-foreground">
          Maximum of {MAX_ACTIVITY_IMAGES} images reached. Remove one to add another.
        </p>
      ) : showUploader ? (
        <div className="space-y-2">
          <ImageUploader
            context="activity"
            maxFiles={remaining}
            onUploaded={async (imageUrls) => {
              // If this throws, the uploader shows the error.
              await apiFetch(`/activities/${activity._id}/images`, {
                method: "POST",
                body: { imageUrls },
              });
              toast.success(imageUrls.length === 1 ? "Image added" : `${imageUrls.length} images added`);
              setShowUploader(false);
              router.refresh();
            }}
          />
          <Button variant="outline" size="sm" onClick={() => setShowUploader(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setShowUploader(true)}>
          Add images ({activity.images.length}/{MAX_ACTIVITY_IMAGES})
        </Button>
      )}
    </div>
  );
}

function ActivityForm({
  defaultValues,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  defaultValues: ActivityValues;
  submitLabel: string;
  onSubmit: (values: ActivityValues) => Promise<void>;
  onCancel: () => void;
}) {
  // Unique per form, so labels match their own inputs even when several forms are open.
  const uid = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ActivityValues>({ defaultValues });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormAlert message={formError} />

      <Field data-invalid={!!errors.title}>
        <FieldLabel htmlFor={`${uid}-title`}>Title</FieldLabel>
        <Input
          id={`${uid}-title`}
          placeholder="e.g. Colosseum tour"
          aria-invalid={!!errors.title}
          {...register("title", {
            validate: (v) => v.trim() !== "" || "Enter a title.",
          })}
        />
        <FieldError errors={[errors.title]} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!errors.startTime}>
          <FieldLabel htmlFor={`${uid}-start`}>Start time (optional)</FieldLabel>
          <Input id={`${uid}-start`} type="time" aria-invalid={!!errors.startTime} {...register("startTime")} />
          <FieldError errors={[errors.startTime]} />
        </Field>

        <Field data-invalid={!!errors.endTime}>
          <FieldLabel htmlFor={`${uid}-end`}>End time (optional)</FieldLabel>
          <Input
            id={`${uid}-end`}
            type="time"
            aria-invalid={!!errors.endTime}
            {...register("endTime", {
              // Same rule as the backend: end must be after start ("HH:mm" compares correctly as text)
              validate: (end) => {
                const start = getValues("startTime");
                return !start || !end || end > start || "End time must be after the start time.";
              },
            })}
          />
          <FieldError errors={[errors.endTime]} />
        </Field>
      </div>

      <Field data-invalid={!!errors.description}>
        <FieldLabel htmlFor={`${uid}-description`}>Description (optional)</FieldLabel>
        <Textarea
          id={`${uid}-description`}
          rows={3}
          aria-invalid={!!errors.description}
          {...register("description")}
        />
        <FieldError errors={[errors.description]} />
      </Field>

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
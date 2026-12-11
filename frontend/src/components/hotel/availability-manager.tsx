
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useState,
} from "react";

import { apiFetch } from "@/lib/api";

import { RoomStatusOverview } from "./room-status-overview";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import {
  ErrorState,
  FormAlert,
} from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AvailabilityStatus = "Available" | "Blocked";

interface AvailabilityRange {
  _id: string;
  roomId: string;
  startDate: string;
  endDate: string;
  status: AvailabilityStatus;
}

interface RoomReservation {
  status: string;
  checkIn: string;
  checkOut: string;
}

interface RoomAvailability {
  roomId: string;
  roomName: string;
  isActive: boolean;
  availabilityRanges: AvailabilityRange[];
  reservations: RoomReservation[];
}

interface AvailabilityValues {
  startDate: string;
  endDate: string;
  status: AvailabilityStatus;
}

interface DateWindow {
  start: string;
  end: string;
}

interface AvailabilityManagerProps {
  hotelId: string;
}

const RANGE_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Range dates are UTC midnights: show them in UTC so the day never shifts ("16 Dec 2026").
function dateOnly(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : RANGE_DATE.format(date);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

function initialWindow(): DateWindow {
  const start = new Date();
  const end = new Date(start);

  end.setUTCDate(end.getUTCDate() + 30);

  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function emptyValues(
  window: DateWindow,
): AvailabilityValues {
  return {
    startDate: window.start,
    endDate: window.end,
    status: "Available",
  };
}

function AvailabilityForm({
  initialValues,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialValues: AvailabilityValues;
  submitLabel: string;
  onSubmit: (values: AvailabilityValues) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const formId = useId();

  const startDateId = `${formId}-start-date`;
  const endDateId = `${formId}-end-date`;
  const statusId = `${formId}-status`;

  const [values, setValues] =
    useState<AvailabilityValues>(initialValues);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function updateValue<K extends keyof AvailabilityValues>(
    key: K,
    value: AvailabilityValues[K],
  ) {
    setValues((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  async function submit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setError("");

    if (!values.startDate || !values.endDate) {
      setError("Both dates are required.");
      return;
    }

    if (values.startDate >= values.endDate) {
      setError("End date must be later than start date.");
      return;
    }

    setBusy(true);

    try {
      const saved = await onSubmit(values);

      if (saved && !onCancel) {
        setValues(initialValues);
      }
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4"
    >
      <FormAlert message={error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor={startDateId}>
            Start date
          </Label>

          <Input
            id={startDateId}
            type="date"
            required
            value={values.startDate}
            onChange={(event) =>
              updateValue(
                "startDate",
                event.target.value,
              )
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={endDateId}>
            End date (exclusive)
          </Label>

          <Input
            id={endDateId}
            type="date"
            required
            value={values.endDate}
            min={values.startDate}
            onChange={(event) =>
              updateValue(
                "endDate",
                event.target.value,
              )
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={statusId}>
            Status
          </Label>

          <select
            id={statusId}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={values.status}
            onChange={(event) =>
              updateValue(
                "status",
                event.target.value as AvailabilityStatus,
              )
            }
          >
            <option value="Available">
              Available
            </option>
            <option value="Blocked">
              Blocked
            </option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={busy}
        >
          {busy ? "Saving..." : submitLabel}
        </Button>

        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

export function AvailabilityManager({
  hotelId,
}: AvailabilityManagerProps) {
  const [draftWindow, setDraftWindow] =
    useState<DateWindow>(initialWindow);

  const [window, setWindow] =
    useState<DateWindow>(initialWindow);

  const [rooms, setRooms] =
    useState<RoomAvailability[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [filterError, setFilterError] = useState("");

  const [editingId, setEditingId] =
    useState<string | null>(null);

  const [deletingId, setDeletingId] =
    useState<string | null>(null);

  // HTL-08: bumped after every reload so the room status overview refreshes too
  const [statusVersion, setStatusVersion] = useState(0);

  const loadAvailability = useCallback(async () => {
    const query = new URLSearchParams({
      start: window.start,
      end: window.end,
    });

    const result = await apiFetch<RoomAvailability[]>(
      `/hotels/${hotelId}/availability?${query.toString()}`,
    );

    if (!Array.isArray(result)) {
      throw new Error(
        "Unexpected availability response from server.",
      );
    }

    setRooms(result);
    setLoadError("");
    setStatusVersion((v) => v + 1);
  }, [hotelId, window.start, window.end]);

  useEffect(() => {
    let active = true;

    const query = new URLSearchParams({
      start: window.start,
      end: window.end,
    });

    void apiFetch<RoomAvailability[]>(
      `/hotels/${hotelId}/availability?${query.toString()}`,
    )
      .then((result) => {
        if (!active) {
          return;
        }

        if (!Array.isArray(result)) {
          throw new Error(
            "Unexpected availability response.",
          );
        }

        setRooms(result);
        setLoadError("");
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            getErrorMessage(error),
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [hotelId, window.start, window.end]);

  function applyWindow() {
    setFilterError("");

    if (!draftWindow.start || !draftWindow.end) {
      setFilterError(
        "Select a start and end date.",
      );
      return;
    }

    if (draftWindow.start >= draftWindow.end) {
      setFilterError(
        "End date must be later than start date.",
      );
      return;
    }

    setEditingId(null);

    if (
      draftWindow.start === window.start &&
      draftWindow.end === window.end
    ) {
      void loadAvailability().catch(
        (error: unknown) => {
          setLoadError(
            getErrorMessage(error),
          );
        },
      );
      return;
    }

    setLoading(true);
    setRooms([]);
    setWindow({ ...draftWindow });
  }

  async function createRange(
    roomId: string,
    values: AvailabilityValues,
  ): Promise<boolean> {
    setActionError("");
    setSuccess("");

    try {
      await apiFetch(
        `/hotels/${hotelId}/rooms/${roomId}/availability`,
        {
          method: "POST",
          body: values,
        },
      );

      await loadAvailability();

      setSuccess(
        "Availability range created successfully.",
      );

      return true;
    } catch (error) {
      setActionError(
        getErrorMessage(error),
      );
      return false;
    }
  }

  async function updateRange(
    roomId: string,
    rangeId: string,
    values: AvailabilityValues,
  ): Promise<boolean> {
    setActionError("");
    setSuccess("");

    try {
      await apiFetch(
        `/hotels/${hotelId}/rooms/${roomId}/availability/${rangeId}`,
        {
          method: "PATCH",
          body: values,
        },
      );

      await loadAvailability();
      setEditingId(null);

      setSuccess(
        "Availability range updated successfully.",
      );

      return true;
    } catch (error) {
      setActionError(
        getErrorMessage(error),
      );
      return false;
    }
  }

  async function deleteRange(
    roomId: string,
    rangeId: string,
  ) {
    setActionError("");
    setSuccess("");
    setDeletingId(rangeId);

    try {
      await apiFetch(
        `/hotels/${hotelId}/rooms/${roomId}/availability/${rangeId}`,
        {
          method: "DELETE",
        },
      );

      await loadAvailability();
      setEditingId(null);

      setSuccess(
        "Availability range deleted successfully.",
      );
    } catch (error) {
      setActionError(
        getErrorMessage(error),
      );
      throw error;
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>
            Choose dates
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Choose a date range to view room
            availability and overlapping reservations.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="view-start">
                From
              </Label>

              <Input
                id="view-start"
                type="date"
                value={draftWindow.start}
                onChange={(event) =>
                  setDraftWindow(
                    (previous) => ({
                      ...previous,
                      start:
                        event.target.value,
                    }),
                  )
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="view-end">
                To (exclusive)
              </Label>

              <Input
                id="view-end"
                type="date"
                value={draftWindow.end}
                onChange={(event) =>
                  setDraftWindow(
                    (previous) => ({
                      ...previous,
                      end:
                        event.target.value,
                    }),
                  )
                }
              />
            </div>
          </div>

          <FormAlert message={filterError} />

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={applyWindow}
            >
              Apply dates
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLoadError("");

                void loadAvailability().catch(
                  (error: unknown) => {
                    setLoadError(
                      getErrorMessage(error),
                    );
                  },
                );
              }}
            >
              Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      <RoomStatusOverview
        hotelId={hotelId}
        start={window.start}
        end={window.end}
        version={statusVersion}
      />

      {loadError && (
        <ErrorState
          title="Unable to load availability"
          error={new Error(loadError)}
          onRetry={() => {
            void loadAvailability().catch(
              (error: unknown) => {
                setLoadError(
                  getErrorMessage(error),
                );
              },
            );
          }}
        />
      )}

      <FormAlert message={actionError} />

      {success && (
        <p
          role="status"
          className="rounded-md border bg-muted p-3 text-sm"
        >
          {success}
        </p>
      )}

      {loading ? (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          Loading room availability...
        </p>
      ) : rooms.length === 0 ? (
        <EmptyState
          title="No active rooms found"
          description="Your hotel has no active rooms to display. Add or reactivate rooms before managing availability."
        />
      ) : (
        rooms.map((room) => (
          <Card key={room.roomId}>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <CardTitle>
                  {room.roomName}
                </CardTitle>

                <Badge variant="default">
                  Active room
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              <div className="space-y-3">
                <h3 className="font-medium">
                  Availability ranges
                </h3>

                {room.availabilityRanges.length === 0 ? (
                  <EmptyState
                    title="No availability ranges"
                    description="No availability ranges overlap the selected dates."
                  />
                ) : (
                  room.availabilityRanges.map(
                    (range) => (
                      <div
                        key={range._id}
                        className="space-y-3 rounded-lg border p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-medium">
                              {dateOnly(
                                range.startDate,
                              )}{" "}
                              —{" "}
                              {dateOnly(
                                range.endDate,
                              )}
                            </p>

                            <p className="text-xs text-muted-foreground">
                              End date exclusive
                            </p>
                          </div>

                          <Badge
                            variant={
                              range.status ===
                              "Available"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {range.status}
                          </Badge>
                        </div>

                        {editingId ===
                        range._id ? (
                          <div className="border-t pt-4">
                            <AvailabilityForm
                              key={range._id}
                              initialValues={{
                                startDate:
                                  range.startDate.slice(0, 10),
                                endDate:
                                  range.endDate.slice(0, 10),
                                status:
                                  range.status,
                              }}
                              submitLabel="Save changes"
                              onSubmit={(
                                values,
                              ) =>
                                updateRange(
                                  room.roomId,
                                  range._id,
                                  values,
                                )
                              }
                              onCancel={() =>
                                setEditingId(
                                  null,
                                )
                              }
                            />
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setEditingId(
                                  range._id,
                                )
                              }
                            >
                              Edit
                            </Button>

                            <ConfirmDialog
                              title="Delete availability range?"
                              description="This will remove the selected room availability record. The action cannot be undone."
                              confirmLabel="Delete range"
                              destructive
                              trigger={
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={
                                    deletingId !==
                                    null
                                  }
                                >
                                  Delete
                                </Button>
                              }
                              onConfirm={() =>
                                deleteRange(
                                  room.roomId,
                                  range._id,
                                )
                              }
                            />
                          </div>
                        )}
                      </div>
                    ),
                  )
                )}
              </div>

              <div className="space-y-3 border-t pt-5">
                <h3 className="font-medium">
                  Add availability
                </h3>

                <AvailabilityForm
                  key={`${room.roomId}-${window.start}-${window.end}`}
                  initialValues={
                    emptyValues(window)
                  }
                  submitLabel="Add range"
                  onSubmit={(values) =>
                    createRange(
                      room.roomId,
                      values,
                    )
                  }
                />
              </div>

              <div className="space-y-3 border-t pt-5">
                <h3 className="font-medium">
                  Overlapping reservations
                </h3>

                {room.reservations.length === 0 ? (
                  <EmptyState
                    title="No overlapping reservations"
                    description="No reservations overlap these dates."
                  />
                ) : (
                  room.reservations.map(
                    (
                      reservation,
                      index,
                    ) => (
                      <div
                        key={`${room.roomId}-reservation-${index}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {dateOnly(
                              reservation.checkIn,
                            )}{" "}
                            —{" "}
                            {dateOnly(
                              reservation.checkOut,
                            )}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            Check-in to check-out
                          </p>
                        </div>

                        <Badge variant="secondary">
                          {reservation.status}
                        </Badge>
                      </div>
                    ),
                  )
                )}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

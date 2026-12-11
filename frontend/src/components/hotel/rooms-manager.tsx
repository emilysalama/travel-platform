
"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";

import { apiFetch, applyApiErrors } from "@/lib/api";
import { PaginationBar } from "@/components/common/pagination-bar";

const ROOMS_PAGE_SIZE = 10;
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import {
  ErrorState,
  FormAlert,
} from "@/components/common/error-state";
import { formatMoney } from "@/components/payments/money";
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

interface HotelRoom {
  _id: string;
  hotelId: string;
  name: string;
  type: string;
  numberOfBeds: number;
  maxOccupancy: number;
  pricePerNight: number;
  isActive: boolean;
}

interface RoomValues {
  name: string;
  type: string;
  numberOfBeds: number;
  maxOccupancy: number;
  pricePerNight: number;
}

interface RoomsManagerProps {
  hotelId: string;
}

const emptyRoom: RoomValues = {
  name: "",
  type: "",
  numberOfBeds: 1,
  maxOccupancy: 1,
  pricePerNight: 100,
};

function roomValues(room: HotelRoom): RoomValues {
  return {
    name: room.name,
    type: room.type,
    numberOfBeds: room.numberOfBeds,
    maxOccupancy: room.maxOccupancy,
    pricePerNight: room.pricePerNight,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred. Please try again.";
}

function RoomForm({
  initialValues,
  submitLabel,
  onSave,
  onCancel,
}: {
  initialValues: RoomValues;
  submitLabel: string;
  onSave: (values: RoomValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const formId = useId();
  const [formError, setFormError] = useState("");

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RoomValues>({
    defaultValues: initialValues,
  });

  async function submit(values: RoomValues) {
    setFormError("");

    try {
      await onSave({
        name: values.name.trim(),
        type: values.type.trim(),
        numberOfBeds: values.numberOfBeds,
        maxOccupancy: values.maxOccupancy,
        pricePerNight: values.pricePerNight,
      });

      if (!onCancel) {
        reset(emptyRoom);
      }
    } catch (error) {
      const message = applyApiErrors(error, setError);
      setFormError(message ?? errorMessage(error));
    }
  }

  return (
    <form
      onSubmit={handleSubmit(submit)}
      noValidate
      className="space-y-5"
    >
      <FormAlert message={formError} />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${formId}-name`}>
            Room name
          </Label>
          <Input
            id={`${formId}-name`}
            placeholder="Deluxe Room 101"
            aria-invalid={!!errors.name}
            {...register("name", {
              required: "Room name is required.",
              validate: (value) =>
                value.trim().length > 0 ||
                "Room name cannot be empty.",
            })}
          />
          {errors.name && (
            <p className="text-sm text-destructive">
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-type`}>
            Room type
          </Label>
          <Input
            id={`${formId}-type`}
            placeholder="Deluxe"
            aria-invalid={!!errors.type}
            {...register("type", {
              required: "Room type is required.",
              validate: (value) =>
                value.trim().length > 0 ||
                "Room type cannot be empty.",
            })}
          />
          {errors.type && (
            <p className="text-sm text-destructive">
              {errors.type.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-beds`}>
            Number of beds
          </Label>
          <Input
            id={`${formId}-beds`}
            type="number"
            min={1}
            step={1}
            aria-invalid={!!errors.numberOfBeds}
            {...register("numberOfBeds", {
              valueAsNumber: true,
              required: "Number of beds is required.",
              validate: (value) =>
                (Number.isInteger(value) && value >= 1) ||
                "Enter a whole number of at least 1.",
            })}
          />
          {errors.numberOfBeds && (
            <p className="text-sm text-destructive">
              {errors.numberOfBeds.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-occupancy`}>
            Maximum occupancy
          </Label>
          <Input
            id={`${formId}-occupancy`}
            type="number"
            min={1}
            step={1}
            aria-invalid={!!errors.maxOccupancy}
            {...register("maxOccupancy", {
              valueAsNumber: true,
              required: "Maximum occupancy is required.",
              validate: (value) =>
                (Number.isInteger(value) && value >= 1) ||
                "Enter a whole number of at least 1.",
            })}
          />
          {errors.maxOccupancy && (
            <p className="text-sm text-destructive">
              {errors.maxOccupancy.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${formId}-price`}>
            Price per night
          </Label>
          <Input
            id={`${formId}-price`}
            type="number"
            min={0.01}
            step={0.01}
            aria-invalid={!!errors.pricePerNight}
            {...register("pricePerNight", {
              valueAsNumber: true,
              required: "Price per night is required.",
              validate: (value) => {
                if (!Number.isFinite(value) || value < 0.01) {
                  return "Price must be at least 0.01.";
                }

                if (
                  Math.abs(
                    value * 100 - Math.round(value * 100),
                  ) > 0.000001
                ) {
                  return "Use at most two decimal places.";
                }

                return true;
              },
            })}
          />
          {errors.pricePerNight && (
            <p className="text-sm text-destructive">
              {errors.pricePerNight.message}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : submitLabel}
        </Button>

        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            Cancel editing
          </Button>
        )}
      </div>
    </form>
  );
}

export function RoomsManager({
  hotelId,
}: RoomsManagerProps) {
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingId, setEditingId] = useState<string | null>(
    null,
  );
  const [pendingRoomId, setPendingRoomId] = useState<
    string | null
  >(null);
  // GEN-05: 10 rooms per page
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rooms.length / ROOMS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRooms = rooms.slice(
    (currentPage - 1) * ROOMS_PAGE_SIZE,
    currentPage * ROOMS_PAGE_SIZE,
  );

  const loadRooms = useCallback(async () => {
    setLoadError("");

    try {
      const result = await apiFetch<HotelRoom[]>(
        `/hotels/${hotelId}/rooms`,
      );
      setRooms(result);
    } catch (error) {
      setLoadError(errorMessage(error));
      throw error;
    }
  }, [hotelId]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const result = await apiFetch<HotelRoom[]>(
          `/hotels/${hotelId}/rooms`,
        );

        if (active) {
          setRooms(result);
          setLoadError("");
        }
      } catch (error) {
        if (active) {
          setLoadError(errorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [hotelId]);

  async function createRoom(values: RoomValues) {
    setActionError("");
    setSuccess("");

    await apiFetch(`/hotels/${hotelId}/rooms`, {
      method: "POST",
      body: values,
    });

    await loadRooms();
    setSuccess("Room created successfully.");
  }

  async function updateRoom(
    roomId: string,
    values: RoomValues,
  ) {
    setActionError("");
    setSuccess("");

    await apiFetch(
      `/hotels/${hotelId}/rooms/${roomId}`,
      {
        method: "PATCH",
        body: values,
      },
    );

    await loadRooms();
    setEditingId(null);
    setSuccess("Room updated successfully.");
  }

  async function changeRoomStatus(
    room: HotelRoom,
    action: "deactivate" | "reactivate",
  ) {
    setActionError("");
    setSuccess("");
    setPendingRoomId(room._id);

    try {
      await apiFetch(
        `/hotels/${hotelId}/rooms/${room._id}/${action}`,
        {
          method: "PATCH",
          body: {},
        },
      );

      await loadRooms();

      setSuccess(
        action === "deactivate"
          ? "Room deactivated successfully."
          : "Room reactivated successfully.",
      );
    } catch (error) {
      setActionError(errorMessage(error));
      throw error;
    } finally {
      setPendingRoomId(null);
    }
  }

  async function deleteRoom(room: HotelRoom) {
    setActionError("");
    setSuccess("");
    setPendingRoomId(room._id);

    try {
      await apiFetch(
        `/hotels/${hotelId}/rooms/${room._id}`,
        {
          method: "DELETE",
        },
      );

      await loadRooms();
      setEditingId(null);
      setSuccess("Room deleted successfully.");
    } catch (error) {
      setActionError(errorMessage(error));
      throw error;
    } finally {
      setPendingRoomId(null);
    }
  }

  const activeCount = rooms.filter(
    (room) => room.isActive,
  ).length;

  return (
    <div className="space-y-6">
      {loadError && (
        <ErrorState
          title="Unable to load rooms"
          error={new Error(loadError)}
          onRetry={() => {
            void loadRooms().catch(() => undefined);
          }}
        />
      )}

      <FormAlert message={actionError} />

      {success && (
        <div
          role="status"
          className="rounded-md border border-border bg-muted p-3 text-sm"
        >
          {success}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Total rooms
            </p>
            <p className="mt-2 text-3xl font-semibold">
              {rooms.length}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Active rooms
            </p>
            <p className="mt-2 text-3xl font-semibold">
              {activeCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Create room</CardTitle>
        </CardHeader>

        <CardContent>
          <RoomForm
            initialValues={emptyRoom}
            submitLabel="Create room"
            onSave={createRoom}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Existing rooms</CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          {loading ? (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              Loading rooms...
            </p>
          ) : rooms.length === 0 ? (
            <EmptyState
              title="No rooms found"
              description="Create your first room above."
            />
          ) : (
            pageRooms.map((room) => (
              <div
                key={room._id}
                className="space-y-4 rounded-lg border border-border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-medium">
                      {room.name}
                    </p>

                    <p className="text-sm text-muted-foreground">
                      {room.type} · {room.numberOfBeds} beds ·{" "}
                      {room.maxOccupancy} guests
                    </p>

                    <p className="text-sm text-muted-foreground">
                      Price per night:{" "}
                      {formatMoney(room.pricePerNight)}
                    </p>
                  </div>

                  <Badge
                    variant={
                      room.isActive
                        ? "default"
                        : "secondary"
                    }
                  >
                    {room.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>

                {editingId === room._id ? (
                  <div className="border-t border-border pt-4">
                    <p className="mb-4 font-medium">
                      Edit room
                    </p>

                    <RoomForm
                      key={room._id}
                      initialValues={roomValues(room)}
                      submitLabel="Save room changes"
                      onSave={(values) =>
                        updateRoom(room._id, values)
                      }
                      onCancel={() =>
                        setEditingId(null)
                      }
                    />
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setEditingId(room._id)
                      }
                      disabled={pendingRoomId !== null}
                    >
                      Edit
                    </Button>

                    {room.isActive ? (
                      <ConfirmDialog
                        title="Deactivate this room?"
                        description="The room will no longer be active. The backend will enforce any reservation restrictions."
                        confirmLabel="Deactivate room"
                        destructive
                        trigger={
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={
                              pendingRoomId !== null
                            }
                          >
                            Deactivate
                          </Button>
                        }
                        onConfirm={() =>
                          changeRoomStatus(
                            room,
                            "deactivate",
                          )
                        }
                      />
                    ) : (
                      <ConfirmDialog
                        title="Reactivate this room?"
                        description="The room will become active again."
                        confirmLabel="Reactivate room"
                        trigger={
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={
                              pendingRoomId !== null
                            }
                          >
                            Reactivate
                          </Button>
                        }
                        onConfirm={() =>
                          changeRoomStatus(
                            room,
                            "reactivate",
                          )
                        }
                      />
                    )}

                    <ConfirmDialog
                      title="Delete this room?"
                      description="This action cannot be undone. The backend will reject deletion when reservation history or other restrictions prevent it."
                      confirmLabel="Delete room"
                      destructive
                      trigger={
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={
                            pendingRoomId !== null
                          }
                        >
                          Delete
                        </Button>
                      }
                      onConfirm={() =>
                        deleteRoom(room)
                      }
                    />
                  </div>
                )}
              </div>
            ))
          )}

          {!loading && rooms.length > 0 && (
            <PaginationBar
              page={currentPage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          )}

          {!loading && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void loadRooms().catch(
                  () => undefined,
                );
              }}
            >
              Refresh rooms
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

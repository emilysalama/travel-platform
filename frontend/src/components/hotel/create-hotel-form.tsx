
"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";

import { apiFetch, applyApiErrors } from "@/lib/api";
import { ImageUploader } from "@/components/blog/image-uploader";
import { ConfirmDialog } from "@/components/common/confirm-dialog";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface CreateHotelValues {
  name: string;
  address: string;
  city: string;
  country: string;
  description: string;
  starClass: number;
  amenities: string;
}

interface CreatedHotel {
  _id?: string;
  id?: string;
  name?: string;
}

export function CreateHotelForm() {
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState("");
  const [photoError, setPhotoError] = useState("");

  const [createdHotel, setCreatedHotel] =
    useState<CreatedHotel | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateHotelValues>({
    defaultValues: {
      name: "",
      address: "",
      city: "",
      country: "",
      description: "",
      starClass: 3,
      amenities: "",
    },
  });

  // Add uploaded image URLs.
  function handleUploaded(urls: string[]) {
    setPhotoError("");

    const updated = [...new Set([...photos, ...urls])];

    if (updated.length > 5) {
      setPhotoError(
        "You can upload a maximum of five hotel photos.",
      );

      throw new Error("Maximum five photos allowed.");
    }

    setPhotos(updated);
  }

  // HTL-01: Create a new hotel using the existing backend API.
  async function onSubmit(values: CreateHotelValues) {
    setSubmitError("");

    const amenities = [
      ...new Set(
        values.amenities
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];

    try {
      const result = await apiFetch<CreatedHotel>(
        "/hotels",
        {
          method: "POST",
          body: {
            name: values.name.trim(),
            address: values.address.trim(),
            city: values.city.trim(),
            country: values.country.trim(),
            description: values.description.trim(),
            starClass: values.starClass,
            amenities,
            photos,
          },
        },
      );

      setCreatedHotel(result);
    } catch (error) {
      const message = applyApiErrors(error, setError);

      if (message) {
        setSubmitError(message);
      }
    }
  }

  // Clear all values when the admin wants to create another hotel.
  function handleCreateAnother() {
    reset();

    setPhotos([]);
    setSubmitError("");
    setPhotoError("");
    setCreatedHotel(null);
  }

  // Hotel creation success screen.
  if (createdHotel) {
    const id = createdHotel._id ?? createdHotel.id;

    return (
      <Card>
        <CardHeader>
          <CardTitle>
            Hotel created successfully
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <p role="status" className="text-sm">
            The hotel has been saved to the database.
          </p>

          {createdHotel.name && (
            <p className="font-medium">
              {createdHotel.name}
            </p>
          )}

          {id && (
            <div className="space-y-2">
              <Label>Hotel ID</Label>

              <p className="break-all rounded-md bg-muted p-3 font-mono text-sm">
                {id}
              </p>

              <p className="text-sm text-muted-foreground">
                Keep this ID for assigning a hotel moderator
                when moderator management becomes available.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={handleCreateAnother}
            >
              Create another hotel
            </Button>

            <Button
              type="button"
              variant="outline"
              asChild
            >
              <Link href="/admin">
                Back to Admin Dashboard
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Hotel creation form.
  return (
    <Card>
      <CardHeader>
        <CardTitle>Hotel information</CardTitle>
      </CardHeader>

      <CardContent>
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-6"
        >
          {/* General API error */}
          {submitError && (
            <div
              role="alert"
              className="rounded-md border border-destructive p-3 text-sm text-destructive"
            >
              {submitError}
            </div>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            {/* Hotel name */}
            <div className="space-y-2">
              <Label htmlFor="hotel-name">
                Hotel name
              </Label>

              <Input
                id="hotel-name"
                placeholder="Hilton Cairo"
                aria-invalid={!!errors.name}
                {...register("name", {
                  required: "Hotel name is required.",
                  validate: (value) =>
                    value.trim().length > 0 ||
                    "Hotel name cannot be empty.",
                })}
              />

              {errors.name && (
                <p className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              )}
            </div>

            {/* Address */}
            <div className="space-y-2">
              <Label htmlFor="hotel-address">
                Address
              </Label>

              <Input
                id="hotel-address"
                placeholder="123 Nile Street"
                aria-invalid={!!errors.address}
                {...register("address", {
                  required: "Address is required.",
                  validate: (value) =>
                    value.trim().length > 0 ||
                    "Address cannot be empty.",
                })}
              />

              {errors.address && (
                <p className="text-sm text-destructive">
                  {errors.address.message}
                </p>
              )}
            </div>

            {/* City */}
            <div className="space-y-2">
              <Label htmlFor="hotel-city">
                City
              </Label>

              <Input
                id="hotel-city"
                placeholder="Cairo"
                aria-invalid={!!errors.city}
                {...register("city", {
                  required: "City is required.",
                  validate: (value) =>
                    value.trim().length > 0 ||
                    "City cannot be empty.",
                })}
              />

              {errors.city && (
                <p className="text-sm text-destructive">
                  {errors.city.message}
                </p>
              )}
            </div>

            {/* Country */}
            <div className="space-y-2">
              <Label htmlFor="hotel-country">
                Country
              </Label>

              <Input
                id="hotel-country"
                placeholder="Egypt"
                aria-invalid={!!errors.country}
                {...register("country", {
                  required: "Country is required.",
                  validate: (value) =>
                    value.trim().length > 0 ||
                    "Country cannot be empty.",
                })}
              />

              {errors.country && (
                <p className="text-sm text-destructive">
                  {errors.country.message}
                </p>
              )}
            </div>

            {/* Star classification */}
            <div className="space-y-2">
              <Label htmlFor="hotel-stars">
                Star classification (1–5)
              </Label>

              <Input
                id="hotel-stars"
                type="number"
                min={1}
                max={5}
                step={1}
                aria-invalid={!!errors.starClass}
                {...register("starClass", {
                  valueAsNumber: true,
                  required: "Star classification is required.",
                  min: {
                    value: 1,
                    message: "Minimum is 1 star.",
                  },
                  max: {
                    value: 5,
                    message: "Maximum is 5 stars.",
                  },
                  validate: (value) =>
                    Number.isInteger(value) ||
                    "Enter a whole number.",
                })}
              />

              {errors.starClass && (
                <p className="text-sm text-destructive">
                  {errors.starClass.message}
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="hotel-description">
              Hotel description
            </Label>

            <Textarea
              id="hotel-description"
              rows={4}
              placeholder="Describe the hotel..."
              {...register("description")}
            />
          </div>

          {/* Amenities */}
          <div className="space-y-2">
            <Label htmlFor="hotel-amenities">
              Amenities
            </Label>

            <Input
              id="hotel-amenities"
              placeholder="WiFi, Swimming Pool, Parking"
              {...register("amenities")}
            />

            <p className="text-sm text-muted-foreground">
              Separate amenities with commas.
            </p>
          </div>

          {/* Hotel photos */}
          <div className="space-y-4 rounded-lg border border-border p-4">
            <div>
              <p className="font-medium">
                Hotel photos
              </p>

              <p className="text-sm text-muted-foreground">
                {photos.length} of 5 photos selected.
              </p>
            </div>

            {photoError && (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {photoError}
              </p>
            )}

            {/* Selected photos */}
            {photos.length > 0 && (
              <div className="space-y-2">
                {photos.map((url, index) => (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-3 rounded-md bg-muted p-3"
                  >
                    <p className="min-w-0 flex-1 truncate text-sm">
                      Photo {index + 1}
                    </p>

                    <ConfirmDialog
                      title="Remove this photo?"
                      description="The photo will be excluded from the new hotel."
                      confirmLabel="Remove"
                      destructive
                      trigger={
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                        >
                          Remove
                        </Button>
                      }
                      onConfirm={() => {
                        setPhotos((current) =>
                          current.filter(
                            (photo) => photo !== url,
                          ),
                        );
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Shared image uploader */}
            <ImageUploader
              context="hotel"
              maxFiles={Math.max(0, 5 - photos.length)}
              onUploaded={handleUploaded}
            />
          </div>

          {/* Form actions */}
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Creating hotel..."
                : "Create hotel"}
            </Button>

            <Button
              variant="outline"
              type="button"
              asChild
            >
              <Link href="/admin">
                Cancel
              </Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

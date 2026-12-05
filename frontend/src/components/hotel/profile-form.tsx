
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import Image from "next/image";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ImageUploader } from "@/components/blog/image-uploader";
import { apiFetch, applyApiErrors } from "@/lib/api";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface HotelProfile {
  _id?: string;
  name: string;
  address: string;
  city: string;
  country: string;
  description?: string;
  photos?: string[];
  starClass: number;
  amenities?: string[];
  isActive: boolean;
}

interface HotelProfileFormProps {
  hotelId: string;
  hotel: HotelProfile;
}

interface ProfileFormValues {
  name: string;
  address: string;
  city: string;
  country: string;
  description: string;
  starClass: number;
  amenities: string;
}

export function HotelProfileForm({
  hotelId,
  hotel,
}: HotelProfileFormProps) {
  const router = useRouter();

  const [success, setSuccess] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [photoSuccess, setPhotoSuccess] = useState("");

  const [photos, setPhotos] = useState<string[]>(
    hotel.photos ?? [],
  );

  const [isSavingPhotos, setIsSavingPhotos] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    defaultValues: {
      name: hotel.name ?? "",
      address: hotel.address ?? "",
      city: hotel.city ?? "",
      country: hotel.country ?? "",
      description: hotel.description ?? "",
      starClass: hotel.starClass ?? 1,
      amenities: (hotel.amenities ?? []).join(", "),
    },
  });

  // HTL-01: Save hotel profile information.
  async function onSubmit(values: ProfileFormValues) {
    setSuccess("");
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
      await apiFetch(`/hotels/${hotelId}`, {
        method: "PATCH",
        body: {
          name: values.name.trim(),
          address: values.address.trim(),
          city: values.city.trim(),
          country: values.country.trim(),
          description: values.description.trim(),
          starClass: values.starClass,
          amenities,
        },
      });

      setSuccess("Hotel profile updated successfully.");

      // Refresh the server-rendered dashboard/profile data.
      router.refresh();
    } catch (error) {
      const message = applyApiErrors(error, setError);

      if (message) {
        setSubmitError(message);
      }
    }
  }

  // Save the complete hotel photo URL array.
  async function savePhotos(updatedPhotos: string[]) {
    setPhotoError("");
    setPhotoSuccess("");
    setIsSavingPhotos(true);

    try {
      await apiFetch(`/hotels/${hotelId}`, {
        method: "PATCH",
        body: {
          photos: updatedPhotos,
        },
      });

      setPhotos(updatedPhotos);
      setPhotoSuccess("Hotel photos updated successfully.");

      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to save hotel photos.";

      setPhotoError(message);

      // Allow ConfirmDialog or ImageUploader to show the error.
      throw error;
    } finally {
      setIsSavingPhotos(false);
    }
  }

  // Sara's ImageUploader calls this after uploading files.
  async function handlePhotosUploaded(urls: string[]) {
    const updatedPhotos = [
      ...new Set([...photos, ...urls]),
    ];

    if (updatedPhotos.length > 5) {
      throw new Error(
        "A hotel can have a maximum of five photos.",
      );
    }

    await savePhotos(updatedPhotos);
  }

  // ConfirmDialog handles confirmation before calling this.
  async function removePhoto(url: string) {
    if (isSavingPhotos) return;

    const updatedPhotos = photos.filter(
      (photo) => photo !== url,
    );

    await savePhotos(updatedPhotos);
  }

  return (
    <div className="space-y-6">
      {/* Hotel profile editing */}
      <Card>
        <CardHeader>
          <CardTitle>Edit hotel information</CardTitle>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6"
            noValidate
          >
            {/* Success message */}
            {success && (
              <div
                role="status"
                className="rounded-md border border-border bg-muted p-3 text-sm"
              >
                {success}
              </div>
            )}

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
                <Label htmlFor="name">
                  Hotel name
                </Label>

                <Input
                  id="name"
                  aria-invalid={!!errors.name}
                  {...register("name", {
                    required: "Hotel name is required",
                    validate: (value) =>
                      value.trim().length > 0 ||
                      "Hotel name cannot be empty",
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
                <Label htmlFor="address">
                  Address
                </Label>

                <Input
                  id="address"
                  aria-invalid={!!errors.address}
                  {...register("address", {
                    required: "Address is required",
                    validate: (value) =>
                      value.trim().length > 0 ||
                      "Address cannot be empty",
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
                <Label htmlFor="city">
                  City
                </Label>

                <Input
                  id="city"
                  aria-invalid={!!errors.city}
                  {...register("city", {
                    required: "City is required",
                    validate: (value) =>
                      value.trim().length > 0 ||
                      "City cannot be empty",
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
                <Label htmlFor="country">
                  Country
                </Label>

                <Input
                  id="country"
                  aria-invalid={!!errors.country}
                  {...register("country", {
                    required: "Country is required",
                    validate: (value) =>
                      value.trim().length > 0 ||
                      "Country cannot be empty",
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
                <Label htmlFor="starClass">
                  Star classification (1–5)
                </Label>

                <Input
                  id="starClass"
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  aria-invalid={!!errors.starClass}
                  {...register("starClass", {
                    valueAsNumber: true,
                    required: "Star classification is required",
                    min: {
                      value: 1,
                      message: "Minimum classification is 1",
                    },
                    max: {
                      value: 5,
                      message: "Maximum classification is 5",
                    },
                    validate: (value) =>
                      Number.isInteger(value) ||
                      "Star classification must be a whole number",
                  })}
                />

                {errors.starClass && (
                  <p className="text-sm text-destructive">
                    {errors.starClass.message}
                  </p>
                )}
              </div>
            </div>

            {/* Hotel description */}
            <div className="space-y-2">
              <Label htmlFor="description">
                Hotel description
              </Label>

              <Textarea
                id="description"
                rows={4}
                placeholder="Describe your hotel..."
                {...register("description")}
              />
            </div>

            {/* Hotel amenities */}
            <div className="space-y-2">
              <Label htmlFor="amenities">
                Amenities
              </Label>

              <Input
                id="amenities"
                placeholder="WiFi, Swimming Pool, Parking"
                {...register("amenities")}
              />

              <p className="text-sm text-muted-foreground">
                Separate each amenity with a comma.
              </p>
            </div>

            {/* Save profile */}
            <Button
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Saving..."
                : "Save changes"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Hotel photo management */}
      <Card>
        <CardHeader>
          <CardTitle>Hotel photos</CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {photos.length} of 5 photos uploaded.
            JPG and PNG images only, up to 5 MB each.
          </p>

          {/* Photo upload/save error */}
          {photoError && (
            <div
              role="alert"
              className="rounded-md border border-destructive p-3 text-sm text-destructive"
            >
              {photoError}
            </div>
          )}

          {/* Photo success message */}
          {photoSuccess && (
            <div
              role="status"
              className="rounded-md border border-border bg-muted p-3 text-sm"
            >
              {photoSuccess}
            </div>
          )}

          {/* Existing hotel photo gallery */}
          {photos.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {photos.map((url, index) => (
                <div
                  key={url}
                  className="space-y-2 rounded-lg border border-border p-3"
                >
                  <div className="relative aspect-video overflow-hidden rounded-md bg-muted">
                    <Image
                      src={url}
                      alt={`Hotel photo ${index + 1}`}
                      fill
                      unoptimized
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover"
                    />
                  </div>

                  {/* Shared confirmation dialog */}
                  <ConfirmDialog
                    title="Remove this hotel photo?"
                    description="This photo will be removed from the hotel's profile."
                    confirmLabel="Remove photo"
                    destructive
                    trigger={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSavingPhotos}
                      >
                        Remove photo
                      </Button>
                    }
                    onConfirm={() => removePhoto(url)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No hotel photos have been uploaded yet.
            </p>
          )}

          {/* Sara's shared image uploader */}
          <ImageUploader
            context="hotel"
            maxFiles={
              isSavingPhotos
                ? 0
                : Math.max(0, 5 - photos.length)
            }
            onUploaded={handlePhotosUploaded}
          />

          {isSavingPhotos && (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              Saving hotel photos...
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

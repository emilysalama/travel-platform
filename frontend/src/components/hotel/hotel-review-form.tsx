
"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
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
import { apiFetch } from "@/lib/api/client";

interface Review {
  id: string;
  bookingId: string;
  hotelId: string;
  rating: number;
  comment: string | null;
  isMine: boolean;
  hidden?: boolean;
}

interface ReviewsResponse {
  data: Review[];
  meta: {
    page: number;
    totalPages: number;
  };
}

interface Props {
  bookingId: string;
  hotelId: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}

export function HotelReviewForm({
  bookingId,
  hotelId,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const [review, setReview] = useState<Review | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function findExistingReview() {
      try {
        let pageNumber = 1;
        let found: Review | null = null;

        // Reviews are paginated with 10 reviews per page.
        // Check each page for this booking's existing review.
        while (true) {
          const result = await apiFetch<ReviewsResponse>(
            `/hotels/${hotelId}/reviews`,
            {
              query: {
                page: String(pageNumber),
              },
            },
          );

          found =
            result.data.find(
              (item) =>
                item.bookingId === bookingId &&
                item.isMine,
            ) ?? null;

          if (found) {
            break;
          }

          const totalPages = Math.max(
            1,
            result.meta?.totalPages ?? 1,
          );

          if (pageNumber >= totalPages) {
            break;
          }

          pageNumber += 1;
        }

        if (cancelled) {
          return;
        }

        setReview(found);
        setLookupFailed(false);

        if (found) {
          setRating(found.rating);
          setComment(found.comment ?? "");
        }
      } catch (cause) {
        if (!cancelled) {
          setLookupFailed(true);

          setError(
            "Unable to check existing reviews: " +
              errorMessage(cause),
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void findExistingReview();

    return () => {
      cancelled = true;
    };
  }, [bookingId, hotelId]);

  async function saveReview() {
    if (lookupFailed || saving) {
      return;
    }

    setError("");
    setSuccess("");

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      setError("Choose a rating from 1 to 5.");
      return;
    }

    if (comment.length > 1000) {
      setError("Comments cannot exceed 1,000 characters.");
      return;
    }

    setSaving(true);

    try {
      const wasEditing = Boolean(review);

      const updated = review
        ? await apiFetch<Review>(
            `/reviews/${review.id}`,
            {
              method: "PATCH",
              body: {
                rating,
                comment: comment.trim(),
              },
            },
          )
        : await apiFetch<Review>(
            `/hotel-bookings/${bookingId}/review`,
            {
              method: "POST",
              body: {
                rating,
                comment: comment.trim(),
              },
            },
          );

      setReview(updated);
      setRating(updated.rating);
      setComment(updated.comment ?? "");

      setSuccess(
        wasEditing
          ? "Your review was updated successfully."
          : "Your review was submitted successfully.",
      );
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function deleteReview() {
    if (!review || saving || lookupFailed) {
      return;
    }

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      await apiFetch(`/reviews/${review.id}`, {
        method: "DELETE",
      });

      setReview(null);
      setRating(5);
      setComment("");

      setSuccess(
        "Your review was deleted successfully.",
      );
    } catch (cause) {
      setError(errorMessage(cause));

      // Let ConfirmDialog keep the dialog open and
      // display the error when deletion fails.
      throw cause;
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="py-8">
          <p className="text-sm text-muted-foreground">
            Checking your existing review...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (lookupFailed) {
    return (
      <Card>
        <CardContent className="space-y-4 py-6">
          <ErrorState
            title="Unable to load your review"
            error={
              new Error(
                error ||
                  "Unable to check whether this booking has already been reviewed.",
              )
            }
            onRetry={() => window.location.reload()}
          />

          <p className="text-sm text-muted-foreground">
            Review actions are temporarily unavailable
            to prevent duplicate submissions.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>
            {review
              ? "Manage your review"
              : "Write a review"}
          </CardTitle>

          <Badge
            variant={review ? "default" : "secondary"}
          >
            {review
              ? "Review submitted"
              : "Not reviewed"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="space-y-3">
          <p className="text-sm font-medium">
            Your rating
          </p>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Rate your stay"
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                disabled={saving}
                onClick={() => {
                  setRating(value);
                  setError("");
                  setSuccess("");
                }}
                aria-label={`${value} ${
                  value === 1 ? "star" : "stars"
                }`}
                aria-pressed={rating === value}
                className="rounded-md p-1 transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
              >
                <Star
                  aria-hidden="true"
                  className={
                    value <= rating
                      ? "size-8 fill-amber-400 text-amber-400"
                      : "size-8 text-muted-foreground"
                  }
                />
              </button>
            ))}
          </div>

          <p className="text-sm text-muted-foreground">
            {rating} out of 5 stars
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="hotel-review-comment"
            className="text-sm font-medium"
          >
            Your comment (optional)
          </label>

          <textarea
            id="hotel-review-comment"
            value={comment}
            maxLength={1000}
            disabled={saving}
            onChange={(event) => {
              setComment(event.target.value);
              setError("");
              setSuccess("");
            }}
            placeholder="Tell other guests about your experience..."
            rows={5}
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />

          <p className="text-xs text-muted-foreground">
            {comment.length} / 1,000 characters
          </p>
        </div>

        {review?.hidden && (
          <p className="text-sm text-muted-foreground">
            This review is hidden from other guests.
          </p>
        )}

        <FormAlert message={error} />

        {success && (
          <p
            role="status"
            className="text-sm text-emerald-600 dark:text-emerald-400"
          >
            {success}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            disabled={saving || lookupFailed}
            onClick={() => void saveReview()}
          >
            {saving
              ? "Saving..."
              : review
                ? "Save review changes"
                : "Submit review"}
          </Button>

          {review && (
            <ConfirmDialog
              trigger={
                <Button
                  type="button"
                  variant="destructive"
                  disabled={saving || lookupFailed}
                >
                  Delete review
                </Button>
              }
              title="Delete your review?"
              description="This action will permanently delete your review and cannot be undone."
              confirmLabel="Delete review"
              cancelLabel="Cancel"
              destructive
              onConfirm={deleteReview}
            />
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          Only you can edit or delete your review.
          Reviews are tied to completed hotel stays.
        </p>
      </CardContent>
    </Card>
  );
}

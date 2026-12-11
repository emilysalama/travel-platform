
import Link from "next/link";

import { ReportButton } from "@/components/blog/report-button";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ReviewReplyBox } from "@/components/hotel/review-reply-box";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { serverFetch } from "@/lib/api/server";

interface HotelReview {
  id: string;
  rating: number;
  comment: string | null;
  reviewer: {
    name: string;
  };
  isMine: boolean;
  hidden?: boolean;
  reply?: {
    comment: string;
    repliedAt: string;
  };
  createdAt: string;
}

interface ReviewsResponse {
  data: HotelReview[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    averageRating: number | null;
    ratingCount: number;
  };
}

interface Props {
  hotelId: string;
  page: number;
  queryString: string;
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function reviewPageHref(
  hotelId: string,
  queryString: string,
  page: number,
): string {
  const query = new URLSearchParams(queryString);
  query.set("reviewsPage", String(page));

  return `/hotels/${hotelId}?${query.toString()}#reviews`;
}

export async function HotelReviews({
  hotelId,
  page,
  queryString,
}: Props) {
  let response: ReviewsResponse;

  try {
    response = await serverFetch<ReviewsResponse>(
      `/hotels/${hotelId}/reviews`,
      {
        query: {
          page: String(page),
        },
      },
    );
  } catch (error) {
    return (
      <ErrorState
        title="Unable to load reviews"
        error={error}
      />
    );
  }

  const reviews = response.data ?? [];
  const average = response.summary?.averageRating ?? null;
  const count = response.summary?.ratingCount ?? 0;

  const totalPages = Math.max(
    1,
    response.meta?.totalPages ?? 1,
  );

  const currentPage = Math.max(
    1,
    response.meta?.page ?? page,
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Guest ratings</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-wrap items-center gap-4">
          {average === null ? (
            <p className="text-muted-foreground">
              This hotel has not received any ratings yet.
            </p>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-3xl font-semibold">
                  {average.toFixed(1)}
                  <span className="ml-2 text-lg text-muted-foreground">
                    / 5
                  </span>
                </p>

                <p className="text-sm text-muted-foreground">
                  Average guest rating
                </p>
              </div>

              <Badge variant="secondary">
                {count}{" "}
                {count === 1 ? "rating" : "ratings"}
              </Badge>
            </>
          )}
        </CardContent>
      </Card>

      {reviews.length === 0 ? (
        <EmptyState
          title="No reviews to display"
          description="Guest reviews will appear here after completed stays."
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <Card key={review.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-base">
                      {review.reviewer?.name ||
                        "Deleted user"}
                    </CardTitle>

                    <p className="text-xs text-muted-foreground">
                      {formatDate(review.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">
                      {review.rating} / 5 stars
                    </Badge>

                    {review.hidden && (
                      <Badge variant="outline">
                        Hidden
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {review.comment ? (
                  <p className="whitespace-pre-wrap break-words text-sm">
                    {review.comment}
                  </p>
                ) : (
                  <p className="text-sm italic text-muted-foreground">
                    Rating only — no written comment.
                  </p>
                )}

                {review.reply && (
                  <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                    <p className="text-xs font-medium uppercase text-muted-foreground">
                      Hotel response · {formatDate(review.reply.repliedAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words">
                      {review.reply.comment}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ReviewReplyBox
                    hotelId={hotelId}
                    reviewId={review.id}
                    existingReply={review.reply?.comment ?? null}
                  />
                  <ReportButton
                    targetType="review"
                    targetId={review.id}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {currentPage} of {totalPages}
          </p>

          <div className="flex gap-2">
            {currentPage > 1 && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={reviewPageHref(
                    hotelId,
                    queryString,
                    currentPage - 1,
                  )}
                >
                  Previous
                </Link>
              </Button>
            )}

            {currentPage < totalPages && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={reviewPageHref(
                    hotelId,
                    queryString,
                    currentPage + 1,
                  )}
                >
                  Next
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

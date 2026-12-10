"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareReplyIcon } from "lucide-react";
import { toast } from "sonner";

import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";

export function ReviewReplyBox({
  hotelId,
  reviewId,
  existingReply,
}: {
  hotelId: string;
  reviewId: string;
  existingReply: string | null;
}) {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState(existingReply ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user?.role !== "hotel_moderator" || user.providerId !== hotelId) {
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!comment.trim()) {
      setError("Enter a reply message.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/reviews/${reviewId}/reply`, {
        method: "POST",
        body: { comment: comment.trim() },
      });
      toast.success("Reply saved.");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post reply.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <MessageSquareReplyIcon className="mr-1.5 size-4" />
        {existingReply ? "Edit reply" : "Reply as hotel"}
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="w-full space-y-2 rounded-lg border bg-muted/30 p-3">
      <FormAlert message={error} />
      <Textarea
        rows={3}
        maxLength={1000}
        placeholder="Write your hotel's response to this review…"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        disabled={saving}
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={saving}
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Saving…" : "Post reply"}
        </Button>
      </div>
    </form>
  );
}

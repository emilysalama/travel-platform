"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HeartIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import type { FavouriteItemType, FavouritesResponse } from "./types";

export const FAVOURITES_QUERY_KEY = ["favourites"] as const;

export function FavouriteButton({
  itemType,
  itemId,
  refreshOnToggle = false,
}: {
  itemType: FavouriteItemType;
  itemId: string;
  /** Pass true on /favourites so server-rendered list updates immediately on remove. */
  refreshOnToggle?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [busy, setBusy] = useState(false);

  const isRegularUser = user?.role === "user";

  const favourites = useQuery({
    queryKey: FAVOURITES_QUERY_KEY,
    queryFn: () => apiFetch<FavouritesResponse>("/favourites"),
    enabled: isRegularUser,
    retry: false,
  });

  const saved = Boolean(
    favourites.data?.items.some(
      (i) => i.itemType === itemType && i.itemId === itemId,
    ),
  );

  // Staff roles cannot save favourites; hide button for non-user signed-in accounts
  if (user && !isRegularUser) return null;

  async function toggle() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    setBusy(true);
    try {
      if (saved) {
        await apiFetch(`/favourites/${itemType}/${itemId}`, { method: "DELETE" });
        toast.success("Removed from favourites.");
      } else {
        await apiFetch("/favourites", {
          method: "POST",
          body: { itemType, itemId },
        });
        toast.success("Saved to favourites.");
      }
      await queryClient.invalidateQueries({ queryKey: FAVOURITES_QUERY_KEY });
      if (refreshOnToggle) router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update favourites.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant={saved ? "default" : "outline"}
      size="sm"
      disabled={busy}
      aria-pressed={saved}
      onClick={toggle}
    >
      <HeartIcon className={`mr-1.5 size-4 ${saved ? "fill-current" : ""}`} />
      {saved ? "Saved" : "Save"}
    </Button>
  );
}

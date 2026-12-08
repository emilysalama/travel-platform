"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { refreshBlogPost } from "@/components/blog/refresh-blog-post";
import { apiFetch } from "@/lib/api";
import type { components } from "@/lib/api/schema";

export type ReportTarget = components["schemas"]["CreateReportDto"]["targetType"];
type Action = "dismiss" | "hide" | "delete";

function ModerationActions({ path, target, actions, disabled, postId }: {
  path: string;
  target: string;
  actions: readonly Action[];
  disabled?: boolean;
  postId?: string;
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [submitting, setSubmitting] = useState(false);

  async function apply(action: Action) {
    setSubmitting(true);
    try {
      await apiFetch(path, { method: "PATCH", body: { action } });
      toast.success(action === "dismiss" ? "Report dismissed." : action === "hide" ? "Content hidden." : "Content deleted.");
      if (postId && action !== "dismiss") {
        const refreshed = await refreshBlogPost(postId).catch(() => false);
        if (!refreshed) toast.warning("Content updated. The public page may take a minute to refresh.");
      }
      startTransition(() => router.refresh());
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => {
        const label = action === "dismiss" ? "Dismiss report" : action === "hide" ? "Hide content" : "Delete content";
        return (
          <ConfirmDialog key={action}
            title={`${label}?`}
            description={action === "dismiss" ? "This closes the report without changing the content." : `Target: ${target}`}
            destructive={action === "delete"}
            confirmLabel={label}
            onConfirm={() => apply(action)}
            trigger={<Button type="button" size="sm" variant={action === "delete" ? "destructive" : "outline"}
              disabled={disabled || submitting || refreshing}>{label}</Button>}
          />
        );
      })}
    </div>
  );
}

export function ReportActions({ reportId, targetType, targetId }: { reportId: string; targetType: ReportTarget; targetId: string }) {
  return <ModerationActions path={`/reports/admin/${reportId}/resolve`} target={targetType} postId={targetType === "post" ? targetId : undefined} actions={["dismiss", "hide", "delete"]} />;
}

const targets: ReportTarget[] = ["post", "comment", "review", "itinerary"];

export function DirectModeration() {
  const [type, setType] = useState<ReportTarget>("post");
  const [targetId, setTargetId] = useState("");
  const id = targetId.trim();

  return (
    <Card className="mt-8">
      <CardHeader><CardTitle>Moderate content directly</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Content type</legend>
          <div className="flex flex-wrap gap-2">
            {targets.map((target) => (
              <Button key={target} type="button" size="sm" className="capitalize"
                variant={target === type ? "default" : "outline"} aria-pressed={target === type}
                onClick={() => setType(target)}>{target}</Button>
            ))}
          </div>
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="moderation-id">Content ID</Label>
          <Input id="moderation-id" value={targetId} onChange={(event) => setTargetId(event.target.value)} aria-describedby="moderation-help" />
          <p id="moderation-help" className="text-sm text-muted-foreground">Enter the 24-character ID of the item to hide or delete.</p>
        </div>
        <ModerationActions path={`/reports/admin/content/${type}/${encodeURIComponent(id)}`}
          target={`${type} ${id}`} postId={type === "post" ? id : undefined} actions={["hide", "delete"]} disabled={!/^[a-f0-9]{24}$/i.test(id)} />
      </CardContent>
    </Card>
  );
}
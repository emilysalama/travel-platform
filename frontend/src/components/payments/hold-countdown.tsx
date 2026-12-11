"use client";

import { useEffect, useRef, useState } from "react";
import { ClockIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function calcRemainingSeconds(expiresAt: string): number {
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return Math.max(0, diff);
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function HoldCountdown({
  expiresAt,
  onExpire,
  className,
}: {
  expiresAt: string;
  onExpire?: () => void;
  className?: string;
}) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const firedExpireRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    firedExpireRef.current = false;

    const tick = () => {
      const next = calcRemainingSeconds(expiresAt);
      setRemaining(next);
      if (next <= 0 && !firedExpireRef.current) {
        firedExpireRef.current = true;
        onExpireRef.current?.();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (remaining === null) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-sm text-muted-foreground", className)}>
        <ClockIcon className="size-4" />
        Hold timer loading…
      </span>
    );
  }

  const expired = remaining <= 0;
  const urgent = remaining > 0 && remaining <= 120;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium",
        expired || urgent ? "text-destructive" : "text-primary",
        className,
      )}
    >
      <ClockIcon className="size-4" />
      {expired ? "Hold expired" : `Hold expires in ${formatCountdown(remaining)}`}
    </span>
  );
}

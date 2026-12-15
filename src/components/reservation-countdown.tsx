"use client";

import { useEffect, useState } from "react";

function remaining(target: number) {
  const ms = target - Date.now();
  if (ms <= 0) return null;
  return {
    minutes: Math.floor(ms / 60_000),
    seconds: Math.floor((ms / 1000) % 60),
  };
}

export function ReservationCountdown({ expiresAt }: { expiresAt: string }) {
  const [left, setLeft] = useState<{ minutes: number; seconds: number } | null | undefined>(undefined);

  useEffect(() => {
    const target = new Date(expiresAt).getTime();
    const tick = () => setLeft(remaining(target));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (left === undefined) return null;
  if (left === null) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-blood">
        Hold lapsed — seats may be released
      </p>
    );
  }

  return (
    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/70" aria-live="polite">
      Seats held for{" "}
      <span className="text-blood">
        {left.minutes}:{String(left.seconds).padStart(2, "0")}
      </span>
    </p>
  );
}

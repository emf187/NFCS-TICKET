"use client";

import { useEffect, useState } from "react";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  past: boolean;
}

function difference(target: number): Remaining {
  const ms = target - Date.now();
  if (ms <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, past: true };
  return {
    days: Math.floor(ms / 86_400_000),
    hours: Math.floor((ms / 3_600_000) % 24),
    minutes: Math.floor((ms / 60_000) % 60),
    seconds: Math.floor((ms / 1000) % 60),
    past: false,
  };
}

export function Countdown({
  target,
  compact = false,
  tone = "dark",
}: {
  target: string;
  compact?: boolean;
  tone?: "dark" | "light";
}) {
  const [remaining, setRemaining] = useState<Remaining | null>(null);

  useEffect(() => {
    const timestamp = new Date(target).getTime();
    setRemaining(difference(timestamp));
    const timer = window.setInterval(() => setRemaining(difference(timestamp)), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  if (remaining?.past) {
    return (
      <p className={`font-mono text-[10px] uppercase tracking-[0.24em] ${tone === "dark" ? "text-bone" : "text-ink"}`}>
        The doors are open.
      </p>
    );
  }

  const parts = [
    { label: "Days", value: remaining?.days },
    { label: "Hrs", value: remaining?.hours },
    { label: "Min", value: remaining?.minutes },
    { label: "Sec", value: remaining?.seconds },
  ];

  return (
    <div
      className={`flex ${compact ? "gap-4" : "gap-6 sm:gap-8"}`}
      aria-label="Countdown to ART FIESTA AT 10"
    >
      {parts.map((part) => (
        <div key={part.label}>
          <p
            className={`font-display tabular-nums leading-none ${
              compact ? "text-xl" : "text-2xl sm:text-3xl"
            } ${tone === "dark" ? "text-bone" : "text-ink"}`}
          >
            {part.value === undefined ? "—" : String(part.value).padStart(2, "0")}
          </p>
          <p
            className={`mt-1.5 font-mono text-[8px] uppercase tracking-[0.2em] ${
              tone === "dark" ? "text-ash" : "text-ash-dark"
            }`}
          >
            {part.label}
          </p>
        </div>
      ))}
    </div>
  );
}

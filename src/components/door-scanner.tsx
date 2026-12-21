"use client";

import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { CheckInTicket, DoorStats } from "@/lib/types";

interface ScanEntry {
  code: string;
  at: string;
  result: CheckInTicket;
}

const CAMERA_PAUSE_MS = 3200;
const SAME_VALID_IGNORE_MS = 12000;

function toneFor(result: CheckInTicket["result"]) {
  if (result === "valid") {
    return {
      border: "border-emerald-500/45 bg-emerald-500/[0.06]",
      text: "text-emerald-300",
      label: "ADMIT",
      icon: CheckCircle2,
    };
  }
  if (result === "already_checked_in") {
    return {
      border: "border-amber-400/50 bg-amber-400/[0.06]",
      text: "text-amber-300",
      label: "ALREADY CHECKED IN",
      icon: Clock,
    };
  }
  return {
    border: "border-blood/60 bg-blood/[0.08]",
    text: "text-blood",
    label: result === "rejected" ? "REJECTED" : "INVALID PASS",
    icon: result === "rejected" ? ShieldAlert : XCircle,
  };
}

function resultTime(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function DoorScanner({ initialStats }: { initialStats?: DoorStats | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const pauseUntilRef = useRef(0);
  const recentValidRef = useRef<{ code: string; until: number }>({ code: "", until: 0 });

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [current, setCurrent] = useState<{ code: string; result: CheckInTicket } | null>(null);
  const [history, setHistory] = useState<ScanEntry[]>([]);
  const [stats, setStats] = useState<DoorStats | null>(initialStats ?? null);
  const [refreshing, setRefreshing] = useState(false);

  function stopCamera() {
    try {
      controlsRef.current?.stop();
    } catch {
      // Camera may already have stopped.
    }
    controlsRef.current = null;
    setCameraOn(false);
  }

  useEffect(() => {
    return () => {
      try {
        controlsRef.current?.stop();
      } catch {
        // ignore unmount cleanup errors
      }
    };
  }, []);

  async function refreshStats() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/check-in", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as { stats?: DoorStats | null } | null;
      if (response.ok && payload?.stats) setStats(payload.stats);
    } catch {
      // Keep the last known house count; the next scan refreshes it.
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshStats();
    }, 20000);
    const onFocus = () => {
      void refreshStats();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function checkCode(raw: string, source: "camera" | "manual" = "manual") {
    const value = raw.trim();
    if (!value || busyRef.current) return;
    const now = Date.now();
    if (source === "camera") {
      // Keep the camera live for the next guest, but give the usher a moment
      // to read the result and let the same guest move their phone away.
      if (now < pauseUntilRef.current) return;
      if (recentValidRef.current.code === value && now < recentValidRef.current.until) return;
    }
    if (lastRef.current.code === value && now - lastRef.current.at < 2500) return;
    lastRef.current = { code: value, at: now };

    busyRef.current = true;
    setBusy(true);
    setCameraError("");

    try {
      const response = await fetch("/api/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value }),
      });
      const payload = (await response.json().catch(() => null)) as
        | (CheckInTicket & { error?: string })
        | null;

      if (!response.ok || !payload) {
        pauseUntilRef.current = Date.now() + 1500;
        const result: CheckInTicket = {
          result: "rejected",
          reason: payload?.error ?? "Could not check in this pass.",
        };
        setCurrent({ code: value, result });
        setHistory((previous) =>
          [{ code: value, at: new Date().toISOString(), result }, ...previous].slice(0, 10),
        );
        return;
      }

      const { error: _error, stats: nextStats, ...result } = payload;
      void _error;
      if (nextStats) setStats(nextStats);
      pauseUntilRef.current = Date.now() + CAMERA_PAUSE_MS;
      if (result.result === "valid") {
        recentValidRef.current = { code: value, until: Date.now() + SAME_VALID_IGNORE_MS };
      }
      setCurrent({ code: value, result });
      setCode("");
      setHistory((previous) =>
        [{ code: value, at: new Date().toISOString(), result }, ...previous].slice(0, 10),
      );
    } catch {
      pauseUntilRef.current = Date.now() + 1500;
      setCurrent({
        code: value,
        result: { result: "rejected", reason: "Network error. Check the connection and try again." },
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function startCamera() {
    if (cameraOn || cameraStarting) return;
    setCameraError("");
    setCameraStarting(true);
    try {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader(undefined, {
        delayBetweenScanAttempts: 250,
      });
      const controls = await reader.decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" } } },
        videoRef.current ?? undefined,
        (result) => {
          if (result) void checkCode(result.getText(), "camera");
        },
      );
      controlsRef.current = controls;
      setCameraOn(true);
    } catch {
      setCameraError("Camera could not start. Allow camera access, or type the pass code below.");
      setCameraOn(false);
    } finally {
      setCameraStarting(false);
    }
  }

  const tone = current ? toneFor(current.result.result) : null;
  const ToneIcon = tone?.icon;
  const admittedPercent =
    stats && stats.capacity > 0
      ? Math.min(100, Math.round((stats.admitted / stats.capacity) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="border border-white/12 bg-coal/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${stats ? "bg-emerald-400" : "bg-ash-dark"}`}
              aria-hidden
            />
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              House count · live
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshStats()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ash transition-colors hover:text-bone disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} aria-hidden />
            Refresh
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-px border border-white/10 bg-white/10 sm:grid-cols-3">
          <div className="bg-ink p-4">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Seats left</p>
            <p
              className="mt-2 font-display text-[clamp(2.2rem,5vw,3rem)] leading-none text-bone"
              data-testid="seats-left"
            >
              {stats ? stats.seatsLeft : "—"}
            </p>
            <p className="mt-1.5 text-[10px] text-ash">Not yet admitted</p>
          </div>
          <div className="bg-ink p-4">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Admitted</p>
            <p
              className="mt-2 font-display text-[clamp(2.2rem,5vw,3rem)] leading-none text-emerald-300"
              data-testid="admitted"
            >
              {stats ? stats.admitted : "—"}
            </p>
            <p className="mt-1.5 text-[10px] text-ash">
              {stats ? `of ${stats.capacity} seats` : "Scans update this"}
            </p>
          </div>
          <div className="col-span-2 bg-ink p-4 sm:col-span-1">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ash">Still on sale</p>
            <p className="mt-2 font-display text-[clamp(2.2rem,5vw,3rem)] leading-none text-bone">
              {stats ? stats.seatsAvailable : "—"}
            </p>
            <p className="mt-1.5 text-[10px] text-ash">
              {stats ? `${stats.seatsSold} sold · ${stats.seatsReserved} held` : "Seat inventory"}
            </p>
          </div>
        </div>

        <div className="mt-4 h-1 w-full overflow-hidden bg-white/10" aria-hidden>
          <div
            className="h-full bg-blood transition-[width] duration-500"
            style={{ width: `${admittedPercent}%` }}
          />
        </div>
        <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
          {stats
            ? `${admittedPercent}% of the house admitted · updates with every scan`
            : "Waiting for the live house count"}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          <div className="border border-white/12 bg-coal/40 p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
                Camera scan
              </p>
              <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                {cameraOn ? "Scanning · stays live" : "Idle"}
              </span>
            </div>

            <div className="relative mt-4 aspect-[4/3] overflow-hidden border border-white/10 bg-ink">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-full w-full object-cover ${cameraOn ? "opacity-100" : "opacity-0"}`}
              />
              {!cameraOn ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
                  <ScanLine className="h-8 w-8 text-blood/80" aria-hidden />
                  <p className="max-w-xs text-[12px] leading-relaxed text-bone/50">
                    Point the camera at the QR code on the guest&apos;s pass. Camera permission is
                    required. The camera stays live for the next guest after each scan.
                  </p>
                </div>
              ) : null}
              {cameraOn ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-8 border border-bone/30"
                />
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              {cameraOn ? (
                <button type="button" onClick={stopCamera} className="btn-ghost !px-4 !py-2.5">
                  <CameraOff className="h-3.5 w-3.5" aria-hidden /> Stop camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  disabled={cameraStarting}
                  className="btn-primary !px-4 !py-2.5 disabled:opacity-60"
                >
                  {cameraStarting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Starting
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5" aria-hidden /> Start camera
                    </>
                  )}
                </button>
              )}
              {busy ? (
                <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ash">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Checking pass
                </span>
              ) : null}
            </div>

            {cameraError ? (
              <p
                role="alert"
                className="mt-3 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-[12px] leading-relaxed text-bone/80"
              >
                {cameraError}
              </p>
            ) : null}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void checkCode(code, "manual");
            }}
            className="border border-white/12 bg-coal/40 p-5"
          >
            <label htmlFor="scan-code" className="field-label">
              Or type the pass code
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="scan-code"
                type="text"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="AF10-…"
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                className="field font-mono text-[13px] uppercase tracking-[0.06em]"
              />
              <button
                type="submit"
                disabled={busy || !code.trim()}
                className="btn-primary shrink-0 !px-5 !py-3 disabled:opacity-60"
              >
                Check pass
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-5 lg:col-span-6">
          <div
            className={`border p-5 sm:p-6 ${tone ? tone.border : "border-white/12 bg-coal/40"}`}
            aria-live="polite"
          >
            {current && tone && ToneIcon ? (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p
                      className={`inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] ${tone.text}`}
                    >
                      <ToneIcon className="h-4 w-4" aria-hidden /> {tone.label}
                    </p>
                    <p className="display mt-3 text-[clamp(2rem,4vw,3rem)] leading-[0.9] text-bone">
                      {current.result.attendeeName ?? "Scanned pass"}
                    </p>
                  </div>
                  <span className="shrink-0 border border-white/15 px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                    {current.code}
                  </span>
                </div>

                {current.result.reason ? (
                  <p className="mt-4 text-[13px] leading-relaxed text-bone/80">
                    {current.result.reason}
                  </p>
                ) : null}

                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
                  <div className="col-span-2 border border-white/10 bg-ink/60 p-3.5 sm:col-span-1">
                    <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                      Seat confirmed
                    </dt>
                    <dd
                      className="mt-1.5 font-display text-[1.8rem] leading-none text-bone"
                      data-testid="scan-seat"
                    >
                      {current.result.seatNumber ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                      Category
                    </dt>
                    <dd className="mt-1.5 text-sm text-bone/85">
                      {current.result.ticketCategory ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                      Pass code
                    </dt>
                    <dd className="mt-1.5 break-all font-mono text-[11px] text-bone/85">
                      {current.result.ticketCode ?? current.code}
                    </dd>
                  </div>
                </dl>

                {current.result.checkedInAt || current.result.checkedInBy ? (
                  <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                    {current.result.checkedInAt
                      ? `Checked in ${resultTime(current.result.checkedInAt)}`
                      : ""}
                    {current.result.checkedInBy ? ` · by ${current.result.checkedInBy}` : ""}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <ScanLine className="h-7 w-7 text-blood/70" aria-hidden />
                <p className="display mt-4 text-2xl text-bone">WAITING FOR A PASS.</p>
                <p className="mt-2 max-w-xs text-[12px] leading-relaxed text-bone/50">
                  Scan a QR code or type the pass code. The result appears here.
                </p>
              </div>
            )}
          </div>

          <div className="border border-white/12 bg-coal/40 p-5">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              Recent scans
            </p>
            {history.length === 0 ? (
              <p className="mt-3 text-[12px] text-ash">No scans yet in this session.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/10">
                {history.map((entry, index) => {
                  const entryTone = toneFor(entry.result.result);
                  return (
                    <li
                      key={`${entry.at}-${index}`}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] text-bone/80">
                          {entry.result.attendeeName ?? entry.code}
                        </p>
                        <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                          {entryTone.label} · {resultTime(entry.at) || entry.at}
                          {entry.result.seatNumber ? ` · Seat ${entry.result.seatNumber}` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[8px] uppercase tracking-[0.12em] ${entryTone.text}`}
                      >
                        {entry.result.ticketCode ?? "—"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

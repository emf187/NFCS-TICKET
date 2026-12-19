"use client";

import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  ScanLine,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { CheckInTicket } from "@/lib/types";

interface ScanEntry {
  code: string;
  at: string;
  result: CheckInTicket;
}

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

export function DoorScanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [current, setCurrent] = useState<{ code: string; result: CheckInTicket } | null>(null);
  const [history, setHistory] = useState<ScanEntry[]>([]);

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

  async function checkCode(raw: string) {
    const value = raw.trim();
    if (!value || busyRef.current) return;
    const now = Date.now();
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

      const { error: _error, ...result } = payload;
      void _error;
      stopCamera();
      setCurrent({ code: value, result });
      setCode("");
      setHistory((previous) =>
        [{ code: value, at: new Date().toISOString(), result }, ...previous].slice(0, 10),
      );
    } catch {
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
          if (result) void checkCode(result.getText());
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

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-6">
        <div className="border border-white/12 bg-coal/40 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              Camera scan
            </p>
            <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
              {cameraOn ? "Scanning" : "Idle"}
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
                  Point the camera at the QR code on the customer&apos;s pass. Camera permission is
                  required.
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
            <p role="alert" className="mt-3 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-[12px] leading-relaxed text-bone/80">
              {cameraError}
            </p>
          ) : null}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void checkCode(code);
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
          className={`border p-5 sm:p-6 ${
            tone ? tone.border : "border-white/12 bg-coal/40"
          }`}
          aria-live="polite"
        >
          {current && tone && ToneIcon ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className={`inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] ${tone.text}`}>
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
                <div>
                  <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                    Category
                  </dt>
                  <dd className="mt-1 text-sm text-bone/85">
                    {current.result.ticketCategory ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                    Seat
                  </dt>
                  <dd className="mt-1 text-sm text-bone/85">
                    {current.result.seatNumber ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                    Pass code
                  </dt>
                  <dd className="mt-1 break-all font-mono text-[11px] text-bone/85">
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
                  <li key={`${entry.at}-${index}`} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] text-bone/80">
                        {entry.result.attendeeName ?? entry.code}
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                        {entryTone.label} · {resultTime(entry.at) || entry.at}
                      </p>
                    </div>
                    <span className={`shrink-0 font-mono text-[8px] uppercase tracking-[0.12em] ${entryTone.text}`}>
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
  );
}

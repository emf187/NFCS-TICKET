"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CircleAlert,
  Globe2,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
} from "lucide-react";
import {
  setEventStatusAction,
  updateEventSettingsAction,
} from "@/app/actions/admin";
import { formatMoney } from "@/lib/money";
import type { EventStatus } from "@/lib/types";

export interface EventSettingsValues {
  name: string;
  eventDate: string;
  venue: string;
  address: string;
  city: string;
  description: string;
  capacity: number;
  installmentsEnabled: boolean;
  initialPercent: number;
  installmentCount: number;
  intervalDays: number;
  finalDueDaysBefore: number;
  graceDays: number;
  reservationMinutes: number;
  latePolicy: string;
}

const STATUS_COPY: Record<EventStatus, { label: string; note: string }> = {
  draft: {
    label: "Draft",
    note: "The public site shows the editorial content but no categories are on sale.",
  },
  published: {
    label: "Published",
    note: "The site is live and active categories are open for sale.",
  },
  archived: {
    label: "Archived",
    note: "The event is closed. The public site stops selling entirely.",
  },
};

export function EventSettingsForm({
  initial,
  status,
  seatsGenerated,
}: {
  initial: EventSettingsValues;
  status: EventStatus;
  seatsGenerated: number;
}) {
  const router = useRouter();
  const [values, setValues] = useState<EventSettingsValues>(initial);
  const [baseline, setBaseline] = useState(JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState<EventStatus | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = JSON.stringify(values) !== baseline;

  function update<K extends keyof EventSettingsValues>(key: K, value: EventSettingsValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (values.name.trim().length < 2) {
      setError("Enter the event name.");
      return;
    }
    if (!values.eventDate) {
      setError("Choose the date and start time.");
      return;
    }
    if (values.initialPercent < 1 || values.initialPercent > 99) {
      setError("The deposit must be between 1% and 99%.");
      return;
    }
    if (values.installmentCount < 2) {
      setError("An installment plan needs at least two payments.");
      return;
    }
    setSaving(true);
    try {
      const result = await updateEventSettingsAction(values);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBaseline(JSON.stringify(values));
      setNotice(result.message ?? "Settings saved.");
      router.refresh();
    } catch {
      setError("Could not save the settings. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(next: EventStatus) {
    setError("");
    setNotice("");
    setStatusBusy(next);
    try {
      const result = await setEventStatusAction(next);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(result.message ?? "Status changed.");
      router.refresh();
    } catch {
      setError("Could not change the event status.");
    } finally {
      setStatusBusy(null);
    }
  }

  const remainingPayments = Math.max(1, values.installmentCount - 1);
  const exampleTotalKobo = 10_000_000;
  const exampleDepositKobo = Math.round((exampleTotalKobo * values.initialPercent) / 100);
  const examplePerPaymentKobo = Math.round(
    (exampleTotalKobo - exampleDepositKobo) / remainingPayments,
  );

  return (
    <form onSubmit={save} className="grid gap-8 xl:grid-cols-12 xl:gap-10" noValidate>
      <div className="space-y-7 xl:col-span-8">
        <section className="border border-white/12 bg-coal/25 p-5 sm:p-6">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">01 · Identity</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="event-name" className="field-label">
                Event name
              </label>
              <input
                id="event-name"
                type="text"
                value={values.name}
                onChange={(event) => update("name", event.target.value)}
                className="field"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="event-description" className="field-label">
                Short description
              </label>
              <textarea
                id="event-description"
                rows={3}
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                className="field resize-y"
              />
            </div>
          </div>
        </section>

        <section className="border border-white/12 bg-coal/25 p-5 sm:p-6">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">
            02 · Time & place
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-date" className="field-label">
                Date &amp; start time (Africa/Lagos)
              </label>
              <input
                id="event-date"
                type="datetime-local"
                value={values.eventDate}
                onChange={(event) => update("eventDate", event.target.value)}
                className="field font-mono text-[13px]"
                required
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
                Used by the hero, countdown, details strip, footer and every pass.
              </p>
            </div>
            <div>
              <label htmlFor="event-city" className="field-label">
                City
              </label>
              <input
                id="event-city"
                type="text"
                value={values.city}
                onChange={(event) => update("city", event.target.value)}
                className="field"
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
                Shown in the site header, footer and search metadata.
              </p>
            </div>
            <div>
              <label htmlFor="event-venue" className="field-label">
                Venue
              </label>
              <input
                id="event-venue"
                type="text"
                value={values.venue}
                onChange={(event) => update("venue", event.target.value)}
                placeholder="Venue name"
                className="field"
              />
            </div>
            <div>
              <label htmlFor="event-address" className="field-label">
                Address
              </label>
              <input
                id="event-address"
                type="text"
                value={values.address}
                onChange={(event) => update("address", event.target.value)}
                placeholder="Street, district"
                className="field"
              />
            </div>
          </div>
          <p className="mt-4 border-l-2 border-blood/60 bg-blood/[0.04] px-3.5 py-2.5 text-[10px] leading-relaxed text-ash">
            Location and time are public: they appear on the homepage details strip, the footer,
            the checkout page and every admission pass. Leave venue or address blank and the site
            will show &ldquo;to be announced&rdquo; instead of inventing a place.
          </p>
        </section>

        <section className="border border-white/12 bg-coal/25 p-5 sm:p-6">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">
            03 · The house
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-capacity" className="field-label">
                Venue capacity
              </label>
              <input
                id="event-capacity"
                type="number"
                min={1}
                max={650}
                value={values.capacity}
                onChange={(event) => update("capacity", Number(event.target.value))}
                className="field font-mono"
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
                {seatsGenerated} physical seats exist. Increasing the capacity generates the
                difference; reducing it is refused because seats already exist.
              </p>
            </div>
            <div>
              <label htmlFor="event-hold" className="field-label">
                Seat hold (minutes)
              </label>
              <input
                id="event-hold"
                type="number"
                min={5}
                max={1440}
                value={values.reservationMinutes}
                onChange={(event) => update("reservationMinutes", Number(event.target.value))}
                className="field font-mono"
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
                Unpaid orders release their seats automatically after this window.
              </p>
            </div>
          </div>
        </section>

        <section className="border border-white/12 bg-coal/25 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">
              04 · Installment plan
            </h2>
            <label className="flex cursor-pointer items-center gap-2.5 text-[11px] text-bone/75">
              <input
                type="checkbox"
                checked={values.installmentsEnabled}
                onChange={(event) => update("installmentsEnabled", event.target.checked)}
                className="h-4 w-4 accent-[#B00020]"
              />
              Allow installment checkout
            </label>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="event-deposit" className="field-label">
                Deposit (% of order)
              </label>
              <input
                id="event-deposit"
                type="number"
                min={1}
                max={99}
                value={values.initialPercent}
                onChange={(event) => update("initialPercent", Number(event.target.value))}
                className="field font-mono"
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
                {values.initialPercent}% due today. A deposit does not admit anyone.
              </p>
            </div>
            <div>
              <label htmlFor="event-payments" className="field-label">
                Total number of payments
              </label>
              <input
                id="event-payments"
                type="number"
                min={2}
                max={12}
                value={values.installmentCount}
                onChange={(event) => update("installmentCount", Number(event.target.value))}
                className="field font-mono"
              />
              <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
                One deposit plus {remainingPayments} further payment
                {remainingPayments === 1 ? "" : "s"}.
              </p>
            </div>
            <div>
              <label htmlFor="event-interval" className="field-label">
                Days between payments
              </label>
              <input
                id="event-interval"
                type="number"
                min={1}
                max={365}
                value={values.intervalDays}
                onChange={(event) => update("intervalDays", Number(event.target.value))}
                className="field font-mono"
              />
            </div>
            <div>
              <label htmlFor="event-final" className="field-label">
                Final payment due (days before event)
              </label>
              <input
                id="event-final"
                type="number"
                min={0}
                max={365}
                value={values.finalDueDaysBefore}
                onChange={(event) => update("finalDueDaysBefore", Number(event.target.value))}
                className="field font-mono"
              />
            </div>
            <div>
              <label htmlFor="event-grace" className="field-label">
                Grace period (days)
              </label>
              <input
                id="event-grace"
                type="number"
                min={0}
                max={90}
                value={values.graceDays}
                onChange={(event) => update("graceDays", Number(event.target.value))}
                className="field font-mono"
              />
            </div>
          </div>

          <div className="mt-4 border border-white/10 bg-ink/60 p-3.5">
            <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">Example · ₦100,000 order</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-bone/65">
              {formatMoney(exampleDepositKobo)} deposit today, then {remainingPayments} payment
              {remainingPayments === 1 ? "" : "s"} of about {formatMoney(examplePerPaymentKobo)}{" "}
              every {values.intervalDays} days, last one at least {values.finalDueDaysBefore} days
              before the event.
            </p>
          </div>
        </section>

        <section className="border border-white/12 bg-coal/25 p-5 sm:p-6">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.22em] text-blood">
            05 · Policy copy
          </h2>
          <div className="mt-5">
            <label htmlFor="event-late-policy" className="field-label">
              Missed installment policy
            </label>
            <textarea
              id="event-late-policy"
              rows={4}
              value={values.latePolicy}
              onChange={(event) => update("latePolicy", event.target.value)}
              className="field resize-y"
            />
            <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
              Shown on installment orders. Keep it consistent with the legal refund policy.
            </p>
          </div>
        </section>
      </div>

      <aside className="space-y-4 xl:col-span-4">
        <div className="border border-white/12 bg-coal/30 p-5 xl:sticky xl:top-24">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">Save changes</p>
            {dirty ? (
              <span className="border border-blood/50 px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.14em] text-blood">
                Unsaved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-mono text-[7px] uppercase tracking-[0.14em] text-emerald-300">
                <Check className="h-3 w-3" aria-hidden /> Saved
              </span>
            )}
          </div>

          {notice ? (
            <p role="status" className="mt-3 border border-emerald-500/30 bg-emerald-500/[0.05] px-3 py-2 text-[11px] leading-relaxed text-bone/75">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 border-l-2 border-blood bg-blood/10 px-3 py-2 text-[11px] leading-relaxed text-bone/85">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving || !dirty}
            className="btn-primary mt-4 w-full !py-3 disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden /> Save settings
              </>
            )}
          </button>

          <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-ash">
            <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
            Changes affect new orders immediately. Existing orders keep the schedule they checked
            out with.
          </p>
        </div>

        <div className="border border-white/12 bg-coal/30 p-5">
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-blood" aria-hidden />
            <h2 className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/75">
              Public status
            </h2>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ash">{STATUS_COPY[status].note}</p>
          <div className="mt-4 space-y-2">
            {(["draft", "published", "archived"] as EventStatus[]).map((option) => (
              <button
                key={option}
                type="button"
                disabled={statusBusy !== null || status === option}
                onClick={() => changeStatus(option)}
                className={`flex w-full items-center justify-between gap-3 border px-3.5 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] transition-colors disabled:cursor-default ${
                  status === option
                    ? "border-blood bg-blood/[0.08] text-bone"
                    : "border-white/15 text-ash hover:border-white/35 hover:text-bone"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {option === "published" ? (
                    <Globe2 className="h-3.5 w-3.5" aria-hidden />
                  ) : option === "draft" ? (
                    <Lock className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {STATUS_COPY[option].label}
                </span>
                {statusBusy === option ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : status === option ? (
                  <Check className="h-3.5 w-3.5 text-blood" aria-hidden />
                ) : null}
              </button>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-ash">
            Publishing does not create categories or prices. Those live under Categories.
          </p>
        </div>
      </aside>
    </form>
  );
}

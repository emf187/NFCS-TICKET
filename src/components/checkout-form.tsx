"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CreditCard,
  Loader2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { startCheckout } from "@/app/actions/checkout";
import { buildFixedInstallmentSchedule, type InstallmentDraft } from "@/lib/installments";
import { formatDueDate, formatEventDate } from "@/lib/dates";
import { locationLabel } from "@/lib/event-display";
import { formatMoney } from "@/lib/money";
import type { EventRecord, TicketTypeRecord } from "@/lib/types";

interface AttendeeDraft {
  fullName: string;
  email: string;
  phone: string;
}

export function CheckoutForm({
  event,
  ticketType,
  remaining,
  defaults,
}: {
  event: EventRecord;
  ticketType: TicketTypeRecord;
  remaining: number;
  defaults: AttendeeDraft;
}) {
  const router = useRouter();
  const maxQuantity = Math.max(1, Math.min(8, remaining));
  const [quantity, setQuantity] = useState(1);
  const [plan, setPlan] = useState<"full" | "installment">("full");
  const [attendees, setAttendees] = useState<AttendeeDraft[]>([{ ...defaults }]);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const installmentTotalPerSeat = ticketType.installment_total_kobo;
  const installmentCount = ticketType.installment_count;
  const installmentsAvailable =
    event.installments_enabled &&
    Boolean(installmentTotalPerSeat && installmentTotalPerSeat > 0) &&
    Boolean(installmentCount && installmentCount >= 2);
  const fullTotalKobo = ticketType.price_kobo * quantity;
  const installmentTotalKobo = installmentsAvailable
    ? (installmentTotalPerSeat as number) * quantity
    : 0;
  const totalKobo = plan === "installment" ? installmentTotalKobo : fullTotalKobo;
  const installmentExtraKobo = Math.max(0, installmentTotalKobo - fullTotalKobo);

  const schedule: InstallmentDraft[] | null = useMemo(() => {
    if (!installmentsAvailable || !installmentTotalPerSeat || !installmentCount) {
      return null;
    }
    try {
      return buildFixedInstallmentSchedule({
        totalKobo: installmentTotalPerSeat * quantity,
        count: installmentCount,
        intervalDays: event.installment_interval_days,
        eventDate: event.event_date,
        finalDueDaysBefore: event.installment_final_due_days_before,
      });
    } catch {
      return null;
    }
  }, [
    installmentsAvailable,
    installmentTotalPerSeat,
    installmentCount,
    quantity,
    event.installment_interval_days,
    event.event_date,
    event.installment_final_due_days_before,
  ]);

  const firstInstallmentKobo = schedule?.[0]?.amountDueKobo ?? 0;
  const dueTodayKobo = plan === "installment" ? firstInstallmentKobo : fullTotalKobo;
  const balanceKobo = Math.max(0, totalKobo - dueTodayKobo);

  function setQuantitySafe(next: number) {
    const value = Math.max(1, Math.min(maxQuantity, next));
    setQuantity(value);
    setAttendees((current) => {
      const copy = [...current];
      if (value > copy.length) {
        const first = copy[0] ?? defaults;
        for (let i = copy.length; i < value; i += 1) {
          copy.push({ fullName: "", email: "", phone: "", ...(i === 0 ? first : {}) });
        }
      } else {
        copy.length = value;
      }
      return copy;
    });
  }

  function updateAttendee(index: number, field: keyof AttendeeDraft, value: string) {
    setAttendees((current) =>
      current.map((attendee, i) => (i === index ? { ...attendee, [field]: value } : attendee)),
    );
  }

  async function submit(event_: React.FormEvent) {
    event_.preventDefault();
    setError("");
    if (!accepted) {
      setError("Accept the terms and refund policy to continue.");
      return;
    }
    const missing = attendees.findIndex(
      (attendee) =>
        attendee.fullName.trim().length < 2 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendee.email.trim()) ||
        attendee.phone.trim().length < 7,
    );
    if (missing !== -1) {
      setError(`Complete the details for attendee ${missing + 1}.`);
      return;
    }

    setBusy(true);
    try {
      const result = await startCheckout({
        ticketTypeId: ticketType.id,
        quantity,
        plan,
        attendees: attendees.map((attendee) => ({
          fullName: attendee.fullName.trim(),
          email: attendee.email.trim(),
          phone: attendee.phone.trim(),
        })),
        acceptTerms: true,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.authorizationUrl) {
        window.location.assign(result.authorizationUrl);
        return;
      }
      router.push(`/account/orders/${result.orderId}?payment=retry`);
    } catch {
      setError("The checkout could not start. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative min-h-[100svh] bg-ink pb-24 pt-[110px] sm:pt-[140px]">
      <div className="page-shell">
        <Link
          href="/#tickets"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.2em] text-ash transition-colors hover:text-bone"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All admissions
        </Link>

        <div className="mt-6 flex flex-col justify-between gap-5 border-b border-white/12 pb-8 lg:flex-row lg:items-end">
          <div>
            <p className="eyebrow text-blood">Box office · Checkout</p>
            <h1 className="display mt-4 text-[clamp(2.6rem,6.5vw,5.2rem)] leading-[0.88] text-bone">
              SECURE YOUR
              <br />
              <span className="font-serif font-normal italic tracking-[-0.01em] text-blood">seats.</span>
            </h1>
          </div>
          <div className="lg:text-right">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
              {ticketType.name}
            </p>
            <p className="mt-2 font-display text-2xl text-bone">
              {formatMoney(ticketType.price_kobo)}
              <span className="ml-2 align-middle font-mono text-[9px] uppercase tracking-[0.14em] text-ash">
                full payment
              </span>
            </p>
            {ticketType.installment_total_kobo && ticketType.installment_count ? (
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-blood">
                or {formatMoney(ticketType.installment_total_kobo)} across {ticketType.installment_count} installments
              </p>
            ) : null}
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.16em] text-ash">
              per seat · {formatEventDate(event.event_date)} · {locationLabel(event)}
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-14" noValidate>
          <div className="lg:col-span-7">
            <section aria-labelledby="seats-heading">
              <div className="flex items-end justify-between gap-4">
                <h2 id="seats-heading" className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/70">
                  01 · Seats
                </h2>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                  Maximum 8 per order · {remaining} available
                </p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border border-white/12 bg-coal/40 p-5">
                <div>
                  <p className="text-sm text-bone/75">How many seats?</p>
                  <p className="mt-1 text-[11px] text-ash">
                    Seats are allocated together and held for {event.reservation_minutes} minutes.
                  </p>
                </div>
                <div className="flex items-center border border-white/15">
                  <button
                    type="button"
                    onClick={() => setQuantitySafe(quantity - 1)}
                    disabled={quantity <= 1}
                    aria-label="Decrease seats"
                    className="flex h-11 w-11 items-center justify-center text-bone transition-colors hover:bg-white/5 disabled:opacity-30"
                  >
                    <Minus className="h-4 w-4" aria-hidden />
                  </button>
                  <span className="w-12 text-center font-display text-xl text-bone" aria-live="polite">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantitySafe(quantity + 1)}
                    disabled={quantity >= maxQuantity}
                    aria-label="Increase seats"
                    className="flex h-11 w-11 items-center justify-center text-bone transition-colors hover:bg-white/5 disabled:opacity-30"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
            </section>

            <section aria-labelledby="attendees-heading" className="mt-10">
              <h2 id="attendees-heading" className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/70">
                02 · Who is coming
              </h2>
              <p className="mt-2 text-[12px] leading-relaxed text-ash">
                Each seat needs a named attendee. Their pass and QR code are sent to the email you
                enter here.
              </p>

              <div className="mt-4 space-y-4">
                {attendees.map((attendee, index) => (
                  <fieldset key={index} className="border border-white/12 bg-coal/30 p-5">
                    <legend className="px-2 font-mono text-[8px] uppercase tracking-[0.22em] text-blood">
                      Attendee {String(index + 1).padStart(2, "0")}
                    </legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label htmlFor={`name-${index}`} className="field-label">
                          Full name
                        </label>
                        <input
                          id={`name-${index}`}
                          type="text"
                          autoComplete={index === 0 ? "name" : "off"}
                          required
                          value={attendee.fullName}
                          onChange={(event) => updateAttendee(index, "fullName", event.target.value)}
                          placeholder="Name on the pass"
                          className="field"
                        />
                      </div>
                      <div>
                        <label htmlFor={`email-${index}`} className="field-label">
                          Email
                        </label>
                        <input
                          id={`email-${index}`}
                          type="email"
                          autoComplete={index === 0 ? "email" : "off"}
                          required
                          value={attendee.email}
                          onChange={(event) => updateAttendee(index, "email", event.target.value)}
                          placeholder="pass@example.com"
                          className="field"
                        />
                      </div>
                      <div>
                        <label htmlFor={`phone-${index}`} className="field-label">
                          Phone
                        </label>
                        <input
                          id={`phone-${index}`}
                          type="tel"
                          autoComplete={index === 0 ? "tel" : "off"}
                          required
                          value={attendee.phone}
                          onChange={(event) => updateAttendee(index, "phone", event.target.value)}
                          placeholder="+234 ..."
                          className="field"
                        />
                      </div>
                    </div>
                  </fieldset>
                ))}
              </div>
            </section>

            <section aria-labelledby="plan-heading" className="mt-10">
              <h2 id="plan-heading" className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/70">
                03 · Payment plan
              </h2>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPlan("full")}
                  aria-pressed={plan === "full"}
                  className={`border p-5 text-left transition-colors ${
                    plan === "full"
                      ? "border-blood bg-blood/[0.06]"
                      : "border-white/12 bg-coal/30 hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone">
                      Pay in full
                    </span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        plan === "full" ? "border-blood bg-blood" : "border-white/30"
                      }`}
                    >
                      {plan === "full" ? <Check className="h-2.5 w-2.5 text-white" aria-hidden /> : null}
                    </span>
                  </div>
                  <p className="mt-3 font-display text-2xl text-bone">{formatMoney(fullTotalKobo)}</p>
                  <p className="mt-2 text-[11px] leading-relaxed text-ash">
                    {installmentsAvailable && installmentExtraKobo > 0
                      ? `One payment. Saves ${formatMoney(installmentExtraKobo)} compared with the installment total.`
                      : "One payment. Passes are issued immediately after payment confirmation."}
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!installmentsAvailable}
                  onClick={() => setPlan("installment")}
                  aria-pressed={plan === "installment"}
                  className={`border p-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    plan === "installment"
                      ? "border-blood bg-blood/[0.06]"
                      : "border-white/12 bg-coal/30 hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone">
                      Installments
                    </span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                        plan === "installment" ? "border-blood bg-blood" : "border-white/30"
                      }`}
                    >
                      {plan === "installment" ? <Check className="h-2.5 w-2.5 text-white" aria-hidden /> : null}
                    </span>
                  </div>
                  <p className="mt-3 font-display text-2xl text-bone">
                    {installmentsAvailable ? formatMoney(installmentTotalKobo) : "Closed"}
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-ash">
                    {installmentsAvailable
                      ? `${installmentCount} payments · ${formatMoney(firstInstallmentKobo)} today${installmentExtraKobo > 0 ? ` · ${formatMoney(installmentExtraKobo)} more than paying in full` : ""}. Tickets issue when fully paid.`
                      : "Installment plans are not available for this category."}
                  </p>
                </button>
              </div>

              {plan === "installment" && schedule ? (
                <div className="mt-4 border border-white/12 bg-coal/30">
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
                    <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-ash">
                      Installment schedule
                    </span>
                    <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-bone/70">
                      Total {formatMoney(installmentTotalKobo)}
                    </span>
                  </div>
                  <ol className="divide-y divide-white/10">
                    {schedule.map((item, index) => (
                      <li key={item.sequence} className="flex items-center justify-between gap-4 px-5 py-3">
                        <div className="flex items-baseline gap-3">
                          <span className="font-mono text-[9px] tracking-[0.16em] text-blood">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className="text-[13px] text-bone/80">
                            {index === 0 ? "First installment · today" : formatDueDate(item.dueDate)}
                          </span>
                        </div>
                        <span className="font-mono text-[12px] text-bone">{formatMoney(item.amountDueKobo)}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="border-t border-white/10 px-5 py-3 text-[11px] leading-relaxed text-ash">
                    A {event.installment_grace_days}-day grace period applies to missed payments.
                    Your seat stays reserved while the plan is current. If the plan is not brought
                    up to date after the final due date, it may be cancelled and amounts paid are
                    recorded for refund — never silently kept.
                  </p>
                </div>
              ) : null}
            </section>

            <div className="mt-9 border border-white/12 p-5">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(event) => setAccepted(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#B00020]"
                />
                <span className="text-[12px] leading-relaxed text-bone/65">
                  I accept the{" "}
                  <Link href="/legal/terms" target="_blank" className="text-bone underline decoration-blood underline-offset-2">
                    terms
                  </Link>
                  ,{" "}
                  <Link href="/legal/refunds" target="_blank" className="text-bone underline decoration-blood underline-offset-2">
                    refund policy
                  </Link>{" "}
                  and{" "}
                  <Link href="/legal/privacy" target="_blank" className="text-bone underline decoration-blood underline-offset-2">
                    privacy policy
                  </Link>
                  . I understand that a partial payment does not admit anyone, and that passes are
                  personal and non-transferable.
                </span>
              </label>
            </div>

            {error ? (
              <p role="alert" className="mt-4 border-l-2 border-blood bg-blood/10 px-4 py-3 text-sm leading-relaxed text-bone/85">
                {error}
              </p>
            ) : null}
          </div>

          <aside className="lg:col-span-5">
            <div className="lg:sticky lg:top-28">
              <div className="border border-white/15 bg-coal/50">
                <div className="relative border-b border-white/10 p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono text-[8px] uppercase tracking-[0.24em] text-blood">
                        Order summary
                      </p>
                      <p className="mt-2 font-display text-2xl leading-none text-bone">{ticketType.name}</p>
                    </div>
                    <span className="border border-white/15 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                      {quantity} {quantity === 1 ? "seat" : "seats"}
                    </span>
                  </div>
                  <dl className="mt-6 space-y-2.5 text-[12px]">
                    {plan === "installment" ? (
                      <>
                        <div className="flex justify-between gap-4 text-bone/60">
                          <dt>
                            {formatMoney(ticketType.installment_total_kobo ?? 0)} × {quantity} installment total
                          </dt>
                          <dd className="font-mono text-bone/80">{formatMoney(installmentTotalKobo)}</dd>
                        </div>
                        <div className="flex justify-between gap-4 text-bone/60">
                          <dt>Full-payment price</dt>
                          <dd className="font-mono text-bone/80">
                            {formatMoney(fullTotalKobo)}
                            {installmentExtraKobo > 0 ? (
                              <span className="text-blood"> · +{formatMoney(installmentExtraKobo)}</span>
                            ) : null}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4 text-bone/60">
                          <dt>First payment today</dt>
                          <dd className="font-mono text-bone/80">{formatMoney(dueTodayKobo)}</dd>
                        </div>
                        <div className="flex justify-between gap-4 text-bone/60">
                          <dt>Balance after first payment</dt>
                          <dd className="font-mono text-bone/80">{formatMoney(balanceKobo)}</dd>
                        </div>
                        <div className="flex justify-between gap-4 text-bone/60">
                          <dt>Payments</dt>
                          <dd className="font-mono text-bone/80">{installmentCount} installments</dd>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between gap-4 text-bone/60">
                        <dt>
                          {formatMoney(ticketType.price_kobo)} × {quantity}
                        </dt>
                        <dd className="font-mono text-bone/80">{formatMoney(fullTotalKobo)}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="mt-5 flex items-end justify-between gap-4 border-t border-white/10 pt-5">
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-ash">
                      {plan === "installment" ? "Due today" : "Total"}
                    </span>
                    <span className="font-display text-3xl leading-none text-bone">
                      {formatMoney(dueTodayKobo)}
                    </span>
                  </div>
                </div>

                <div className="p-6">
                  <button
                    type="submit"
                    disabled={busy || remaining === 0}
                    className="btn-primary w-full disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Holding your seats
                      </>
                    ) : (
                      <>
                        Continue to secure payment
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </>
                    )}
                  </button>

                  <div className="mt-4 space-y-2.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                    <p className="flex items-center gap-2">
                      <Lock className="h-3 w-3 shrink-0 text-blood" aria-hidden />
                      Encrypted checkout · Paystack
                    </p>
                    <p className="flex items-center gap-2">
                      <CreditCard className="h-3 w-3 shrink-0 text-blood" aria-hidden />
                      Card · Bank transfer · USSD
                    </p>
                    <p className="flex items-center gap-2">
                      <ShieldCheck className="h-3 w-3 shrink-0 text-blood" aria-hidden />
                      Amount verified on our server
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 border border-white/10 p-5 text-[11px] leading-relaxed text-ash">
                <p>
                  Seats are held for {event.reservation_minutes} minutes while you pay the first
                  payment. If the hold lapses before payment, the seats are released automatically.
                  Once an installment plan starts, the seat stays reserved while the plan is current.
                </p>
                <p>
                  {plan === "installment"
                    ? "Passes are issued only after the full balance is cleared. Until then your receipts and schedule live in your account."
                    : "Passes are emailed to each attendee as soon as the payment is verified by our server."}
                </p>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Loader2, QrCode, ShieldCheck, Ticket } from "lucide-react";
import { claimShopPassAction } from "@/app/actions/shop-claims";

export interface ClaimWindowOption {
  id: string;
  label: string;
  description: string;
  url: string;
}

export function ClaimForm({
  windows,
  defaultWindowId,
  contactEmail,
  configured,
}: {
  windows: ClaimWindowOption[];
  defaultWindowId?: string;
  contactEmail: string;
  configured: boolean;
}) {
  const router = useRouter();
  const initialWindow =
    windows.find((item) => item.id === defaultWindowId)?.id ?? windows[0]?.id ?? "";
  const [windowId, setWindowId] = useState(initialWindow);
  const [reference, setReference] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ reference: string; message: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setPending(null);

    if (!windowId) {
      setError("Choose the payment window you paid through.");
      return;
    }
    if (reference.trim().replace(/\s+/g, "").length < 3) {
      setError("Enter the payment reference from your Paystack receipt.");
      return;
    }
    if (fullName.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address — use the same email you entered on Paystack.");
      return;
    }
    if (phone.trim().length < 7) {
      setError("Enter a valid phone number.");
      return;
    }

    setBusy(true);
    try {
      const result = await claimShopPassAction({
        windowId,
        reference,
        fullName,
        email,
        phone,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.status === "issued") {
        router.push(result.passUrl);
        return;
      }
      setPending({ reference: result.reference, message: result.message });
    } catch {
      setError("The claim could not be submitted. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border border-white/12 bg-coal/60 p-6 sm:p-8">
      <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-blood">
        02 / Claim your pass
      </p>
      <h2 className="display mt-3 text-[clamp(2rem,4vw,3.1rem)] leading-[0.9] text-bone">
        GENERATE MY QR PASS.
      </h2>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-bone/55">
        Enter the payment reference from your Paystack receipt and the details you paid with. We
        verify the payment with Paystack, then issue one personal QR pass for that payment.
      </p>

      {!configured ? (
        <p className="mt-5 border-l-2 border-blood bg-blood/10 px-3.5 py-3 text-[12px] leading-relaxed text-bone/75">
          Online pass issuing is not connected yet. Keep your Paystack receipt and email{" "}
          <a
            href={`mailto:${contactEmail}`}
            className="text-bone underline decoration-blood underline-offset-4"
          >
            {contactEmail}
          </a>{" "}
          so the organiser can issue your pass.
        </p>
      ) : null}

      {pending ? (
        <div
          role="status"
          className="mt-6 border border-blood/45 bg-blood/[0.06] p-5"
        >
          <p className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-bone/85">
            <Clock className="h-3.5 w-3.5 text-blood" aria-hidden /> Claim saved for confirmation
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-bone/65">{pending.message}</p>
          <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ash">
            Reference: <span className="text-bone/80">{pending.reference}</span>
          </p>
          <p className="mt-3 text-[12px] leading-relaxed text-bone/50">
            You can submit the same details and reference again later, or contact{" "}
            <a
              href={`mailto:${contactEmail}`}
              className="text-bone underline decoration-blood underline-offset-4"
            >
              {contactEmail}
            </a>
            .
          </p>
        </div>
      ) : null}

      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <div>
          <label htmlFor="claim-window" className="field-label">
            Payment window used
          </label>
          <select
            id="claim-window"
            value={windowId}
            onChange={(event) => setWindowId(event.target.value)}
            className="field"
            required
          >
            {windows.map((item) => (
              <option key={item.id} value={item.id} className="bg-coal text-bone">
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="claim-reference" className="field-label">
            Paystack payment reference
          </label>
          <input
            id="claim-reference"
            type="text"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Reference from your Paystack receipt"
            autoComplete="off"
            spellCheck={false}
            maxLength={120}
            className="field font-mono text-[13px] tracking-[0.04em]"
            required
          />
          <p className="mt-1.5 text-[10px] leading-relaxed text-ash">
            Find it on your Paystack receipt or confirmation screen. It is not your card number or
            the amount paid.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="claim-name" className="field-label">
              Full name
            </label>
            <input
              id="claim-name"
              type="text"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Name for the pass"
              autoComplete="name"
              maxLength={120}
              className="field"
              required
            />
          </div>
          <div>
            <label htmlFor="claim-email" className="field-label">
              Email address
            </label>
            <input
              id="claim-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
              className="field"
              required
            />
          </div>
          <div>
            <label htmlFor="claim-phone" className="field-label">
              Phone number
            </label>
            <input
              id="claim-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+234…"
              autoComplete="tel"
              maxLength={30}
              className="field"
              required
            />
          </div>
        </div>

        <p className="flex items-start gap-2.5 text-[11px] leading-relaxed text-ash">
          <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
          Use the same email address you entered in the Paystack payment window so the payment can
          be matched to you. One QR pass is issued per successful payment.
        </p>

        {error ? (
          <p
            role="alert"
            className="border-l-2 border-blood bg-blood/10 px-3.5 py-3 text-[12px] leading-relaxed text-bone/85"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={busy}
            className="btn-primary w-full disabled:opacity-60 sm:w-auto"
          >
            {busy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Verifying payment
              </>
            ) : (
              <>
                <QrCode className="h-3.5 w-3.5" aria-hidden /> Generate my QR pass
              </>
            )}
          </button>
          <a
            href={`mailto:${contactEmail}`}
            className="inline-flex items-center justify-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ash underline decoration-white/20 underline-offset-4 transition-colors hover:text-bone"
          >
            <Ticket className="h-3.5 w-3.5" aria-hidden /> Need help? Email the organiser
          </a>
        </div>
      </form>

      <p className="mt-6 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-bone/45">
        Installment plans are not available on the Paystack payment windows yet. Each window payment
        is for a full pass.
      </p>
    </div>
  );
}

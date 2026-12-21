"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Loader2, Mail } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";

export function LoginForm({
  next,
  initialError,
  contactEmail,
}: {
  next: string;
  initialError?: string;
  contactEmail: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState(initialError ?? "");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function sendCode(event?: React.FormEvent) {
    event?.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Sign-in is not configured yet. Add your Supabase keys to the environment.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    const metadata: Record<string, string> = {};
    if (fullName.trim().length >= 2) metadata.full_name = fullName.trim();
    if (phone.trim().length >= 7) metadata.phone = phone.trim();
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        ...(Object.keys(metadata).length ? { data: metadata } : {}),
      },
    });
    setBusy(false);
    if (authError) {
      const rateLimited =
        authError.status === 429 ||
        authError.code === "over_email_send_rate_limit" ||
        authError.code === "over_request_rate_limit" ||
        /rate limit/i.test(authError.message);
      setError(
        rateLimited
          ? "Too many sign-in emails have been requested for this site. Please wait a while and try again."
          : "We could not send the sign-in email. Wait a moment and try again.",
      );
      return;
    }
    setStep("code");
    setCooldown(45);
    window.setTimeout(() => codeRef.current?.focus(), 60);
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Sign-in is not configured yet.");
      return;
    }
    if (!/^\d{6,10}$/.test(code.trim())) {
      setError("Enter the code from the email.");
      return;
    }
    setBusy(true);
    const { data: authData, error: authError } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    if (authError || !authData.user) {
      setBusy(false);
      setError("That code is not valid or has expired. Request a new one.");
      return;
    }
    let destination = next;
    if (next === "/account") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .maybeSingle<{ role: string }>();
      if (profile?.role === "admin") destination = "/admin";
      else if (profile?.role === "staff") destination = "/scan";
    }
    setBusy(false);
    router.replace(destination);
    router.refresh();
  }

  return (
    <div className="w-full max-w-md">
      <div className="border border-white/12 bg-coal/60 p-7 sm:p-9">
        <p className="font-mono text-[9px] uppercase tracking-[0.26em] text-blood">
          {step === "email" ? "Account access" : "One code"}
        </p>
        <h1 className="display mt-4 text-[clamp(2.3rem,6vw,3.4rem)] leading-[0.9] text-bone">
          {step === "email" ? (
            <>
              STEP
              <br />
              <span className="text-blood">INSIDE.</span>
            </>
          ) : (
            <>
              CHECK
              <br />
              <span className="text-blood">YOUR MAIL.</span>
            </>
          )}
        </h1>

        {step === "email" ? (
          <form onSubmit={sendCode} className="mt-7" noValidate>
            <p className="text-sm leading-relaxed text-bone/55">
              Sign in with your email. We send a link and a one-time code — no password to
              remember.
            </p>
            <div className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="field-label">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="field"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="login-name" className="field-label">
                    Full name <span className="normal-case tracking-normal text-ash-dark">(new accounts)</span>
                  </label>
                  <input
                    id="login-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Your full name"
                    maxLength={120}
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="login-phone" className="field-label">
                    Phone <span className="normal-case tracking-normal text-ash-dark">(new accounts)</span>
                  </label>
                  <input
                    id="login-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="+234…"
                    maxLength={30}
                    className="field"
                  />
                </div>
              </div>
            </div>

            {error ? (
              <p role="alert" className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-xs leading-relaxed text-bone/80">
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={busy} className="btn-primary mt-6 w-full disabled:opacity-60">
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Sending
                </>
              ) : (
                <>
                  Send my sign-in link
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </>
              )}
            </button>

            <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-ash">
              <Mail className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
              If this is your first visit, an account is created automatically. Buying a ticket
              requires a verified email because that is where your pass is sent.
            </p>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="mt-7" noValidate>
            <p className="text-sm leading-relaxed text-bone/55">
              We sent a link and a one-time code to{" "}
              <span className="text-bone">{email.trim().toLowerCase()}</span>. Open the link, or
              enter the code here.
            </p>
            <div className="mt-6">
              <label htmlFor="code" className="field-label">
                Sign-in code
              </label>
              <input
                ref={codeRef}
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6,10}"
                maxLength={10}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="00000000"
                className="field text-center font-mono text-2xl tracking-[0.4em]"
              />
            </div>

            {error ? (
              <p role="alert" className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-xs leading-relaxed text-bone/80">
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={busy} className="btn-primary mt-6 w-full disabled:opacity-60">
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Verifying
                </>
              ) : (
                <>
                  Enter my account
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </>
              )}
            </button>

            <div className="mt-5 flex items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-[0.16em]">
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setError("");
                }}
                className="inline-flex items-center gap-2 text-ash transition-colors hover:text-bone"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden /> Change email
              </button>
              <button
                type="button"
                disabled={busy || cooldown > 0}
                onClick={() => sendCode()}
                className="text-bone/70 transition-colors hover:text-bone disabled:text-ash-dark"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}
      </div>

      <p className="mt-5 text-center font-mono text-[9px] uppercase tracking-[0.18em] text-ash">
        Trouble signing in?{" "}
        <a
          href={`mailto:${contactEmail}`}
          className="text-bone underline decoration-blood decoration-1 underline-offset-4"
        >
          Contact the organiser
        </a>
      </p>
      <p className="mt-3 text-center text-[11px] text-ash-dark">
        By continuing you agree to the{" "}
        <Link href="/legal/terms" className="underline underline-offset-2 hover:text-bone">
          terms
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy" className="underline underline-offset-2 hover:text-bone">
          privacy policy
        </Link>
        .
      </p>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, KeyRound, Loader2, Mail, UserPlus } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Method = "code" | "password";
type BusyAction = "" | "code" | "verify" | "signin" | "signup";

function isRateLimited(error: { status?: number; code?: string; message?: string }): boolean {
  return (
    error.status === 429 ||
    error.code === "over_email_send_rate_limit" ||
    error.code === "over_request_rate_limit" ||
    /rate limit/i.test(error.message ?? "")
  );
}

export function LoginForm({
  next,
  initialError,
  contactEmail,
  passwordEnabled = false,
}: {
  next: string;
  initialError?: string;
  contactEmail: string;
  passwordEnabled?: boolean;
}) {
  const router = useRouter();
  // While password access is switched on, lead with it: email codes cannot
  // reach every inbox until the sending domain is verified.
  const [method, setMethod] = useState<Method>(passwordEnabled ? "password" : "code");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState(initialError ?? "");
  const [busy, setBusy] = useState<BusyAction>("");
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  const isBusy = busy !== "";
  const isCodeStep = step === "code" && method === "code";

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function switchMethod(nextMethod: Method) {
    setMethod(nextMethod);
    setStep("email");
    setCode("");
    setError("");
  }

  function enterAccount() {
    router.replace(next);
    router.refresh();
  }

  async function sendCode(event?: React.FormEvent) {
    event?.preventDefault();
    if (isBusy) return;
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Sign-in is not configured yet. Add your Supabase keys to the environment.");
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy("code");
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
    setBusy("");
    if (authError) {
      setError(
        isRateLimited(authError)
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
    setBusy("verify");
    const { error: authError } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    setBusy("");
    if (authError) {
      setError("That code is not valid or has expired. Request a new one.");
      return;
    }
    enterAccount();
  }

  async function signInWithPassword(event: React.FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Sign-in is not configured yet.");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setBusy("signin");
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setBusy("");
    if (authError) {
      if (isRateLimited(authError)) {
        setError("Too many attempts. Wait a moment and try again.");
      } else if (
        authError.code === "email_not_confirmed" ||
        /not confirmed/i.test(authError.message)
      ) {
        setError("Confirm your email address first, or sign in with an Email code.");
      } else {
        setError(
          "That email and password don’t match an account. Check them, or create a new account below if you have not set a password yet.",
        );
      }
      return;
    }
    enterAccount();
  }

  async function createAccountWithPassword() {
    if (isBusy) return;
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Sign-in is not configured yet.");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (fullName.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (phone.trim().length > 0 && phone.trim().length < 7) {
      setError("Enter a valid phone number, or leave it blank.");
      return;
    }
    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    setBusy("signup");
    const metadata: Record<string, string> = { full_name: fullName.trim() };
    if (phone.trim().length >= 7) metadata.phone = phone.trim();
    const { data, error: authError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: metadata },
    });
    setBusy("");
    if (authError) {
      if (isRateLimited(authError)) {
        setError("Too many attempts. Wait a moment and try again.");
      } else if (
        authError.code === "user_already_exists" ||
        /already|registered|exists/i.test(authError.message)
      ) {
        setError("An account with this email already exists. Sign in with its password — or, if you haven’t set one yet, create an account with a different email.");
      } else if (authError.code === "weak_password" || /password/i.test(authError.message)) {
        setError("Use a stronger password with at least 8 characters.");
      } else {
        setError("We could not create the account. Wait a moment and try again.");
      }
      return;
    }
    if (!data.session) {
      setError(
        "Account created. Check your email to confirm it, then sign in with your password.",
      );
      return;
    }
    enterAccount();
  }

  return (
    <div className="w-full max-w-md">
      <div className="border border-white/12 bg-coal/60 p-7 sm:p-9">
        <p className="font-mono text-[9px] uppercase tracking-[0.26em] text-blood">
          {isCodeStep
            ? "One code"
            : method === "password" && passwordEnabled
              ? "Password access"
              : "Account access"}
        </p>
        <h1 className="display mt-4 text-[clamp(2.3rem,6vw,3.4rem)] leading-[0.9] text-bone">
          {isCodeStep ? (
            <>
              CHECK
              <br />
              <span className="text-blood">YOUR MAIL.</span>
            </>
          ) : (
            <>
              STEP
              <br />
              <span className="text-blood">INSIDE.</span>
            </>
          )}
        </h1>

        {passwordEnabled && !isCodeStep ? (
          <div
            role="group"
            aria-label="Sign-in method"
            className="mt-5 grid grid-cols-2 gap-1 border border-white/12 bg-ink/50 p-1 font-mono text-[9px] uppercase tracking-[0.2em]"
          >
            <button
              type="button"
              aria-pressed={method === "code"}
              onClick={() => switchMethod("code")}
              className={`px-3 py-2.5 transition-colors ${
                method === "code" ? "bg-blood text-bone" : "text-ash hover:text-bone"
              }`}
            >
              Email code
            </button>
            <button
              type="button"
              aria-pressed={method === "password"}
              onClick={() => switchMethod("password")}
              className={`px-3 py-2.5 transition-colors ${
                method === "password" ? "bg-blood text-bone" : "text-ash hover:text-bone"
              }`}
            >
              Password
            </button>
          </div>
        ) : null}

        {method === "password" && passwordEnabled ? (
          <form onSubmit={signInWithPassword} className="mt-6" noValidate>
            <p className="text-sm leading-relaxed text-bone/55">
              Sign in with your email and password — or create an account with any email and
              start straight away.
            </p>
            <div className="mt-6 space-y-4">
              <div>
                <label htmlFor="password-email" className="field-label">
                  Email address
                </label>
                <input
                  id="password-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="field"
                />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="font-mono text-[9px] uppercase tracking-[0.22em] text-ash"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-pressed={showPassword}
                    className="font-mono text-[9px] uppercase tracking-[0.16em] text-ash transition-colors hover:text-bone"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Your password"
                  className="field"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="password-name" className="field-label">
                    Full name{" "}
                    <span className="normal-case tracking-normal text-ash-dark">
                      (new accounts)
                    </span>
                  </label>
                  <input
                    id="password-name"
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
                  <label htmlFor="password-phone" className="field-label">
                    Phone{" "}
                    <span className="normal-case tracking-normal text-ash-dark">
                      (new accounts)
                    </span>
                  </label>
                  <input
                    id="password-phone"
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
              <p
                role="alert"
                className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-xs leading-relaxed text-bone/80"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isBusy}
              className="btn-primary mt-6 w-full disabled:opacity-60"
            >
              {busy === "signin" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Signing in
                </>
              ) : (
                <>
                  Sign in with password
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </>
              )}
            </button>
            <button
              type="button"
              onClick={createAccountWithPassword}
              disabled={isBusy}
              className="btn-ghost mt-3 w-full disabled:opacity-60"
            >
              {busy === "signup" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Creating account
                </>
              ) : (
                <>
                  Create a new account
                  <UserPlus className="h-3.5 w-3.5" aria-hidden />
                </>
              )}
            </button>

            <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-ash">
              <KeyRound className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
              New passwords need at least 8 characters. If you’ve only signed in with email
              codes before, use the Email code tab instead.
            </p>
          </form>
        ) : step === "email" ? (
          <form onSubmit={sendCode} className="mt-7" noValidate>
            <p className="text-sm leading-relaxed text-bone/55">
              Sign in with your email. We send a link and a one-time code — no password to
              remember.
            </p>
            {passwordEnabled ? (
              <p className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-xs leading-relaxed text-bone/80">
                Email codes aren’t yet reaching every inbox. To try the site now,{" "}
                <button
                  type="button"
                  onClick={() => switchMethod("password")}
                  className="underline decoration-blood decoration-1 underline-offset-2 hover:text-bone"
                >
                  switch to Password
                </button>{" "}
                and create an account with any email.
              </p>
            ) : null}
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
                    Full name{" "}
                    <span className="normal-case tracking-normal text-ash-dark">
                      (new accounts)
                    </span>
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
                    Phone{" "}
                    <span className="normal-case tracking-normal text-ash-dark">
                      (new accounts)
                    </span>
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
              <p
                role="alert"
                className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-xs leading-relaxed text-bone/80"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isBusy}
              className="btn-primary mt-6 w-full disabled:opacity-60"
            >
              {busy === "code" ? (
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
              <p
                role="alert"
                className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2.5 text-xs leading-relaxed text-bone/80"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isBusy}
              className="btn-primary mt-6 w-full disabled:opacity-60"
            >
              {busy === "verify" ? (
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
                disabled={isBusy || cooldown > 0}
                onClick={() => sendCode()}
                className="text-bone/70 transition-colors hover:text-bone disabled:text-ash-dark"
              >
                {busy === "code"
                  ? "Sending…"
                  : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : "Resend code"}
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

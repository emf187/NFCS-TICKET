"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  LogIn,
  Mail,
  ScanLine,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { addUsherAction, revokeUsherAction } from "@/app/actions/ushers";
import { formatDateTime } from "@/lib/dates";
import type { UsherRow } from "@/lib/ushers";

export function UsherManager({
  initialUshers,
  limit,
}: {
  initialUshers: UsherRow[];
  limit: number;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const ushers = initialUshers;
  const full = ushers.length >= limit;

  async function addUsher(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (full) {
      setError(`All ${limit} usher accounts are already assigned. Revoke one first.`);
      return;
    }
    setBusy("add");
    try {
      const result = await addUsherAction({ fullName, email });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(result.message ?? "Usher added.");
      setFullName("");
      setEmail("");
      router.refresh();
    } catch {
      setError("Could not add the usher. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function revoke(profileId: string) {
    setError("");
    setNotice("");
    setBusy(profileId);
    try {
      const result = await revokeUsherAction(profileId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(result.message ?? "Scanner access revoked.");
      setConfirmId(null);
      router.refresh();
    } catch {
      setError("Could not revoke access. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <section className="border border-white/12 bg-coal/40 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              Usher accounts
            </p>
            <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
              {ushers.length} of {limit} used
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: limit }).map((_, index) => {
              const person = ushers[index];
              return (
                <div
                  key={index}
                  className={`min-w-0 border px-3 py-3 ${
                    person ? "border-blood/45 bg-blood/[0.06]" : "border-dashed border-white/12"
                  }`}
                >
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ash">
                    Slot {String(index + 1).padStart(2, "0")}
                  </p>
                  <p
                    className={`mt-1.5 truncate text-[11px] ${
                      person ? "text-bone/85" : "text-ash-dark"
                    }`}
                  >
                    {person ? person.fullName || person.email : "Open"}
                  </p>
                </div>
              );
            })}
          </div>

          <form onSubmit={addUsher} className="mt-6" noValidate>
            <p className="text-sm leading-relaxed text-bone/55">
              Add an usher by Gmail address. They sign in with a one-time code sent to that inbox
              — no password to create or share.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="usher-name" className="field-label">
                  Full name
                </label>
                <input
                  id="usher-name"
                  type="text"
                  autoComplete="off"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Usher full name"
                  maxLength={120}
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="usher-email" className="field-label">
                  Gmail address
                </label>
                <input
                  id="usher-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@gmail.com"
                  maxLength={254}
                  className="field"
                />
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
            {notice ? (
              <p
                role="status"
                className="mt-4 border-l-2 border-emerald-500/60 bg-emerald-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-bone/85"
              >
                {notice}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy !== null || full}
              className="btn-primary mt-5 w-full disabled:opacity-60"
            >
              {busy === "add" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Adding usher
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5" aria-hidden /> Add usher account
                </>
              )}
            </button>
            {full ? (
              <p className="mt-3 text-[11px] leading-relaxed text-ash">
                All {limit} usher slots are in use. Revoke one below to add someone else.
              </p>
            ) : null}
          </form>
        </section>

        <section className="border border-white/12 bg-coal/40 p-5 sm:p-6">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
            Active ushers
          </p>
          {ushers.length === 0 ? (
            <p className="mt-3 text-[12px] leading-relaxed text-ash">
              No usher accounts yet. Add up to {limit} Gmail addresses above.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/10">
              {ushers.map((person) => (
                <li
                  key={person.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-bone/85">{person.fullName || "Usher"}</p>
                    <p className="mt-0.5 break-all text-[11px] text-ash">{person.email}</p>
                    <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                      {person.lastSignInAt
                        ? `Last signed in ${formatDateTime(person.lastSignInAt)}`
                        : "Awaiting first sign-in"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {confirmId === person.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void revoke(person.id)}
                          disabled={busy !== null}
                          className="btn-primary !px-3 !py-2.5 disabled:opacity-60"
                        >
                          {busy === person.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                          ) : (
                            <UserMinus className="h-3.5 w-3.5" aria-hidden />
                          )}
                          Confirm revoke
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          disabled={busy !== null}
                          className="btn-ghost !px-3 !py-2.5 disabled:opacity-60"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(person.id)}
                        disabled={busy !== null}
                        className="btn-ghost !px-3 !py-2.5 disabled:opacity-60"
                      >
                        <UserMinus className="h-3.5 w-3.5" aria-hidden /> Revoke
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="space-y-5 lg:col-span-5">
        <section className="border border-white/12 bg-coal/40 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blood" aria-hidden />
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              How ushers sign in
            </p>
          </div>
          <ol className="mt-4 space-y-3 text-[12px] leading-relaxed text-bone/65">
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">01</span>
              <span>
                They open <span className="break-all text-bone">www.nfcs-ticket.app/login</span> on
                their phone.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">02</span>
              <span>
                They enter the Gmail address you added and tap{" "}
                <span className="text-bone">Send my sign-in link</span>.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-[10px] text-blood">03</span>
              <span>
                The 8-digit code arrives in that inbox. Entering it takes them straight to the
                door scanner.
              </span>
            </li>
          </ol>
          <p className="mt-4 flex items-start gap-2 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-ash">
            <LogIn className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
            <span>
              A usher who is not signed in can also open{" "}
              <span className="whitespace-nowrap text-bone/80">/scan</span> directly — they will be
              asked to sign in and then returned to the scanner.
            </span>
          </p>
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ash">
            <Mail className="mt-px h-3.5 w-3.5 shrink-0 text-blood" aria-hidden />
            Ushers can only scan passes, confirm seat numbers and see the live seats-left count.
            Orders, revenue, settings and categories stay admin-only.
          </p>
        </section>

        <section className="border border-white/12 bg-coal/40 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-blood" aria-hidden />
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-bone/70">
              At the gate
            </p>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-bone/65">
            Every scan checks the pass against the database, confirms the seat number, admits one
            person once, and updates the live count of seats left in the house. Repeat scans are
            flagged, never admitted twice.
          </p>
          <Link href="/scan" className="btn-ghost mt-4 w-full !py-3">
            <ScanLine className="h-3.5 w-3.5" aria-hidden /> Open door scanner
          </Link>
        </section>
      </aside>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { updateProfileAction } from "@/app/actions/checkout";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [name, setName] = useState(fullName);
  const [phoneNumber, setPhoneNumber] = useState(phone);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await updateProfileAction({ fullName: name, phone: phoneNumber });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessage(result.message ?? "Saved.");
    } catch {
      setError("Could not save your profile. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-lg" noValidate>
      <div className="space-y-4">
        <div>
          <label htmlFor="full-name" className="field-label">
            Full name
          </label>
          <input
            id="full-name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="phone" className="field-label">
            Phone
          </label>
          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            required
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            placeholder="+234 ..."
            className="field"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2 text-xs text-bone/80">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-4 border-l-2 border-emerald-500/60 bg-emerald-500/[0.06] px-3 py-2 text-xs text-bone/80">
          {message}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className="btn-primary mt-6 disabled:opacity-60">
        {busy ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving
          </>
        ) : (
          "Save profile"
        )}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Pause, Pencil, Play, Plus, X } from "lucide-react";
import {
  createTicketTypeAction,
  toggleTicketTypeAction,
  updateTicketTypeAction,
} from "@/app/actions/admin";
import { splitInstallmentAmounts } from "@/lib/installments";
import { formatMoney, koboToNairaInput, nairaToKobo } from "@/lib/money";
import type { TicketTypeAvailability } from "@/lib/types";

interface EventSummary {
  capacity: number;
  installmentsEnabled: boolean;
}

interface Draft {
  name: string;
  price: string;
  installmentTotal: string;
  installmentCount: string;
  capacity: string;
  description: string;
  benefits: string;
  sortOrder: string;
  isActive: boolean;
}

const blank: Draft = {
  name: "",
  price: "",
  installmentTotal: "",
  installmentCount: "2",
  capacity: "",
  description: "",
  benefits: "",
  sortOrder: "0",
  isActive: true,
};

function installmentFields(draft: Draft): {
  installmentTotalKobo: number | null;
  installmentCount: number | null;
} {
  if (!draft.installmentTotal.trim()) {
    return { installmentTotalKobo: null, installmentCount: null };
  }
  const total = nairaToKobo(draft.installmentTotal);
  if (total <= 0) return { installmentTotalKobo: null, installmentCount: null };
  return { installmentTotalKobo: total, installmentCount: Number(draft.installmentCount) };
}

function toDraft(type: TicketTypeAvailability): Draft {
  return {
    name: type.name,
    price: koboToNairaInput(type.price_kobo),
    installmentTotal:
      type.installment_total_kobo && type.installment_total_kobo > 0
        ? koboToNairaInput(type.installment_total_kobo)
        : "",
    installmentCount: type.installment_count ? String(type.installment_count) : "2",
    capacity: String(type.capacity),
    description: type.description ?? "",
    benefits: type.benefits.join("\n"),
    sortOrder: String(type.sort_order),
    isActive: type.is_active,
  };
}

function TypeForm({
  initial,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  initial: Draft;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (draft: Draft) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (draft.name.trim().length < 2) {
      setError("Enter a category name.");
      return;
    }
    const priceKobo = nairaToKobo(draft.price);
    if (priceKobo <= 0) {
      setError("Enter a price greater than zero.");
      return;
    }
    if (draft.installmentTotal.trim()) {
      const installmentTotalKobo = nairaToKobo(draft.installmentTotal);
      const installmentCount = Number(draft.installmentCount);
      if (installmentTotalKobo <= 0) {
        setError("Enter a valid installment total, or leave it blank.");
        return;
      }
      if (!Number.isInteger(installmentCount) || installmentCount < 2 || installmentCount > 12) {
        setError("Installment plans need 2 to 12 payments.");
        return;
      }
      if (installmentTotalKobo < priceKobo) {
        setError("The installment total cannot be less than the full-payment price.");
        return;
      }
    }
    const capacity = Number(draft.capacity);
    if (!Number.isInteger(capacity) || capacity < 1) {
      setError("Enter a seat capacity of at least 1.");
      return;
    }
    setBusy(true);
    const message = await onSubmit(draft);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    setDraft(blank);
  }

  const previewTotalKobo = nairaToKobo(draft.installmentTotal);
  const previewCount = Number(draft.installmentCount);
  let previewAmounts: number[] = [];
  if (previewTotalKobo > 0 && Number.isInteger(previewCount) && previewCount >= 2 && previewCount <= 12) {
    try {
      previewAmounts = splitInstallmentAmounts(previewTotalKobo, previewCount);
    } catch {
      previewAmounts = [];
    }
  }

  return (
    <form onSubmit={submit} className="border border-white/15 bg-coal/40 p-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="field-label" htmlFor="type-name">Category name</label>
          <input
            id="type-name"
            type="text"
            required
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
            placeholder="e.g. Stalls, Balcony, Front Row"
            className="field"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="type-price">Full payment price per seat (₦)</label>
          <input
            id="type-price"
            type="text"
            inputMode="decimal"
            required
            value={draft.price}
            onChange={(event) => update("price", event.target.value)}
            placeholder="0"
            className="field font-mono"
          />
          <p className="mt-1.5 text-[10px] text-ash">
            {draft.price ? formatMoney(nairaToKobo(draft.price)) : "Stored as integer kobo."}
          </p>
        </div>
        <div>
          <label className="field-label" htmlFor="type-installment-total">
            Installment total per seat (₦)
          </label>
          <input
            id="type-installment-total"
            type="text"
            inputMode="decimal"
            value={draft.installmentTotal}
            onChange={(event) => update("installmentTotal", event.target.value)}
            placeholder="Leave blank to disable installments"
            className="field font-mono"
          />
          <p className="mt-1.5 text-[10px] text-ash">
            {previewTotalKobo > 0
              ? `${formatMoney(previewTotalKobo)} total if paid by installments.`
              : "Blank = full payment only for this category."}
          </p>
        </div>
        <div>
          <label className="field-label" htmlFor="type-installment-count">Number of payments</label>
          <input
            id="type-installment-count"
            type="number"
            min={2}
            max={12}
            value={draft.installmentCount}
            onChange={(event) => update("installmentCount", event.target.value)}
            disabled={!draft.installmentTotal.trim()}
            className="field font-mono disabled:opacity-40"
          />
          <p className="mt-1.5 text-[10px] text-ash">
            The final payment automatically absorbs any kobo rounding difference.
          </p>
        </div>
        {previewAmounts.length ? (
          <div className="border border-blood/25 bg-blood/[0.04] px-4 py-3 sm:col-span-2">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-blood">
              Schedule preview · {previewAmounts.length} payments
            </p>
            <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-bone/80">
              {previewAmounts.map((amount) => formatMoney(amount)).join(" + ")} ={" "}
              {formatMoney(previewTotalKobo)}
            </p>
          </div>
        ) : null}
        <div>
          <label className="field-label" htmlFor="type-capacity">Category capacity</label>
          <input
            id="type-capacity"
            type="number"
            min={1}
            max={500}
            required
            value={draft.capacity}
            onChange={(event) => update("capacity", event.target.value)}
            placeholder="0"
            className="field font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label" htmlFor="type-description">Description</label>
          <textarea
            id="type-description"
            rows={2}
            value={draft.description}
            onChange={(event) => update("description", event.target.value)}
            placeholder="One or two lines shown on the ticket card."
            className="field resize-y"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label" htmlFor="type-benefits">
            Benefits — one per line
          </label>
          <textarea
            id="type-benefits"
            rows={3}
            value={draft.benefits}
            onChange={(event) => update("benefits", event.target.value)}
            placeholder={"Reserved seat\nProgramme included"}
            className="field resize-y"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="type-sort">Sort order</label>
          <input
            id="type-sort"
            type="number"
            min={0}
            max={1000}
            value={draft.sortOrder}
            onChange={(event) => update("sortOrder", event.target.value)}
            className="field font-mono"
          />
        </div>
        <div className="flex items-end">
          <label className="flex cursor-pointer items-center gap-3 pb-3 text-[12px] text-bone/75">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(event) => update("isActive", event.target.checked)}
              className="h-4 w-4 accent-[#B00020]"
            />
            On sale immediately
          </label>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-4 border-l-2 border-blood bg-blood/10 px-3 py-2 text-[11px] text-bone/80">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn-primary !px-4 !py-3 disabled:opacity-60">
          {busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden /> {submitLabel}
            </>
          )}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost !px-4 !py-3">
          <X className="h-3.5 w-3.5" aria-hidden /> Cancel
        </button>
      </div>
    </form>
  );
}

export function TicketTypeManager({
  types,
  event,
}: {
  types: TicketTypeAvailability[];
  event: EventSummary;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(types.length === 0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function create(draft: Draft): Promise<string | null> {
    const result = await createTicketTypeAction({
      name: draft.name.trim(),
      priceKobo: nairaToKobo(draft.price),
      ...installmentFields(draft),
      capacity: Number(draft.capacity),
      description: draft.description.trim(),
      benefits: draft.benefits
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 8),
      isActive: draft.isActive,
      sortOrder: Number(draft.sortOrder) || 0,
    });
    if (!result.ok) return result.error;
    setNotice(result.message ?? "Category created.");
    setCreating(false);
    router.refresh();
    return null;
  }

  async function save(id: string, draft: Draft): Promise<string | null> {
    const result = await updateTicketTypeAction(id, {
      name: draft.name.trim(),
      priceKobo: nairaToKobo(draft.price),
      ...installmentFields(draft),
      capacity: Number(draft.capacity),
      description: draft.description.trim(),
      benefits: draft.benefits
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 8),
      isActive: draft.isActive,
      sortOrder: Number(draft.sortOrder) || 0,
    });
    if (!result.ok) return result.error;
    setNotice(result.message ?? "Category saved.");
    setEditingId(null);
    router.refresh();
    return null;
  }

  async function toggle(type: TicketTypeAvailability) {
    setTogglingId(type.id);
    const result = await toggleTicketTypeAction(type.id, !type.is_active);
    setTogglingId(null);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }
    setNotice(result.message ?? "Updated.");
    router.refresh();
  }

  return (
    <div>
      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 border border-emerald-500/30 bg-emerald-500/[0.04] px-4 py-2.5">
          <p className="text-[12px] text-bone/80">{notice}</p>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss" className="text-ash hover:text-bone">
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[12px] leading-relaxed text-ash">
          Set each category&apos;s full-payment price, installment total and number of payments.
          Installment amounts are split in integer kobo, with the final payment absorbing rounding.
          Changes appear on the public site immediately. Venue capacity: {event.capacity} seats.
          {event.installmentsEnabled ? " Installment plans are enabled." : " Installment plans are switched off in Settings."}
        </p>
        {!creating ? (
          <button type="button" onClick={() => setCreating(true)} className="btn-primary !px-4 !py-3">
            <Plus className="h-3.5 w-3.5" aria-hidden /> New category
          </button>
        ) : null}
      </div>

      {creating ? (
        <div className="mt-5">
          <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.2em] text-blood">
            {types.length === 0 ? "Create the first category" : "New category"}
          </p>
          <TypeForm
            initial={blank}
            submitLabel="Create category"
            onCancel={() => setCreating(false)}
            onSubmit={create}
          />
        </div>
      ) : null}

      {types.length === 0 && !creating ? (
        <p className="mt-6 border border-dashed border-white/15 p-6 text-center text-[12px] text-ash">
          No categories exist. The public site is showing the “admissions soon” state.
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {types.map((type) => (
            <li key={type.id} className="border border-white/12 bg-coal/20">
              <div className="grid gap-5 p-5 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-xl leading-none text-bone">{type.name}</p>
                    <span
                      className={`border px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.14em] ${
                        type.is_active ? "border-emerald-500/40 text-emerald-300" : "border-white/15 text-ash"
                      }`}
                    >
                      {type.is_active ? "On sale" : "Paused"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-ash">
                    {type.description || "No description"} · sort {type.sort_order}
                  </p>
                  {type.benefits.length ? (
                    <p className="mt-1.5 text-[10px] text-ash-dark">{type.benefits.join(" · ")}</p>
                  ) : null}
                </div>
                <div className="sm:col-span-3">
                  <p className="font-display text-2xl text-bone">{formatMoney(type.price_kobo)}</p>
                  <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ash">
                    full payment · per seat
                  </p>
                  <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-blood">
                    {type.installment_total_kobo && type.installment_count
                      ? `or ${formatMoney(type.installment_total_kobo)} · ${type.installment_count} payments`
                      : "no installments"}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-bone/70">
                    {type.sold} / {type.capacity} committed
                  </p>
                  <div className="mt-2 h-px w-full bg-white/10">
                    <div
                      className="h-px bg-blood"
                      style={{ width: `${Math.min(100, type.sold / Math.max(1, type.capacity) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ash">
                    {type.remaining} remaining
                  </p>
                </div>
                <div className="flex items-center gap-2 sm:col-span-2 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setEditingId(editingId === type.id ? null : type.id)}
                    className="inline-flex h-9 items-center gap-1.5 border border-white/15 px-3 font-mono text-[8px] uppercase tracking-[0.12em] text-bone/70 transition-colors hover:border-blood hover:text-bone"
                  >
                    <Pencil className="h-3 w-3" aria-hidden /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={togglingId === type.id}
                    onClick={() => toggle(type)}
                    aria-label={type.is_active ? `Pause ${type.name}` : `Resume ${type.name}`}
                    className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-bone/60 transition-colors hover:border-blood hover:text-bone disabled:opacity-40"
                  >
                    {togglingId === type.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : type.is_active ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden />
                    )}
                  </button>
                </div>
              </div>

              {editingId === type.id ? (
                <div className="border-t border-white/10 p-5">
                  <TypeForm
                    initial={toDraft(type)}
                    submitLabel="Save changes"
                    onCancel={() => setEditingId(null)}
                    onSubmit={(draft) => save(type.id, draft)}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 border border-white/10 p-5 text-[11px] leading-relaxed text-ash">
        <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-bone/70">Rules</p>
        <ul className="mt-3 space-y-1.5">
          <li>· A category cannot be sold beyond its capacity or the venue capacity.</li>
          <li>· Capacities cannot be cut below seats already committed on live orders.</li>
          <li>· Pausing a category immediately removes it from public sale; existing orders stand.</li>
          <li>· Every change is written to the audit log with your admin account.</li>
        </ul>
      </div>
    </div>
  );
}

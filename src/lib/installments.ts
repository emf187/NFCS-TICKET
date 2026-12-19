/**
 * Pure installment schedule engine.
 *
 * The server builds a schedule here, then the database RPC validates the
 * totals and dates before persisting it. No client ever supplies amounts that
 * are trusted — the ticket price always comes from the database.
 */

export const DAY_MS = 86_400_000;

export interface InstallmentDraft {
  sequence: number;
  amountDueKobo: number;
  /** Calendar date in `YYYY-MM-DD` form. */
  dueDate: string;
}

export interface InstallmentPlanInput {
  totalKobo: number;
  initialPercent: number;
  count: number;
  intervalDays: number;
  eventDate: Date | string;
  finalDueDaysBefore: number;
  now?: Date;
}

export class InstallmentPlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InstallmentPlanError";
  }
}

function startOfUtcDay(value: Date): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );
}

function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * DAY_MS);
}

function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new InstallmentPlanError(message);
}

/**
 * Split a kobo total into `count` payments using integer arithmetic only.
 * Every payment is equal except the last, which absorbs the rounding
 * remainder. E.g. 1,150,000 kobo / 3 -> 383333, 383333, 383334.
 */
export function splitInstallmentAmounts(totalKobo: number, count: number): number[] {
  assert(Number.isInteger(totalKobo) && totalKobo > 0, "Order total must be a positive amount.");
  assert(Number.isInteger(count) && count >= 2 && count <= 12, "An installment plan needs 2 to 12 payments.");
  const base = Math.floor(totalKobo / count);
  assert(base > 0, "The order total is too small to split across this many installments.");
  const amounts = Array.from({ length: count }, () => base);
  amounts[count - 1] = totalKobo - base * (count - 1);
  return amounts;
}

export interface FixedInstallmentInput {
  totalKobo: number;
  count: number;
  intervalDays: number;
  eventDate: Date | string;
  finalDueDaysBefore: number;
  now?: Date;
}

/**
 * Build a schedule for a category with a fixed installment total. The first
 * payment is due today; later payments are `intervalDays` apart, compressed
 * to the final cut-off if needed. Sum always equals `totalKobo` exactly.
 */
export function buildFixedInstallmentSchedule(input: FixedInstallmentInput): InstallmentDraft[] {
  const {
    totalKobo,
    count,
    intervalDays,
    finalDueDaysBefore,
    now = new Date(),
  } = input;
  const eventDate =
    typeof input.eventDate === "string" ? new Date(input.eventDate) : input.eventDate;

  assert(Number.isInteger(intervalDays) && intervalDays >= 1, "Installment interval must be at least one day.");
  assert(Number.isInteger(finalDueDaysBefore) && finalDueDaysBefore >= 0, "Cut-off days must be zero or more.");
  assert(!Number.isNaN(eventDate.getTime()), "Event date is invalid.");

  const amounts = splitInstallmentAmounts(totalKobo, count);
  const today = startOfUtcDay(now);
  const finalDue = startOfUtcDay(addDays(eventDate, -finalDueDaysBefore));
  assert(finalDue.getTime() >= today.getTime(), "The final installment cut-off has already passed.");

  const spanDays = Math.max(0, Math.round((finalDue.getTime() - today.getTime()) / DAY_MS));
  const schedule: InstallmentDraft[] = [];

  for (let index = 0; index < count; index += 1) {
    const offset = index === 0 ? 0 : Math.min(intervalDays * index, spanDays);
    schedule.push({
      sequence: index + 1,
      amountDueKobo: amounts[index]!,
      dueDate: toDateOnly(addDays(today, offset)),
    });
  }

  const sum = schedule.reduce((acc, item) => acc + item.amountDueKobo, 0);
  assert(sum === totalKobo, "Installment amounts do not add up to the order total.");
  return schedule;
}

export function buildInstallmentSchedule(
  input: InstallmentPlanInput,
): InstallmentDraft[] {
  const {
    totalKobo,
    initialPercent,
    count,
    intervalDays,
    finalDueDaysBefore,
    now = new Date(),
  } = input;

  const eventDate =
    typeof input.eventDate === "string" ? new Date(input.eventDate) : input.eventDate;

  assert(Number.isInteger(totalKobo) && totalKobo > 0, "Order total must be a positive amount.");
  assert(
    Number.isFinite(initialPercent) && initialPercent > 0 && initialPercent < 100,
    "The deposit percentage must be between 1% and 99%.",
  );
  assert(Number.isInteger(count) && count >= 2 && count <= 12, "An installment plan needs 2 to 12 payments.");
  assert(Number.isInteger(intervalDays) && intervalDays >= 1, "Installment interval must be at least one day.");
  assert(Number.isInteger(finalDueDaysBefore) && finalDueDaysBefore >= 0, "Cut-off days must be zero or more.");
  assert(!Number.isNaN(eventDate.getTime()), "Event date is invalid.");

  const today = startOfUtcDay(now);
  const finalDue = startOfUtcDay(addDays(eventDate, -finalDueDaysBefore));
  assert(finalDue.getTime() >= today.getTime(), "The final installment cut-off has already passed.");

  const deposit = Math.floor((totalKobo * initialPercent) / 100);
  assert(deposit > 0 && deposit < totalKobo, "Deposit amount is not valid.");

  const remainingPayments = count - 1;
  const remaining = totalKobo - deposit;
  assert(
    remaining >= remainingPayments,
    "The order total is too small to split across this many installments.",
  );

  const base = Math.floor(remaining / remainingPayments);
  const amounts = Array.from({ length: remainingPayments }, () => base);
  amounts[remainingPayments - 1] = remaining - base * (remainingPayments - 1);

  const spanDays = Math.max(
    0,
    Math.round((finalDue.getTime() - today.getTime()) / DAY_MS),
  );
  const evenlySpaced = intervalDays * remainingPayments > spanDays;

  const schedule: InstallmentDraft[] = [
    { sequence: 1, amountDueKobo: deposit, dueDate: toDateOnly(today) },
  ];

  for (let i = 0; i < remainingPayments; i += 1) {
    const offset = evenlySpaced
      ? Math.round((spanDays * (i + 1)) / remainingPayments)
      : intervalDays * (i + 1);
    const due = addDays(today, Math.min(offset, spanDays));
    schedule.push({
      sequence: i + 2,
      amountDueKobo: amounts[i]!,
      dueDate: toDateOnly(due),
    });
  }

  const sum = schedule.reduce((acc, item) => acc + item.amountDueKobo, 0);
  assert(sum === totalKobo, "Installment amounts do not add up to the order total.");

  return schedule;
}

export interface PayableInstallment {
  id: string;
  sequence: number;
  amount_due_kobo: number;
  amount_paid_kobo: number;
  due_date: string;
  status: string;
}

/** The next amount a partially paid order should pay, based on the DB rows. */
export function nextInstallmentPayment(
  installments: PayableInstallment[],
  totalKobo: number,
  amountPaidKobo: number,
): { installment: PayableInstallment | null; amountKobo: number; purpose: "initial" | "installment" | "balance" } | null {
  if (amountPaidKobo >= totalKobo) return null;

  const open = [...installments]
    .filter((item) => item.status !== "paid" && item.status !== "cancelled" && item.status !== "waived")
    .sort((a, b) => a.sequence - b.sequence);

  const next = open.find((item) => item.amount_paid_kobo < item.amount_due_kobo) ?? null;
  if (next) {
    const amount = next.amount_due_kobo - next.amount_paid_kobo;
    if (amount > 0) {
      return {
        installment: next,
        amountKobo: amount,
        purpose: next.sequence === 1 && next.amount_paid_kobo === 0 ? "initial" : "installment",
      };
    }
  }

  const balance = totalKobo - amountPaidKobo;
  if (balance > 0) {
    return { installment: null, amountKobo: balance, purpose: "balance" };
  }
  return null;
}

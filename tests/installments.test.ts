import { describe, expect, it } from "vitest";
import {
  buildFixedInstallmentSchedule,
  buildInstallmentSchedule,
  InstallmentPlanError,
  nextInstallmentPayment,
  splitInstallmentAmounts,
  type PayableInstallment,
} from "@/lib/installments";

const EVENT = "2027-05-22T19:00:00+01:00";
const NOW = new Date("2027-01-10T09:00:00Z");

describe("category installment schedules (integer kobo)", () => {
  it("splits Regular ₦6,000 into two ₦3,000 payments", () => {
    expect(splitInstallmentAmounts(600_000, 2)).toEqual([300_000, 300_000]);
    const schedule = buildFixedInstallmentSchedule({
      totalKobo: 600_000,
      count: 2,
      intervalDays: 30,
      eventDate: EVENT,
      finalDueDaysBefore: 14,
      now: NOW,
    });
    expect(schedule.map((item) => item.amountDueKobo)).toEqual([300_000, 300_000]);
    expect(schedule.reduce((sum, item) => sum + item.amountDueKobo, 0)).toBe(600_000);
    expect(schedule[0]?.dueDate).toBe("2027-01-10");
    expect(schedule[1]?.dueDate).toBe("2027-02-09");
  });

  it("splits Premium ₦11,500 into 383333 + 383333 + 383334 kobo", () => {
    const amounts = splitInstallmentAmounts(1_150_000, 3);
    expect(amounts).toEqual([383_333, 383_333, 383_334]);
    expect(amounts.reduce((sum, value) => sum + value, 0)).toBe(1_150_000);
    const schedule = buildFixedInstallmentSchedule({
      totalKobo: 1_150_000,
      count: 3,
      intervalDays: 30,
      eventDate: EVENT,
      finalDueDaysBefore: 14,
      now: NOW,
    });
    expect(schedule.map((item) => item.amountDueKobo)).toEqual([383_333, 383_333, 383_334]);
    expect(schedule).toHaveLength(3);
    expect(schedule.every((item) => item.dueDate <= "2027-05-08")).toBe(true);
  });

  it("keeps exact totals when more than one seat is bought", () => {
    const amounts = splitInstallmentAmounts(1_150_000 * 2, 3);
    expect(amounts).toEqual([766_666, 766_666, 766_668]);
    expect(amounts.reduce((sum, value) => sum + value, 0)).toBe(2_300_000);
  });

  it("rejects invalid installment counts or totals", () => {
    expect(() => splitInstallmentAmounts(600_000, 1)).toThrow(InstallmentPlanError);
    expect(() => splitInstallmentAmounts(0, 2)).toThrow(InstallmentPlanError);
  });
});

describe("buildInstallmentSchedule", () => {
  it("splits a three-payment plan without losing kobo", () => {
    const schedule = buildInstallmentSchedule({
      totalKobo: 10_000_000,
      initialPercent: 34,
      count: 3,
      intervalDays: 30,
      eventDate: EVENT,
      finalDueDaysBefore: 14,
      now: NOW,
    });

    expect(schedule).toHaveLength(3);
    expect(schedule.map((item) => item.sequence)).toEqual([1, 2, 3]);
    expect(schedule[0]?.amountDueKobo).toBe(3_400_000);
    expect(schedule.reduce((sum, item) => sum + item.amountDueKobo, 0)).toBe(10_000_000);
    expect(schedule[0]?.dueDate).toBe("2027-01-10");
    expect(schedule.every((item) => item.dueDate <= "2027-05-08")).toBe(true);
  });

  it("pushes rounding remainder into the final payment", () => {
    const schedule = buildInstallmentSchedule({
      totalKobo: 100_000,
      initialPercent: 30,
      count: 3,
      intervalDays: 14,
      eventDate: EVENT,
      finalDueDaysBefore: 30,
      now: NOW,
    });

    expect(schedule.reduce((sum, item) => sum + item.amountDueKobo, 0)).toBe(100_000);
    expect(schedule[1]?.amountDueKobo).toBe(35_000);
    expect(schedule[2]?.amountDueKobo).toBe(35_000);
  });

  it("compresses payments when the interval would miss the cut-off", () => {
    const schedule = buildInstallmentSchedule({
      totalKobo: 5_000_000,
      initialPercent: 50,
      count: 4,
      intervalDays: 365,
      eventDate: EVENT,
      finalDueDaysBefore: 14,
      now: NOW,
    });

    expect(schedule).toHaveLength(4);
    expect(schedule.at(-1)?.dueDate).toBe("2027-05-08");
    expect(schedule.every((item) => item.dueDate <= "2027-05-08")).toBe(true);
  });

  it("rejects a deposit outside the allowed range", () => {
    expect(() =>
      buildInstallmentSchedule({
        totalKobo: 10_000_000,
        initialPercent: 0,
        count: 3,
        intervalDays: 30,
        eventDate: EVENT,
        finalDueDaysBefore: 14,
        now: NOW,
      }),
    ).toThrow(InstallmentPlanError);
  });

  it("rejects a final cut-off that has already passed", () => {
    expect(() =>
      buildInstallmentSchedule({
        totalKobo: 10_000_000,
        initialPercent: 34,
        count: 3,
        intervalDays: 30,
        eventDate: "2027-01-20T19:00:00+01:00",
        finalDueDaysBefore: 14,
        now: NOW,
      }),
    ).toThrow(/cut-off has already passed/);
  });
});

describe("nextInstallmentPayment", () => {
  const rows: PayableInstallment[] = [
    {
      id: "a",
      sequence: 1,
      amount_due_kobo: 3_400_000,
      amount_paid_kobo: 0,
      due_date: "2027-01-10",
      status: "pending",
    },
    {
      id: "b",
      sequence: 2,
      amount_due_kobo: 3_300_000,
      amount_paid_kobo: 0,
      due_date: "2027-02-09",
      status: "pending",
    },
  ];

  it("returns the deposit first", () => {
    const next = nextInstallmentPayment(rows, 10_000_000, 0);
    expect(next).toMatchObject({ amountKobo: 3_400_000, purpose: "initial" });
    expect(next?.installment?.id).toBe("a");
  });

  it("moves to the next open installment", () => {
    const afterDeposit = [
      { ...rows[0]!, amount_paid_kobo: 3_400_000, status: "paid" },
      rows[1]!,
    ];
    const next = nextInstallmentPayment(afterDeposit, 10_000_000, 3_400_000);
    expect(next).toMatchObject({ amountKobo: 3_300_000, purpose: "installment" });
    expect(next?.installment?.id).toBe("b");
  });

  it("falls back to the outstanding balance when no row is open", () => {
    const next = nextInstallmentPayment([], 10_000_000, 8_000_000);
    expect(next).toMatchObject({ amountKobo: 2_000_000, purpose: "balance" });
  });

  it("returns null when fully paid", () => {
    expect(nextInstallmentPayment(rows, 10_000_000, 10_000_000)).toBeNull();
  });
});

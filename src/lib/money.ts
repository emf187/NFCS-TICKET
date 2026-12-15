/** All money in this project is an integer number of kobo. */
export function formatMoney(kobo: number): string {
  const safe = Number.isFinite(kobo) ? Math.round(kobo) : 0;
  const naira = safe / 100;
  const hasFraction = safe % 100 !== 0;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(naira);
  return `₦${formatted}`;
}

export function formatMoneyParts(kobo: number): { currency: string; amount: string } {
  const formatted = formatMoney(kobo);
  return { currency: "₦", amount: formatted.slice(1) };
}

export function nairaToKobo(input: string | number): number {
  const value = typeof input === "number" ? input : Number(String(input).replace(/[^\d.]/g, ""));
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 100);
}

export function koboToNairaInput(kobo: number): string {
  return (kobo / 100).toFixed(kobo % 100 === 0 ? 0 : 2);
}

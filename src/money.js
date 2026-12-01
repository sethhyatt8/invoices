/** Money helpers. Amounts are handled in integer cents to avoid float drift. */

/** Parse a typed or extracted money string. Rounds half-up to cents. */
export function parseMoney(input) {
  if (input == null) return null;
  const cleaned = String(input).replace(/[$\s,]/g, "").trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

/** Payments × 0.8, rounded half-up to cents. */
export function invoiceTotalFromPayments(payments) {
  const amount = typeof payments === "number" ? payments : parseMoney(payments);
  if (amount == null) return null;
  const cents = Math.round(amount * 100);
  return Math.round(cents * 0.8) / 100;
}

export function formatMoney(amount) {
  if (amount == null || !Number.isFinite(amount)) return "";
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

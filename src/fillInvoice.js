/**
 * Fill the Advocare invoice template by covering the previous values
 * and drawing new ones in matching type.
 *
 * Template is a 1-page landscape letter PDF (792 × 612) exported from Word.
 * Coordinates are PDF space, origin at the bottom left, in points.
 *
 * Fonts in the original:
 *   Date value          — Cambria 11 pt (we embed Caladea, metric-compatible)
 *   Payments, totals,
 *   and the month line  — Times New Roman 11 pt (we embed Liberation Serif)
 *
 * The Total Amount Due sits on the blue footer bar, so that cover is
 * painted in the bar color, not white.
 */
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { formatMoney } from "./money.js";

export const TEMPLATE_LAYOUT = {
  pageWidth: 792,
  pageHeight: 612,
  // "Date: 12/01/2026" — value starts after "Date: "
  date: {
    font: "caladea",
    size: 11,
    baseline: 556.47,
    x: 467.9,
    cover: { x: 466.6, y: 553.4, width: 62, height: 15.2 },
    color: rgb(0, 0, 0),
  },
  // Payments column, right-aligned to this edge
  payments: {
    font: "times",
    size: 11,
    baseline: 396.65,
    right: 393.63,
    cover: { x: 320, y: 393.4, width: 90, height: 14 },
    color: rgb(0, 0, 0),
  },
  // Line-item Total, right-aligned
  lineTotal: {
    font: "times",
    size: 11,
    baseline: 396.65,
    right: 677.95,
    cover: { x: 615, y: 393.4, width: 80, height: 14 },
    color: rgb(0, 0, 0),
  },
  // "November 2026" centered in the Description column
  month: {
    font: "times",
    size: 11,
    baseline: 375.15,
    centerX: 174.315,
    cover: { x: 70, y: 371.2, width: 210, height: 15 },
    color: rgb(0, 0, 0),
  },
  // Total Amount Due on the blue bar
  amountDue: {
    font: "times",
    size: 11,
    baseline: 204.07,
    right: 677.95,
    cover: { x: 615, y: 200.0, width: 80, height: 14.2 },
    color: rgb(0, 0, 0),
    coverColor: rgb(0.357, 0.608, 0.831),
  },
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatInvoiceDate(isoDate) {
  // isoDate is YYYY-MM-DD in local calendar terms
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate).trim());
  if (!m) return null;
  return `${m[2]}/${m[3]}/${m[1]}`;
}

export function formatServiceMonth(year, month) {
  const name = MONTH_NAMES[month - 1];
  if (!name || !year) return null;
  return `${name} ${year}`;
}

/**
 * @param {object} args
 * @param {ArrayBuffer|Uint8Array} args.templateBytes
 * @param {ArrayBuffer|Uint8Array} args.caladeaBytes
 * @param {ArrayBuffer|Uint8Array} args.timesBytes
 * @param {string} args.invoiceDate  YYYY-MM-DD
 * @param {number} args.year
 * @param {number} args.month  1-12
 * @param {number} args.payments
 * @param {number} args.total
 * @returns {Promise<Uint8Array>}
 */
export async function fillInvoice({
  templateBytes,
  caladeaBytes,
  timesBytes,
  invoiceDate,
  year,
  month,
  payments,
  total,
}) {
  const dateText = formatInvoiceDate(invoiceDate);
  const monthText = formatServiceMonth(year, month);
  if (!dateText) throw new Error("Invoice date is missing or invalid.");
  if (!monthText) throw new Error("Service month is missing or invalid.");
  if (!Number.isFinite(payments) || !Number.isFinite(total)) {
    throw new Error("Payments and total are required.");
  }

  const pdf = await PDFDocument.load(templateBytes);
  pdf.registerFontkit(fontkit);
  const caladea = await pdf.embedFont(caladeaBytes, { subset: true });
  const times = await pdf.embedFont(timesBytes, { subset: true });
  const fonts = { caladea, times };

  const page = pdf.getPages()[0];

  cover(page, TEMPLATE_LAYOUT.date.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.payments.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.lineTotal.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.month.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.amountDue.cover, TEMPLATE_LAYOUT.amountDue.coverColor);

  const paymentsText = formatMoney(payments);
  const totalText = formatMoney(total);

  drawLeft(page, fonts, TEMPLATE_LAYOUT.date, dateText);
  drawRight(page, fonts, TEMPLATE_LAYOUT.payments, paymentsText);
  drawRight(page, fonts, TEMPLATE_LAYOUT.lineTotal, totalText);
  drawCentered(page, fonts, TEMPLATE_LAYOUT.month, monthText);
  drawRight(page, fonts, TEMPLATE_LAYOUT.amountDue, totalText);

  return pdf.save({ updateFieldAppearances: false });
}

/** Cover Date, Payments, month, Total, and Total Amount Due so the template has no real figures. */
export async function makeBlankTemplate(templateBytes) {
  const pdf = await PDFDocument.load(templateBytes);
  const page = pdf.getPages()[0];
  cover(page, TEMPLATE_LAYOUT.date.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.payments.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.lineTotal.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.month.cover, rgb(1, 1, 1));
  cover(page, TEMPLATE_LAYOUT.amountDue.cover, TEMPLATE_LAYOUT.amountDue.coverColor);
  return pdf.save({ updateFieldAppearances: false });
}

function fontFor(fonts, spec) {
  return fonts[spec.font];
}

function cover(page, rect, color) {
  page.drawRectangle({
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    color,
    borderWidth: 0,
  });
}

function drawLeft(page, fonts, spec, text) {
  const font = fontFor(fonts, spec);
  page.drawText(text, {
    x: spec.x,
    y: spec.baseline,
    size: spec.size,
    font,
    color: spec.color,
  });
}

function drawRight(page, fonts, spec, text) {
  const font = fontFor(fonts, spec);
  const width = font.widthOfTextAtSize(text, spec.size);
  page.drawText(text, {
    x: spec.right - width,
    y: spec.baseline,
    size: spec.size,
    font,
    color: spec.color,
  });
}

function drawCentered(page, fonts, spec, text) {
  const font = fontFor(fonts, spec);
  const width = font.widthOfTextAtSize(text, spec.size);
  page.drawText(text, {
    x: spec.centerX - width / 2,
    y: spec.baseline,
    size: spec.size,
    font,
    color: spec.color,
  });
}

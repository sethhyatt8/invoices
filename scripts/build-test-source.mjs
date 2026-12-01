/**
 * Build a fake 33.01-style source PDF for testing.
 *
 * Layout roughly matches the real Enterprise Claim Level report:
 * Date Range, two-line headers including Payment / Patient Payment /
 * Insurance Payment, one data row plus a Summary row.
 *
 * Payment = $1,234.56 (this is the number to use)
 * Patient Payment and Insurance Payment are different on purpose.
 * Service month = October 2026.
 * 1,234.56 × 0.8 = 987.65.
 *
 * This is not a real claim report and contains no patient data.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outPath = join(root, "public", "test-source.pdf");

const doc = await PDFDocument.create();
const page = doc.addPage([792, 612]);
const font = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const black = rgb(0, 0, 0);
const headerBg = rgb(0.15, 0.15, 0.15);
const white = rgb(1, 1, 1);

function text(s, x, y, size = 10, face = font, color = black) {
  page.drawText(s, { x, y, size, font: face, color });
}

text("33.01 - Enterprise Claim Level", 260, 560, 16, bold);
text("Date Range: Oct 1, 2026 - Oct 31, 2026", 248, 536, 11);

// Filter labels — dummy values only, no real names.
text("Transaction Type:", 40, 500, 10, bold);
text("All", 140, 500, 10);
text("Patient:", 40, 486, 10, bold);
text("All", 140, 486, 10);
text("Facility:", 40, 472, 10, bold);
text("All", 140, 472, 10);
text("Appointment Provider:", 40, 458, 10, bold);
text("Sample Provider", 160, 458, 10);

// Two-line column headers, x positions close to the real report.
const headers = [
  { top: "Appointment", bot: "Provider", xTop: 45, xBot: 57.6 },
  { top: "Billed", bot: "Charge", xTop: 127.8, xBot: 124.05 },
  { top: "Self", bot: "Charge", xTop: 179.0, xBot: 170.45 },
  { top: "Insurance", bot: "Charge", xTop: 216.8, xBot: 223.45 },
  { top: "Payment", bot: null, xTop: 276.5, xBot: null },
  { top: "Patient", bot: "Payment", xTop: 336.15, xBot: 331.9 },
  { top: "Insurance", bot: "Payment", xTop: 391.6, xBot: 394.2 },
  { top: "Contractual", bot: null, xTop: 453.95, xBot: null },
  { top: "Insurance", bot: "Withheld", xTop: 527.35, xBot: 528.7 },
  { top: "Refund", bot: null, xTop: 590.4, xBot: null },
  { top: "Writeoff", bot: "Adjustment", xTop: 646.05, xBot: 637.8 },
  { top: "Balance", bot: null, xTop: 707.75, xBot: null },
];

page.drawRectangle({ x: 36, y: 408, width: 720, height: 36, color: headerBg });
for (const h of headers) {
  text(h.top, h.xTop, 428, 9, bold, white);
  if (h.bot) text(h.bot, h.xBot, 414, 9, bold, white);
}

// Right-aligned money in each amount column, matching the real report's edges.
function money(str, right, y) {
  const w = font.widthOfTextAtSize(str, 8);
  text(str, right - w, y, 8);
}

const dataY = 392;
const sumY = 376;
text("Sample Provider A", 44.6, dataY, 8);
text("Summary", 44.6, sumY, 8);

const columns = [
  { right: 161.94, billed: "$2,000.00" },
  { right: 206.56, billed: "$0.00" },
  { right: 267.99, billed: "$2,000.00" },
  { right: 320.79, billed: "$1,234.56" }, // Payment — the number to use
  { right: 378.79, billed: "$100.00" },   // Patient Payment (decoy)
  { right: 445.44, billed: "$1,134.56" }, // Insurance Payment (decoy)
  { right: 513.84, billed: "$800.00" },
  { right: 581.86, billed: "$0.00" },
  { right: 627.31, billed: "$0.00" },
  { right: 699.21, billed: "$0.00" },
  { right: 747.37, billed: "$0.00" },
];
for (const col of columns) {
  money(col.billed, col.right, dataY);
  money(col.billed, col.right, sumY);
}

text("Oct 15, 2026", 40, 28, 9); // a print-style date that must not override Date Range

const bytes = await doc.save();
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, bytes);
console.log(`Wrote ${outPath} (${bytes.length} bytes)`);
console.log("Payment $1,234.56  Date Range October 2026  expected total $987.65");
console.log("Decoys: Patient Payment $100.00, Insurance Payment $1,134.56");

/**
 * Read the monthly "33.01 - Enterprise Claim Level" source PDF
 * with pdf.js (text + positions).
 *
 * The number to use is the Payment column, preferably the Summary
 * row — not Patient Payment or Insurance Payment. The service month
 * comes from the Date Range line (e.g. "Nov 1, 2026 - Nov 30, 2026").
 * If either is unclear, the UI says so and she can type it herself.
 */
import { parseMoney, formatMoney } from "./money.js";

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const MONTH_INDEX = Object.fromEntries(MONTHS.map((name, i) => [name, i + 1]));
const MONTH_ABBR = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_TOKEN = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec";

/**
 * @param {Array<{str: string, x: number, y: number, width: number, height: number}>} items
 * @param {{width: number, height: number}} page
 */
export function extractFromTextItems(items, page) {
  const cleaned = (items || [])
    .map((it) => ({
      str: String(it.str || ""),
      x: it.x,
      y: it.y,
      width: it.width,
      height: it.height || 0,
      right: it.x + (it.width || 0),
    }))
    .filter((it) => it.str.trim() !== "");

  const lines = clusterLines(cleaned);
  const fullText = cleaned.map((it) => it.str).join(" ");

  const payments = findPayments(lines, cleaned, page);
  const month = findServiceMonth(fullText, lines);

  return {
    payments: payments.value,
    paymentsText: payments.text,
    paymentsConfidence: payments.confidence,
    paymentsNote: payments.note,
    year: month.year,
    month: month.month,
    monthLabel: month.label,
    monthConfidence: month.confidence,
    monthNote: month.note,
    rawText: fullText,
  };
}

/** Default service month is the previous calendar month. */
export function previousMonth(from = new Date()) {
  const year = from.getFullYear();
  const month = from.getMonth() + 1;
  if (month === 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export function monthInputValue(year, month) {
  if (!year || !month) return "";
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseMonthInput(value) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(value || "").trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function formatMonthLabel(year, month) {
  const name = MONTHS[month - 1];
  if (!name || !year) return "";
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

function clusterLines(items) {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  const yTol = 4;
  for (const it of sorted) {
    const line = lines.find((ln) => Math.abs(ln.y - it.y) <= yTol);
    if (line) {
      line.items.push(it);
      line.y = (line.y * (line.items.length - 1) + it.y) / line.items.length;
    } else {
      lines.push({ y: it.y, items: [it] });
    }
  }
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.text = line.items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim();
    line.x = line.items[0].x;
  }
  return lines;
}

function findPayments(lines, items, _page) {
  const column = findStandalonePaymentColumn(items);
  const amounts = findAmounts(items);

  if (column && amounts.length) {
    const inColumn = amounts.filter((a) => amountInColumn(a, column) && a.y < column.y - 2);
    const summary = inColumn.filter((a) => isOnSummaryRow(a, lines));
    const data = inColumn.filter((a) => !isOnSummaryRow(a, lines));
    const summaryValues = uniqueValues(summary);
    const dataValues = uniqueValues(data);

    if (summaryValues.length === 1) {
      const chosen = summaryValues[0];
      if (dataValues.length === 1 && dataValues[0].value !== chosen.value) {
        return ok(
          chosen,
          "medium",
          `Using the Summary row Payment (${formatMoney(chosen.value)}). The data row Payment is ${formatMoney(dataValues[0].value)} — please check which is correct.`,
        );
      }
      if (dataValues.length > 1) {
        return ok(
          chosen,
          "medium",
          `Using the Summary row Payment (${formatMoney(chosen.value)}). The data rows in that column do not all match. Please check it.`,
        );
      }
      if (dataValues.length === 1 && dataValues[0].value === chosen.value) {
        return ok(
          chosen,
          "high",
          "Found the Payment column amount on the Summary row (matches the data row).",
        );
      }
      return ok(chosen, "high", "Found the Payment column amount on the Summary row.");
    }

    if (dataValues.length === 1) {
      return ok(
        dataValues[0],
        summary.length ? "medium" : "high",
        summary.length
          ? "Could not read a single Summary row Payment. Using the data row. Please check it."
          : "Found the Payment column amount on the data row.",
      );
    }

    if (inColumn.length === 1) {
      return ok(inColumn[0], "medium", "Found one number in the Payment column. Please check it.");
    }
  }

  // Fallback if the Payment header could not be isolated.
  if (amounts.length === 1) {
    return ok(
      amounts[0],
      "medium",
      "Did not find a Payment column heading, but there is one dollar amount on the page. Please check it.",
    );
  }

  return {
    value: null,
    text: "",
    confidence: "low",
    note: "Could not find the Payment column amount. Please type it. Use Payment, not Patient Payment or Insurance Payment.",
  };
}

function ok(amount, confidence, note) {
  return {
    value: amount.value,
    text: amount.text,
    confidence,
    note,
  };
}

/**
 * The Payment column header is the word "Payment" / "Payments" that is
 * not the second line of "Patient Payment" or "Insurance Payment".
 */
function findStandalonePaymentColumn(items) {
  const paymentWords = items.filter((it) => /^payments?:?$/i.test(it.str.trim()));
  if (!paymentWords.length) return null;

  const standalone = paymentWords.filter((p) => classifyPaymentWord(p, items) === "payment");
  const chosen = standalone[0] || null;
  if (!chosen) return null;
  return columnBounds(chosen, items);
}

function classifyPaymentWord(payment, items) {
  const nearby = items.filter((it) => {
    if (it === payment) return false;
    if (Math.abs(it.y - payment.y) > 28) return false;
    return it.x < payment.right + 6 && it.right > payment.x - 6;
  });
  const labels = nearby.map((n) => n.str.trim().toLowerCase().replace(/:$/, ""));
  if (labels.includes("patient")) return "patient";
  if (labels.includes("insurance")) return "insurance";
  return "payment";
}

function columnBounds(header, items) {
  const band = items.filter(
    (it) => it !== header && Math.abs(it.y - header.y) < 28 && it.str.trim() !== "",
  );
  const leftNeighbors = band.filter((it) => it.right <= header.x + 2);
  const rightNeighbors = band.filter((it) => it.x >= header.right - 2);
  let colLeft = header.x - 16;
  let colRight = header.right + 16;
  if (leftNeighbors.length) {
    const nearest = leftNeighbors.sort((a, b) => b.right - a.right)[0];
    colLeft = (nearest.right + header.x) / 2;
  }
  if (rightNeighbors.length) {
    const nearest = rightNeighbors.sort((a, b) => a.x - b.x)[0];
    colRight = (header.right + nearest.x) / 2;
  }
  return {
    x: header.x,
    right: header.right,
    y: header.y,
    colLeft,
    colRight,
    text: header.str,
  };
}

function amountInColumn(amount, column) {
  const mid = (amount.x + amount.right) / 2;
  return mid >= column.colLeft && mid <= column.colRight;
}

function isOnSummaryRow(amount, lines) {
  return lines.some(
    (line) => /\bsummary\b/i.test(line.text) && Math.abs(line.y - amount.y) <= 6,
  );
}

function uniqueValues(list) {
  const out = [];
  for (const a of list) {
    if (!out.some((b) => b.value === a.value)) out.push(a);
  }
  return out;
}

function findAmounts(items) {
  const found = [];
  const re =
    /\$?\s*\(?-?\d{1,3}(?:,\d{3})+(?:\.\d{2})\)?|\$\s*\(?-?\d+(?:\.\d{2})?\)?|(?<![\d.])\(?-?\d+\.\d{2}\)?(?![\d.])/g;
  for (const it of items) {
    const matches = it.str.match(re);
    if (!matches) continue;
    for (const raw of matches) {
      const value = parseMoney(raw.replace(/[()]/g, ""));
      if (value == null) continue;
      if (!/[$,]/.test(raw) && !/\.\d{2}/.test(raw)) continue;
      found.push({
        value,
        text: raw.trim(),
        x: it.x,
        y: it.y,
        width: it.width,
        right: it.right,
      });
    }
  }
  const out = [];
  for (const a of found) {
    if (out.some((b) => b.value === a.value && Math.abs(b.x - a.x) < 2 && Math.abs(b.y - a.y) < 2)) {
      continue;
    }
    out.push(a);
  }
  return out;
}

function findServiceMonth(fullText, lines) {
  const rangeLine = lines.find((line) => /date\s*range/i.test(line.text));
  if (rangeLine) {
    const hits = uniqueMonths(parseMonthMentions(rangeLine.text));
    if (hits.length === 1) {
      return {
        ...stamp(hits[0], "high"),
        note: `Read the service month as ${formatMonthLabel(hits[0].year, hits[0].month)} from the Date Range.`,
      };
    }
    if (hits.length > 1) {
      const start = hits[0];
      return {
        ...stamp(start, "medium"),
        note: `The Date Range covers more than one month. Using ${formatMonthLabel(start.year, start.month)}. Please check it.`,
      };
    }
  }

  const hits = uniqueMonths(parseMonthMentions(fullText));
  if (hits.length === 1) {
    return {
      ...stamp(hits[0], "medium"),
      note: `Read the service month as ${formatMonthLabel(hits[0].year, hits[0].month)}. Please check it.`,
    };
  }
  if (hits.length > 1) {
    const named = hits[0];
    return {
      ...stamp(named, "medium"),
      note: `Found more than one month. Using ${formatMonthLabel(named.year, named.month)}. Please check it.`,
    };
  }

  return {
    year: null,
    month: null,
    label: null,
    confidence: "low",
    note: "Could not find a service month on this PDF. Using last month; please check it.",
  };
}

function stamp(hit, confidence) {
  return {
    year: hit.year,
    month: hit.month,
    label: formatMonthLabel(hit.year, hit.month),
    confidence,
  };
}

function parseMonthMentions(text) {
  const hits = [];
  const named = new RegExp(
    `\\b(${MONTH_TOKEN})\\.?\\s+(?:\\d{1,2},\\s*)?(\\d{4})\\b`,
    "gi",
  );
  for (const m of text.matchAll(named)) {
    const parsed = parseMonthToken(m[1], m[2]);
    if (parsed) hits.push(parsed);
  }
  const iso = /\b(20\d{2})[-/](0?[1-9]|1[0-2])(?:[-/]\d{1,2})?\b/g;
  for (const m of text.matchAll(iso)) {
    hits.push({ year: Number(m[1]), month: Number(m[2]) });
  }
  const mdy = /\b(0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](20\d{2})\b/g;
  for (const m of text.matchAll(mdy)) {
    hits.push({ year: Number(m[2]), month: Number(m[1]) });
  }
  return hits;
}

function uniqueMonths(list) {
  const out = [];
  for (const hit of list) {
    if (out.some((u) => u.year === hit.year && u.month === hit.month)) continue;
    out.push(hit);
  }
  return out;
}

function parseMonthToken(name, yearStr) {
  const year = Number(yearStr);
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return null;
  const key = String(name).replace(/\./g, "").toLowerCase();
  const month = MONTH_INDEX[key] || MONTH_ABBR[key];
  if (!month) return null;
  return { year, month };
}

/**
 * Turn a pdf.js text content into the items extractFromTextItems expects.
 * pdf.js transforms use the PDF text matrix (origin typically bottom-left;
 * some reports use a flipped matrix — relative "below" is still smaller y).
 */
export function itemsFromPdfJs(textContent) {
  return (textContent.items || [])
    .filter((it) => typeof it.str === "string")
    .map((it) => {
      const t = it.transform || [1, 0, 0, 1, 0, 0];
      return {
        str: it.str,
        x: t[4],
        y: t[5],
        width: it.width || 0,
        height: it.height || Math.abs(t[3] || 0),
      };
    });
}

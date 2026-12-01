import "./style.css";
import { fillInvoice } from "./fillInvoice.js";
import { extractFromPdfBytes } from "./pdfjs.js";
import { pdfjs } from "./pdfjs.js";
import {
  formatMoney,
  invoiceTotalFromPayments,
  parseMoney,
} from "./money.js";
import {
  monthInputValue,
  parseMonthInput,
  previousMonth,
  formatMonthLabel,
} from "./extract.js";
import {
  OUTLOOK_DRAFT_STATUS,
  OUTLOOK_DRAFT_TO,
  outlookSubjectForMonth,
} from "./outlookDraft.js";

const TEMPLATE_URL = "/invoice-template.pdf";
const FONT_CALADEA_URL = "/fonts/Caladea-Regular.ttf";
const FONT_TIMES_URL = "/fonts/LiberationSerif-Regular.ttf";
const SAMPLE_URL = "/test-source.pdf";

const els = {
  drop: document.getElementById("drop"),
  file: document.getElementById("file"),
  fileName: document.getElementById("file-name"),
  useSample: document.getElementById("use-sample"),
  extractNote: document.getElementById("extract-note"),
  extractError: document.getElementById("extract-error"),
  payments: document.getElementById("payments"),
  total: document.getElementById("total"),
  recalc: document.getElementById("recalc"),
  recalcWrap: document.getElementById("recalc-wrap"),
  month: document.getElementById("month"),
  date: document.getElementById("date"),
  preview: document.getElementById("preview"),
  download: document.getElementById("download"),
  outlook: document.getElementById("outlook"),
  outlookTo: document.getElementById("outlook-to"),
  outlookSubject: document.getElementById("outlook-subject"),
  outlookNote: document.getElementById("outlook-note"),
  fillError: document.getElementById("fill-error"),
};

const state = {
  payments: null,
  total: null,
  totalManual: false,
  year: null,
  month: null,
  invoiceDate: todayIso(),
  pdfBytes: null,
  fileName: "invoice.pdf",
  assets: null,
};

els.outlookNote.textContent = OUTLOOK_DRAFT_STATUS;
if (els.outlookTo) els.outlookTo.value = OUTLOOK_DRAFT_TO;

function syncOutlookSubject() {
  if (!els.outlookSubject) return;
  els.outlookSubject.value = outlookSubjectForMonth(
    state.year,
    state.month,
    formatMonthLabel,
  );
}

els.outlook.addEventListener("click", (event) => {
  event.preventDefault();
  els.outlookNote.textContent =
    "Save as Outlook draft is next, not built yet. It will use Microsoft sign-in to put this PDF in her Outlook Drafts, already addressed to Justine, and will never send it. Download the invoice for now.";
});

const prev = previousMonth(new Date());
state.year = prev.year;
state.month = prev.month;
els.month.value = monthInputValue(state.year, state.month);
els.date.value = state.invoiceDate;
syncOutlookSubject();

els.file.addEventListener("change", async () => {
  const file = els.file.files && els.file.files[0];
  if (file) await loadSourceFile(file);
});

els.useSample.addEventListener("click", async () => {
  try {
    const res = await fetch(SAMPLE_URL);
    if (!res.ok) throw new Error("Sample PDF is missing.");
    const blob = await res.blob();
    const file = new File([blob], "test-source.pdf", { type: "application/pdf" });
    await loadSourceFile(file);
  } catch (err) {
    showExtractError(err.message || "Could not load the sample PDF.");
  }
});

els.payments.addEventListener("input", () => {
  const value = parseMoney(els.payments.value);
  state.payments = value;
  if (!state.totalManual && value != null) {
    state.total = invoiceTotalFromPayments(value);
    els.total.value = formatMoney(state.total);
  }
  schedulePreview();
});

els.payments.addEventListener("blur", () => {
  if (state.payments != null) els.payments.value = formatMoney(state.payments);
});

els.total.addEventListener("input", () => {
  const value = parseMoney(els.total.value);
  state.total = value;
  state.totalManual = true;
  els.recalcWrap.hidden = false;
  schedulePreview();
});

els.total.addEventListener("blur", () => {
  if (state.total != null) els.total.value = formatMoney(state.total);
});

els.recalc.addEventListener("click", () => {
  state.totalManual = false;
  els.recalcWrap.hidden = true;
  if (state.payments != null) {
    state.total = invoiceTotalFromPayments(state.payments);
    els.total.value = formatMoney(state.total);
    schedulePreview();
  }
});

els.month.addEventListener("change", () => {
  const parsed = parseMonthInput(els.month.value);
  if (parsed) {
    state.year = parsed.year;
    state.month = parsed.month;
    syncOutlookSubject();
    schedulePreview();
  }
});

els.date.addEventListener("change", () => {
  state.invoiceDate = els.date.value;
  schedulePreview();
});

els.download.addEventListener("click", () => {
  if (!state.pdfBytes) return;
  const blob = new Blob([state.pdfBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = state.fileName;
  a.click();
  URL.revokeObjectURL(url);
});

async function loadSourceFile(file) {
  showExtractError("");
  els.fileName.textContent = file.name;
  els.drop.classList.add("has-file");
  state.totalManual = false;
  els.recalcWrap.hidden = true;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extractFromPdfBytes(bytes);
    applyExtraction(result);
    schedulePreview();
  } catch (err) {
    console.error(err);
    showExtractError("Could not read that PDF. You can still type the Payments number and month.");
    schedulePreview();
  }
}

function applyExtraction(result) {
  const notes = [];
  if (result.payments != null) {
    state.payments = result.payments;
    els.payments.value = formatMoney(result.payments);
    if (!state.totalManual) {
      state.total = invoiceTotalFromPayments(result.payments);
      els.total.value = formatMoney(state.total);
    }
    notes.push(result.paymentsNote);
  } else {
    state.payments = null;
    els.payments.value = "";
    notes.push(result.paymentsNote);
    els.payments.focus();
  }

  if (result.year && result.month) {
    state.year = result.year;
    state.month = result.month;
    els.month.value = monthInputValue(result.year, result.month);
    notes.push(result.monthNote);
  } else {
    const fallback = previousMonth(new Date());
    state.year = fallback.year;
    state.month = fallback.month;
    els.month.value = monthInputValue(state.year, state.month);
    notes.push(result.monthNote);
  }

  const confidence = worse(result.paymentsConfidence, result.monthConfidence);
  showExtractNote(notes.filter(Boolean).join(" "), confidence);
  syncOutlookSubject();
}

function worse(a, b) {
  const rank = { high: 0, medium: 1, low: 2 };
  return (rank[a] || 0) >= (rank[b] || 0) ? a : b;
}

function showExtractNote(text, confidence) {
  els.extractNote.hidden = !text;
  els.extractNote.className = `note ${confidence || "info"}`;
  els.extractNote.textContent = text;
}

function showExtractError(text) {
  els.extractError.hidden = !text;
  els.extractError.textContent = text;
}

let previewTimer = null;
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, 80);
}

async function updatePreview() {
  els.fillError.hidden = true;
  const ready =
    state.payments != null &&
    state.total != null &&
    state.year &&
    state.month &&
    state.invoiceDate;
  if (!ready) {
    els.download.disabled = true;
    state.pdfBytes = null;
    return;
  }
  try {
    const assets = await loadAssets();
    const pdfBytes = await fillInvoice({
      templateBytes: assets.templateBytes,
      caladeaBytes: assets.caladeaBytes,
      timesBytes: assets.timesBytes,
      invoiceDate: state.invoiceDate,
      year: state.year,
      month: state.month,
      payments: state.payments,
      total: state.total,
    });
    state.pdfBytes = pdfBytes;
    state.fileName = invoiceFileName(state.year, state.month);
    els.download.disabled = false;
    await renderPreview(pdfBytes);
  } catch (err) {
    console.error(err);
    els.download.disabled = true;
    els.fillError.hidden = false;
    els.fillError.textContent = err.message || "Could not fill the invoice.";
  }
}

async function loadAssets() {
  if (state.assets) return state.assets;
  const [templateBytes, caladeaBytes, timesBytes] = await Promise.all([
    fetchBytes(TEMPLATE_URL),
    fetchBytes(FONT_CALADEA_URL),
    fetchBytes(FONT_TIMES_URL),
  ]);
  state.assets = { templateBytes, caladeaBytes, timesBytes };
  return state.assets;
}

async function fetchBytes(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function renderPreview(pdfBytes) {
  const loadingTask = pdfjs.getDocument({ data: pdfBytes.slice(), useSystemFonts: true });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const width = Math.min(760, els.preview.clientWidth - 24 || 760);
    const scale = width / base.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = "100%";
    canvas.style.maxWidth = `${Math.floor(viewport.width)}px`;
    await page.render({ canvasContext: ctx, viewport }).promise;
    els.preview.replaceChildren(canvas);
  } finally {
    await pdf.destroy();
  }
}

function invoiceFileName(year, month) {
  const mm = String(month).padStart(2, "0");
  return `invoice-${mm}-${year}.pdf`;
}

function todayIso() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Warm the template so the first preview is quick.
loadAssets().catch(() => {});

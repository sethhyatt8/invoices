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

const assetUrl = (path) => {
  const base = import.meta.env.BASE_URL || "/";
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}${String(path).replace(/^\//, "")}`;
};

const TEMPLATE_URL = assetUrl("invoice-template.pdf");
const FONT_CALADEA_URL = assetUrl("fonts/Caladea-Regular.ttf");
const FONT_TIMES_URL = assetUrl("fonts/LiberationSerif-Regular.ttf");
const SAMPLE_URL = assetUrl("test-source.pdf");

const els = {
  drop: document.getElementById("drop"),
  file: document.getElementById("file"),
  uploadTurn: document.getElementById("upload-turn"),
  userFile: document.getElementById("user-file"),
  fileName: document.getElementById("file-name"),
  useSample: document.getElementById("use-sample"),
  reply: document.getElementById("reply"),
  replyText: document.getElementById("reply-text"),
  extractNote: document.getElementById("extract-note"),
  extractError: document.getElementById("extract-error"),
  after: document.getElementById("after"),
  fixup: document.getElementById("fixup"),
  payments: document.getElementById("payments"),
  total: document.getElementById("total"),
  recalc: document.getElementById("recalc"),
  recalcWrap: document.getElementById("recalc-wrap"),
  month: document.getElementById("month"),
  date: document.getElementById("date"),
  preview: document.getElementById("preview"),
  previewPlaceholder: document.getElementById("preview-placeholder"),
  download: document.getElementById("download"),
  downloadWrap: document.getElementById("download-wrap"),
  fillError: document.getElementById("fill-error"),
  startOver: document.getElementById("start-over"),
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
  sourceName: "",
  extractedPayments: false,
  extractedMonth: false,
  assets: null,
};

els.date.value = state.invoiceDate;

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

for (const eventName of ["dragenter", "dragover", "dragleave", "drop"]) {
  els.drop.addEventListener(eventName, (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
}

els.drop.addEventListener("dragenter", () => els.drop.classList.add("dragover"));
els.drop.addEventListener("dragover", () => els.drop.classList.add("dragover"));
els.drop.addEventListener("dragleave", (event) => {
  if (!els.drop.contains(event.relatedTarget)) {
    els.drop.classList.remove("dragover");
  }
});
els.drop.addEventListener("drop", async (event) => {
  els.drop.classList.remove("dragover");
  const files = event.dataTransfer && event.dataTransfer.files;
  const file = files && [...files].find((item) => isPdfFile(item));
  if (file) await loadSourceFile(file);
  else showExtractError("Please choose a PDF file.");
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

els.startOver.addEventListener("click", () => {
  resetConversation();
});

function isPdfFile(file) {
  const name = (file && file.name ? file.name : "").toLowerCase();
  return file.type === "application/pdf" || name.endsWith(".pdf");
}

async function loadSourceFile(file) {
  showExtractError("");
  state.sourceName = file.name;
  state.totalManual = false;
  state.extractedPayments = false;
  state.extractedMonth = false;
  state.pdfBytes = null;
  els.recalcWrap.hidden = true;
  els.fixup.open = false;
  els.fileName.textContent = file.name;
  els.userFile.hidden = false;
  els.uploadTurn.hidden = true;
  els.drop.classList.add("has-file");
  els.after.hidden = false;
  els.preview.hidden = true;
  els.downloadWrap.hidden = true;
  showReply("Reading the report…", "info", "");

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await extractFromPdfBytes(bytes);
    applyExtraction(result);
    schedulePreview();
  } catch (err) {
    console.error(err);
    const fallback = previousMonth(new Date());
    state.payments = null;
    state.total = null;
    state.year = fallback.year;
    state.month = fallback.month;
    els.payments.value = "";
    els.total.value = "";
    els.month.value = monthInputValue(state.year, state.month);
    showReply(
      `I couldn’t read ${file.name}. Please type the Payments number and check the service month. The invoice date is ${formatLongDate(state.invoiceDate)}.`,
      "low",
      "You can still fill the invoice by typing the Payment amount and month.",
    );
    showExtractError("Could not read that PDF. You can still type the Payments number and month.");
    els.fixup.open = true;
    els.payments.focus();
    schedulePreview();
  }
}

function applyExtraction(result) {
  const notes = [];
  if (result.payments != null) {
    state.payments = result.payments;
    state.extractedPayments = true;
    els.payments.value = formatMoney(result.payments);
    if (!state.totalManual) {
      state.total = invoiceTotalFromPayments(result.payments);
      els.total.value = formatMoney(state.total);
    }
    notes.push(result.paymentsNote);
  } else {
    state.payments = null;
    state.total = state.totalManual ? state.total : null;
    els.payments.value = "";
    if (!state.totalManual) els.total.value = "";
    notes.push(result.paymentsNote);
  }

  if (result.year && result.month) {
    state.year = result.year;
    state.month = result.month;
    state.extractedMonth = true;
    els.month.value = monthInputValue(result.year, result.month);
    notes.push(result.monthNote);
  } else {
    const fallback = previousMonth(new Date());
    state.year = fallback.year;
    state.month = fallback.month;
    state.extractedMonth = false;
    els.month.value = monthInputValue(state.year, state.month);
    notes.push(result.monthNote);
  }

  const confidence = worse(result.paymentsConfidence, result.monthConfidence);
  const incomplete = !state.extractedPayments || !state.extractedMonth;
  if (incomplete) els.fixup.open = true;
  showReply(buildReply(), confidence, notes.filter(Boolean).join(" "));
  if (!state.extractedPayments) els.payments.focus();
  else if (!state.extractedMonth) els.month.focus();
}

function buildReply() {
  const name = state.sourceName || "that PDF";
  const pay = state.payments != null ? formatMoney(state.payments) : null;
  const total = state.total != null ? formatMoney(state.total) : null;
  const monthLabel = formatMonthLabel(state.year, state.month);
  const dateLabel = formatLongDate(state.invoiceDate);
  const parts = [`I read ${name}.`];

  if (state.extractedPayments && state.extractedMonth) {
    parts.push(
      `The Payment amount is ${pay} for ${monthLabel}. At 80%, the invoice total is ${total}. The invoice date is ${dateLabel}.`,
    );
  } else if (!state.extractedPayments && !state.extractedMonth) {
    parts.push(
      `I couldn’t read the Payment amount or the service month. Please type them below. I put ${monthLabel} (last month) as a starting point. The invoice date is ${dateLabel}.`,
    );
  } else if (!state.extractedPayments) {
    parts.push(
      `I found the service month (${monthLabel}), but I couldn’t read the Payment amount. Please type it below. Use Payment, not Patient Payment or Insurance Payment. The invoice date is ${dateLabel}.`,
    );
  } else {
    parts.push(
      `The Payment amount is ${pay}. At 80%, the invoice total is ${total}. I couldn’t tell which month this is for, so I put ${monthLabel} (last month). Please check it. The invoice date is ${dateLabel}.`,
    );
  }
  return parts.join(" ");
}

function worse(a, b) {
  const rank = { high: 0, medium: 1, low: 2, info: 0 };
  const left = rank[a] ?? 0;
  const right = rank[b] ?? 0;
  return left >= right ? a : b;
}

function showReply(text, confidence, note) {
  els.reply.hidden = false;
  els.reply.className = `msg assistant ${confidence || "info"}`;
  els.replyText.textContent = text;
  els.extractNote.hidden = !note;
  els.extractNote.textContent = note || "";
}

function showExtractError(text) {
  els.extractError.hidden = !text;
  els.extractError.textContent = text;
}

function resetConversation() {
  state.payments = null;
  state.total = null;
  state.totalManual = false;
  state.year = null;
  state.month = null;
  state.invoiceDate = todayIso();
  state.pdfBytes = null;
  state.fileName = "invoice.pdf";
  state.sourceName = "";
  state.extractedPayments = false;
  state.extractedMonth = false;

  els.file.value = "";
  els.fileName.textContent = "";
  els.userFile.hidden = true;
  els.uploadTurn.hidden = false;
  els.drop.classList.remove("has-file", "dragover");
  els.reply.hidden = true;
  els.replyText.textContent = "";
  els.extractNote.hidden = true;
  els.extractNote.textContent = "";
  showExtractError("");
  els.fillError.hidden = true;
  els.fillError.textContent = "";
  els.after.hidden = true;
  els.fixup.open = false;
  els.recalcWrap.hidden = true;
  els.payments.value = "";
  els.total.value = "";
  els.month.value = "";
  els.date.value = state.invoiceDate;
  els.download.disabled = true;
  els.downloadWrap.hidden = true;
  els.preview.hidden = true;
  els.preview.replaceChildren(els.previewPlaceholder || placeholderNode());
}

function placeholderNode() {
  const p = document.createElement("p");
  p.className = "placeholder";
  p.id = "preview-placeholder";
  p.textContent = "Filling the invoice…";
  els.previewPlaceholder = p;
  return p;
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
    els.preview.hidden = true;
    els.downloadWrap.hidden = true;
    return;
  }
  els.preview.hidden = false;
  els.downloadWrap.hidden = false;
  if (!els.preview.querySelector("canvas")) {
    els.preview.replaceChildren(placeholderNode());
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
    const width = Math.min(560, els.preview.clientWidth - 20 || 560);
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

function formatLongDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || "").trim());
  if (!match) return isoDate || "today";
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// Warm the template so the first preview is quick.
loadAssets().catch(() => {});

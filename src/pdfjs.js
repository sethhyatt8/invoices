import * as pdfjs from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { extractFromTextItems, itemsFromPdfJs } from "./extract.js";

pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export async function extractFromPdfFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return extractFromPdfBytes(bytes);
}

export async function extractFromPdfBytes(bytes) {
  const loadingTask = pdfjs.getDocument({ data: bytes, useSystemFonts: true });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const items = itemsFromPdfJs(textContent);
    return extractFromTextItems(items, { width: viewport.width, height: viewport.height });
  } finally {
    await pdf.destroy();
  }
}

export { pdfjs };

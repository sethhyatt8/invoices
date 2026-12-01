# Invoice helper

A small web app that fills Emily Crawford’s Advocare invoice from the monthly “33.01 - Enterprise Claim Level” Payment report.

Upload the report. The app reads the **Payment** column (the Summary row, not Patient Payment or Insurance Payment), multiplies by 0.8, and fills the invoice with the service month from the Date Range line and today’s date. You can check the numbers, preview the invoice, and download the PDF. Everything stays in the browser. It never sends email, and the payments PDF is not uploaded anywhere.

The publishable template in `public/invoice-template.pdf` is a blank copy of the invoice layout. Do not put the real filled invoice or the real claim report into this folder or a git repo — those files contain financial information and may contain PHI.

## Run it

```bash
npm install
npm run make-test-pdf
npm run dev
```

Then open the URL Vite prints (usually http://127.0.0.1:5173/invoices/). “Try the sample PDF” loads a fake report with Payment $1,234.56 and Date Range October 2026, which should fill an invoice total of $987.65.

## Build for GitHub Pages

```bash
npm ci
npm run build
```

The built site in `dist/` is served at `https://sethhyatt8.github.io/invoices/` (`base` is `/invoices/` in `vite.config.js`).

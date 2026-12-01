# Invoice helper

A small local web app that fills Emily Crawford’s Advocare invoice from the monthly “33.01 - Enterprise Claim Level” Payment report.

It reads the **Payment** column (the Summary row, not Patient Payment or Insurance Payment), multiplies by 0.8, and puts that on the invoice along with the service month from the Date Range line. She can correct any value, preview the filled invoice, and download the PDF. It never sends email.

The publishable template in `public/invoice-template.pdf` is a blank copy of the invoice layout. Do not put the real filled invoice or the real claim report into this folder or a git repo — those files contain financial information and may contain PHI.

## Run it

```bash
cd app
npm install
npm run make-test-pdf
npm run dev
```

Then open the URL Vite prints (usually http://127.0.0.1:5173). “Try the sample PDF” loads a fake report with Payment $1,234.56 and Date Range October 2026, which should fill an invoice total of $987.65.

Everything runs in the browser. The payments PDF is not uploaded anywhere.

## Outlook drafts

To and Subject are prefilled in the UI (Justine Brown, subject like “Invoice - November 2026”). “Save as Outlook draft” is still a stub. Next it will sign in with Microsoft (MSAL + Graph), create a draft in her work mailbox already addressed to Justine, with the filled PDF attached, and leave it for her to review and send. It will never send on its own.

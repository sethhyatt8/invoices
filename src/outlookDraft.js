/**
 * TODO: Save as Outlook draft
 *
 * This must NEVER send the email. Emily reviews the draft in her work
 * Outlook (advocaredoctors.com) and presses Send herself. The invoice
 * goes back to Justine Brown, who sent the monthly Payment report.
 *
 * Next step, not built yet:
 *  1. Register an Azure app (SPA) in the work tenant, or a multi-tenant
 *     app the tenant admin can consent to.
 *  2. Record the Application (client) ID and a SPA redirect URI that
 *     matches this site (e.g. http://localhost:5173 and the production URL).
 *  3. Request delegated Microsoft Graph permission Mail.ReadWrite.
 *     Mail.Send is not needed and should not be requested.
 *  4. Admin consent may be required on the advocaredoctors.com tenant.
 *  5. Use MSAL.js to sign her in with her work account.
 *  6. POST /me/messages as a draft (do not call sendMail) with the
 *     filled invoice PDF attached, already addressed to the recipient
 *     below.
 *  7. Tell her the draft is in Outlook Drafts, ready to review and send.
 */
export const OUTLOOK_DRAFT_TO_NAME = "Justine Brown";
export const OUTLOOK_DRAFT_TO_EMAIL = "jbrown01@advocaredoctors.com";
export const OUTLOOK_DRAFT_TO = "Justine Brown <jbrown01@advocaredoctors.com>";

export function outlookSubjectForMonth(year, month, formatMonthLabel) {
  if (!year || !month || !formatMonthLabel) return "Invoice";
  const label = formatMonthLabel(year, month);
  return label ? `Invoice - ${label}` : "Invoice";
}

export async function saveOutlookDraft(/* { pdfBytes, fileName, to, subject } */) {
  throw new Error(
    "Save as Outlook draft is not set up yet. Download the PDF for now.",
  );
}

export const OUTLOOK_DRAFT_STATUS =
  "Next: this will sign in to her work Outlook and put the invoice in Drafts, already addressed to Justine. She’ll open it there and press Send. It will never send on its own.";

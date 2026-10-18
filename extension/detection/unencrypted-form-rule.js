// Detection rule: unencrypted-form-submission. A form whose action submits
// over plain http:, so whatever the user types travels unencrypted.
//
// Takes one form observation (scanner/form-scanner.js) and the page it
// came from (scanPage()'s `page`).
//
// Which pages it reports on (decided 2026-10-06, docs/phases.md):
//
//   - A form that declares a password, payment-card or one-time-code field
//     (sensitive-fields.js), on any page: what goes in it would travel
//     unencrypted. HIGH. Payment-card and one-time-code fields were added
//     2026-10-09, following Lesson 10.11.3 §5.
//   - A form without any of those, only from an https: page. Lesson 10.11.3 §4
//     ("External Submission") raises its insecure-destination signal only
//     when "the page is https: and the form's action, or a button's
//     override, is http:", and says "An http: page submitting to http: is
//     not flagged, because the page's own transport is a separate
//     question". A newsletter box on a plain-http site tells the user
//     nothing the address bar doesn't. MEDIUM.
//
// With no page context at all the rule reports, so that missing data can't
// quietly turn into "no finding".
//
// Loopback destinations are exempt. MDN's Secure Contexts page (checked
// 2026-09-29) lists as "potentially trustworthy" a host of 127.0.0.0/8 or
// ::1/128, "localhost" or "localhost.", or one ending in ".localhost" --
// traffic to those never leaves the machine, and browsers treat pages
// served from them as secure. Reporting every local dev server's forms
// would be noise.
//
// Forms with method="dialog" are skipped: per MDN's <form> reference the
// action "is ignored when method="dialog" is set" -- nothing is submitted.
//
// Every submission is checked, including submit buttons whose formaction
// or formmethod overrides the form's own (see form-submissions.js). A
// harmless https action with an http formaction on its button is reported.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { formSubmissions } from "./form-submissions.js";
import { describeSensitiveFields } from "./sensitive-fields.js";

const FINDING_TYPE = "unencrypted-form-submission";

function isLoopbackHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");

  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "[::1]" ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
  );
}

function parseAction(action) {
  try {
    return action ? new URL(action) : null;
  } catch {
    return null;
  }
}

export function detectUnencryptedFormSubmission(form, context) {
  if (!form) {
    return null;
  }

  const sensitiveFields = describeSensitiveFields(form);

  if (!sensitiveFields && context?.page?.protocol === "http:") {
    return null;
  }

  const reasons = [];

  for (const submission of formSubmissions(form)) {
    const action = parseAction(submission.action);

    if (action?.protocol !== "http:" || isLoopbackHost(action.hostname)) {
      continue;
    }

    const reason = submission.viaSubmitButton
      ? `One of the form's buttons sends it to ${action.host} over an unencrypted connection (http:).`
      : `The form sends what's typed into it to ${action.host} over an unencrypted connection (http:).`;

    if (!reasons.includes(reason)) {
      reasons.push(reason);
    }
  }

  if (reasons.length === 0) {
    return null;
  }

  // A password, card number or code sent in the clear is what makes this
  // more than a hygiene issue. Medium otherwise: what a search or newsletter
  // form carries is usually low-stakes.
  let severity = "medium";

  if (sensitiveFields) {
    reasons.push(`The form has ${sensitiveFields}.`);
    severity = "high";
  }

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}

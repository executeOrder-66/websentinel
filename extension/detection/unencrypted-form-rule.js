// Detection rule: unencrypted-form-submission. A form whose action submits
// over plain http:, so whatever the user types travels unencrypted.
//
// Takes one form observation (scanner/form-scanner.js). Unlike the link
// rules this needs no page context: the protocol of the action URL is the
// whole fact.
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

export function detectUnencryptedFormSubmission(form) {
  if (!form) {
    return null;
  }

  const reasons = [];

  for (const submission of formSubmissions(form)) {
    const action = parseAction(submission.action);

    if (action?.protocol !== "http:" || isLoopbackHost(action.hostname)) {
      continue;
    }

    const reason = submission.viaSubmitButton
      ? `A submit button on the form sends it to ${action.host} over http:, which is not encrypted.`
      : `The form submits to ${action.host} over http:, which is not encrypted.`;

    if (!reasons.includes(reason)) {
      reasons.push(reason);
    }
  }

  if (reasons.length === 0) {
    return null;
  }

  // A password sent in the clear is the case that makes this more than a
  // hygiene issue. Medium otherwise: unencrypted search or newsletter forms
  // still exist, and what they carry is usually low-stakes.
  let severity = "medium";

  if (form.hasPasswordField) {
    reasons.push("The form contains a password field.");
    severity = "high";
  }

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}

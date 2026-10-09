// Detection rule: sensitive-form-other-host. A form that declares a
// password, payment-card or one-time-code field (sensitive-fields.js) and
// whose action points at a different, unrelated host than the page it sits
// on.
//
// Until 2026-10-09 this was password-form-other-host and looked at password
// fields only. Lesson 10.11.3 §5 ("Creating Form Findings") lets the same
// three kinds of field trigger its finding, so card and code fields now count
// too, and the type was renamed to say so.
//
// This is the observable shape of a common phishing pattern: a sign-in or
// payment page that looks like one service and posts what the user types to
// a collector somewhere else. It is also the shape of some legitimate setups
// -- single sign-on providers, a marketing site posting to a separately
// hosted app -- so the reason text states the two hosts and stops there
// (CLAUDE.md hard boundary #4). The finding makes the mismatch visible; the
// user is the one who knows whether it belongs.
//
// "Unrelated" uses host-relations.js, shared with the text/destination
// mismatch rule: "www.example.com" posting to "login.example.com" is
// related (one is a subdomain of the other once "www." is set aside), but
// "shop.example.com" posting to "login.example.com" is not, because
// telling sibling subdomains apart from unrelated hosts needs the public
// suffix list. That will produce some findings on legitimate multi-host
// sites; it is recorded in docs/phases.md rather than papered over.
//
// Takes the form observation plus the page it came from (scanPage()'s
// `page`), because the question is about the relationship between them.
//
// Every submission is checked, including submit buttons whose formaction
// overrides the form's own (see form-submissions.js). Pointing a form's own
// action at the page's host and hiding the real destination in a button's
// formaction is exactly the kind of evasion this closes.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { hostsAreRelated } from "./host-relations.js";
import { formSubmissions } from "./form-submissions.js";
import { describeSensitiveFields } from "./sensitive-fields.js";

const FINDING_TYPE = "sensitive-form-other-host";

function hostnameOf(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

export function detectSensitiveFormOtherHost(form, context) {
  const sensitiveFields = describeSensitiveFields(form);

  if (!sensitiveFields) {
    return null;
  }

  const page = context?.page;
  const pageHost = page ? hostnameOf(`${page.protocol}//${page.host}`) : null;

  if (!pageHost) {
    return null;
  }

  const reasons = [];

  for (const submission of formSubmissions(form)) {
    // Only http(s) destinations on another origin can be "another host".
    if (submission.destination?.category !== "cross-origin") {
      continue;
    }

    const actionHost = hostnameOf(submission.action);

    if (!actionHost || hostsAreRelated(actionHost, pageHost)) {
      continue;
    }

    const reason = submission.viaSubmitButton
      ? `The form declares ${sensitiveFields}, and one of its submit buttons sends it to "${actionHost}", not to this page's host "${pageHost}".`
      : `The form declares ${sensitiveFields}, and its action resolves to "${actionHost}", not to this page's host "${pageHost}".`;

    if (!reasons.includes(reason)) {
      reasons.push(reason);
    }
  }

  if (reasons.length === 0) {
    return null;
  }

  const severity = "medium";

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}

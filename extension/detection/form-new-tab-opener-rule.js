// Detection rule: form-new-tab-opener-access (decision 0032, flag F30). A
// form can open the page it sends to in a new tab or a named window, and
// that page can then change what this tab shows, as a link's can. HTML's
// "get an element's noopener" and "get an element's target" are defined for
// "an a, area, or form element", and a submit button's formtarget is the
// target given for its submission. Measured in Brave (decision 0032 §2):
// _blank with rel="opener", a named window without noopener or noreferrer,
// a button's formtarget naming a window, and rel="opener" under
// <base target="_blank"> each opened a tab with an opener; plain _blank and
// a named window with rel="noopener" or "noreferrer" didn't; a target naming
// a frame on the page loaded inside it, with no new window.
//
// One reason per submission (form-scanner.js's submissionTargets: the
// form's own, and each submit control that sets formaction, formmethod or
// formtarget) that goes to another origin over http(s), opens a page with
// access back by the link rule's own test (openerAccessKind), and doesn't
// name a frame on this page. Origins, as the link rule compares, not the
// host-name test the other form rules use: a same-origin page could already
// reach this one. A "dialog" submission navigates nowhere and is skipped.
//
// Low, as for links: sign-in and payment hand-offs use this on purpose.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { openerAccessKind } from "./new-tab-opener-rule.js";

const FINDING_TYPE = "form-new-tab-opener-access";

function hostOf(action) {
  try {
    return new URL(action).hostname;
  } catch {
    return null;
  }
}

export function detectFormNewTabOpenerAccess(form) {
  const rel = form?.rel ?? [];
  const reasons = [];

  for (const submission of form?.submissionTargets ?? []) {
    if (submission.method === "dialog" || submission.targetsFrame === true) {
      continue;
    }
    if (submission.destination?.isHttp !== true || submission.destination.sameOrigin) {
      continue;
    }
    const kind = openerAccessKind(submission.effectiveTarget, rel);
    const host = hostOf(submission.action);
    if (kind === null || host === null) {
      continue;
    }
    const sends = submission.viaSubmitButton ? `One of the form's buttons sends it to ${host}` : `The form sends what's typed into it to ${host}`;
    reasons.push(
      kind === "blank"
        ? `${sends} in a new tab and lets that site change what this tab shows. Browsers block this by default; this page turned it back on (rel="opener").`
        : `${sends} in a window named "${submission.effectiveTarget}", and that site can change what this tab shows. Browsers block this by default only for target="_blank", and this form has no rel="noopener".`
    );
  }

  if (reasons.length === 0) {
    return null;
  }
  const severity = "low";
  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}

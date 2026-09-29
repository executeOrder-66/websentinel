// Detection rule: new-tab-opener-access. A deliberately narrowed version of
// the "new-tab navigation" entry in docs/models.md's MVP finding types.
//
// Why narrowed. "This link opens a new tab" is not evidence of anything --
// it describes a large share of all outbound links on the web -- and
// reporting it would add a finding to nearly every page without telling
// the user anything worth acting on. The risk historically attached to new
// tabs was the opened page using `window.opener` to navigate the original
// tab somewhere else ("reverse tabnabbing"). Browsers have since closed
// that by default. Per MDN, checked 2026-09-29:
//
//   - rel/noopener: "Setting target="_blank" on <a>, <area> and <form>
//     elements implicitly provides the same rel behavior as setting
//     rel="noopener" which does not set window.opener."
//   - rel (overview table): `opener` is "Effectively, the opposite of
//     noopener"; `noreferrer` "has the same effect as noopener".
//
// So the one observable case left is a page explicitly opting back in:
// target="_blank" plus rel="opener", pointing at another origin. That is
// rare, it is specific, and it is what this rule reports.
//
// Not covered, stated rather than guessed at:
//   - rel containing both "opener" and "noopener"/"noreferrer". MDN does
//     not say which wins. This rule takes the conservative reading and does
//     not fire, so it cannot report an exposure that may not exist.
//   - Named targets (target="checkout") and non-lowercase "_blank". Whether
//     the implicit-noopener default applies to those was not verified, so
//     only the exact "_blank" keyword MDN documents is matched.
//   - <form target="_blank">: no form rules exist yet (see LINK_RULES in
//     service-worker.js).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "new-tab-opener-access";

export function detectNewTabOpenerAccess(link) {
  if (link?.target !== "_blank") {
    return null;
  }

  const rel = link.rel ?? [];

  if (!rel.includes("opener") || rel.includes("noopener") || rel.includes("noreferrer")) {
    return null;
  }

  // A same-origin page could already reach this one; handing it
  // window.opener adds nothing. Only a different origin gains access it
  // would not otherwise have.
  if (link.destination?.isHttp !== true || link.destination.sameOrigin) {
    return null;
  }

  // Low: the page chose this deliberately, and there are legitimate uses
  // (sign-in and payment hand-offs that report back to the opener). The
  // finding exists so the choice is visible, not because it implies intent.
  const severity = "low";

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [
    `The link opens ${link.url.hostname} in a new tab with rel="opener", giving that page a window.opener reference back to this one. Browsers withhold that reference from target="_blank" links unless the page opts in like this.`
  ]);
}

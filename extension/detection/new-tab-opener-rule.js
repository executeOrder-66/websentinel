// Detection rule: new-tab-opener-access. A deliberately narrowed version of
// the "new-tab navigation" entry in docs/models.md's MVP finding types.
//
// Why narrowed. "This link opens a new tab" is not evidence of anything --
// it describes a large share of all outbound links on the web -- and
// reporting it would add a finding to nearly every page without telling
// the user anything worth acting on. The risk historically attached to new
// tabs was the opened page using `window.opener` to navigate the original
// tab somewhere else ("reverse tabnabbing"). Browsers have since closed
// that by default for target="_blank". Per MDN, checked 2026-09-29:
//
//   - rel/noopener: "Setting target="_blank" on <a>, <area> and <form>
//     elements implicitly provides the same rel behavior as setting
//     rel="noopener" which does not set window.opener."
//   - rel (overview table): `opener` is "Effectively, the opposite of
//     noopener"; `noreferrer` "has the same effect as noopener".
//
// The HTML Standard (WHATWG, read 2026-11-26), "get an element's noopener":
// "If element's link types include the noopener or noreferrer keyword,
// then return true." Then, if they "do not include the opener keyword" and
// "target is an ASCII case-insensitive match for "_blank"", true; else
// false. So the opened page keeps access back to this one (decision 0028):
//   - with target _blank, in any case, and rel="opener" (the links
//     fixture's n12 and n13);
//   - with a named window (any target but _self, _parent, _top or _blank,
//     in any case), unless rel has noopener or noreferrer (n14). Browsers'
//     default covers only _blank;
// and never when rel has noopener or noreferrer, opener or not. The target
// is the link's own, else the page's <base target> ("get an element's
// target"), which the scanner records as `effectiveTarget` (m3). Measured
// in Brave on 2026-11-14: n12 to n14 and m3 each opened a tab with an
// opener.
//
// Only a link to another origin over http(s) is reported: a same-origin
// page could already reach this one.
//
// Not covered, stated rather than guessed at:
//   - a name that matches a frame on this page: the link loads in that
//     frame, not a new window, and the reason still says "a window named";
//   - <form target>: the form rules don't read a target, and the form
//     scanner doesn't record a form's rel or a button's formtarget (flag
//     F30).

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "new-tab-opener-access";

// Targets that keep the link in this tab: none, "", and the three keywords.
const THIS_TAB = ["", "_self", "_parent", "_top"];

// ASCII case-insensitive, as the standard compares target keywords: only
// A to Z are folded, so a lookalike letter outside ASCII leaves a name a
// name.
function asciiLowercase(value) {
  return value.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

export function detectNewTabOpenerAccess(link) {
  // An observation from before decision 0028 has only the raw target.
  const target = link?.effectiveTarget !== undefined ? link.effectiveTarget : link?.target;
  if (typeof target !== "string") {
    return null;
  }

  const keyword = asciiLowercase(target);
  if (THIS_TAB.includes(keyword)) {
    return null;
  }

  const rel = link.rel ?? [];
  if (rel.includes("noopener") || rel.includes("noreferrer")) {
    return null;
  }

  const blank = keyword === "_blank";
  if (blank && !rel.includes("opener")) {
    return null;
  }

  // A same-origin page could already reach this one; handing it
  // window.opener adds nothing. Only a different origin gains access it
  // would not otherwise have.
  if (link.destination?.isHttp !== true || link.destination.sameOrigin) {
    return null;
  }

  // Low: there are legitimate uses (sign-in and payment hand-offs that
  // report back to the opener). The finding exists so the access is
  // visible, not because it implies intent.
  const severity = "low";
  const host = link.url.hostname;

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), [
    blank
      ? `The link opens ${host} in a new tab and lets that site change what this tab shows. Browsers block this by default; this page turned it back on (rel="opener").`
      : `The link opens ${host} in a window named "${target}", and that site can change what this tab shows. Browsers block this by default only for target="_blank" links, and this link has no rel="noopener".`
  ]);
}

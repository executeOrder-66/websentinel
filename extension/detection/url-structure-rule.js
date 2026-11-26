// Detection rule: suspicious-url-structure, built on Lesson 10.5.3's
// finding pattern. This is the repo's own first rule: in the current
// course, the first detection rule is overlay detection in Chapter 10.6
// (see docs/lesson-map.md). It is deliberately scoped to what the project
// had actually built when it was written.
//
// Scope note: docs/models.md's "MVP finding types" lists five candidates
// (external destination, new-tab navigation, download-indicator link,
// mismatched visible-text-vs-destination, suspicious URL pattern). This
// rule implements only "suspicious URL pattern". When it was written, that
// was the only one Phase 5's scanner output could support; the mismatch,
// download and new-tab types have since got their own rules once the
// scanner collected what they need (docs/models.md). "External destination" specifically
// is NOT implemented as its own rule: Lesson 10.4.2 §3 ("Classification Is
// Not Detection") and §7 ("Treating `cross-origin` as a warning by itself")
// explicitly warn against treating cross-origin alone as suspicious, so a
// same-origin/cross-origin-only rule would just be the noisy heuristic that
// lesson tells us not to build.
//
// Input: one link observation as scanLinks() produces it -- not a bare
// signals array, because this rule also needs `url.protocol` and, for
// javascript: links, `url.pathname` and `url.pathTruncated` (see below);
// re-deriving those from a signal's human-readable `reason` string would be
// fragile.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "suspicious-url-structure";

export function detectSuspiciousUrlStructure(link) {
  const signals = link?.signals ?? [];
  const hasName = hasNameBeforeSite(link);

  if (signals.length === 0 && !hasName) {
    return null;
  }

  // Links with a chrome-extension: destination are almost always injected
  // into the DOM by some OTHER extension the user has installed, not
  // authored by the page being scanned. The 2026-09-29 smoke test
  // (docs/phases.md; run in Brave) hit exactly this: the sole finding on
  // youtube.com was "The destination uses the chrome-extension: scheme,"
  // contributed by an unrelated extension's injected UI. That is a
  // statement about the user's browser setup, not about the page, and it
  // inflates the risk score by 10 on any page where any extension injects
  // a link.
  //
  // This is dropped here in detection/ rather than in
  // scanner/url-heuristics.js on purpose: the scanner is CORRECT that a
  // non-http(s) destination exists, and detectSpecialScheme() is right to
  // report it. What changes is the interpretation -- an extension-injected
  // destination is not evidence about the page -- and interpretation is
  // detection's job (CLAUDE.md's scanner/detection separation).
  //
  // Known limitation, stated rather than papered over: a page could itself
  // author <a href="chrome-extension://...">, and the DOM gives no way to
  // tell that apart from an injected link. Suppressing both is the
  // deliberate trade -- the injected case is common and the page-authored
  // case is rare and, on its own, weak evidence anyway.
  if (link?.url?.protocol === "chrome-extension:") {
    return null;
  }

  const reasons = signals.map((signal) => signal.reason);

  // A javascript: destination that runs code is the one case reported on a
  // single signal. Navigating to it executes that code, which is
  // qualitatively different from an ordinary special scheme like mailto: or
  // tel:. Lesson 10.4.3 §3 ("`javascript:` URLs Deserve a Specific Mention")
  // makes the same point and leaves "distinguishing schemes further" to "a
  // later, more specific rule", which is what this is. It still isn't proof
  // of an attack, so it raises severity rather than blocking anything --
  // CLAUDE.md's hard boundaries rule out blocking in this MVP pass.
  //
  // A placeholder (javascript:void(0) and its variants) runs nothing, so it
  // produces no finding. It is how pages build menus whose behaviour lives
  // in a click handler, and the 2026-09-30 real-site scans showed one such
  // link scoring a whole page 40/100 (docs/phases.md).
  if (link?.url?.protocol === "javascript:") {
    if (isScriptPlaceholder(link.url)) {
      return null;
    }

    return createFinding(FINDING_TYPE, "high", getSeverityWeight("high"), [
      ...reasons,
      "Clicking it would run code on this page instead of opening a page."
    ]);
  }

  // A user name, or a name and password, before an http(s) link's site is
  // the second case reported on its own (decision 0031, flag F4). In
  // https://bank.example@other.example/ everything before the "@" is a user
  // name, and the link goes to other.example: read from the left, the
  // address looks like bank.example's. Measured in headless Brave
  // (2026-11-26): a click goes where the part after the "@" says, with no
  // warning. The scanner keeps only whether the address had one
  // (hasUrlCredentials, Lesson 10.4.1 §3), and this reads that field, as
  // Lesson 10.4.3 §4 says a heuristic should. The reason never holds the
  // name or password, which WebSentinel doesn't keep. Reported whether the
  // link leaves this site or not: a page that puts a bank's name before its
  // own address is the trick itself. Medium: it misleads about where a
  // link goes, and runs nothing.
  if (hasName) {
    return createFinding(FINDING_TYPE, "medium", getSeverityWeight("medium"), [
      ...reasons,
      `The address has a user name or password before the site's name, ending in "@". The link goes to ${link.url.hostname}, not to whatever comes before the "@".`
    ]);
  }

  // Every other signal needs company. Lesson 10.5.1 §4 ("Why One Signal Is
  // Rarely Enough"): "A rule that fires on one signal alone is usually a
  // rule that will fire constantly on ordinary pages." The 2026-09-30 scans
  // bore that out -- The Pirate Bay's findings were single cryptocurrency
  // payment links -- so a lone mailto:, tel:, long hostname or punycode
  // label is no longer reported (decided 2026-10-03). Two or more signals
  // on one destination (an IP address with an explicit port, say) are.
  //
  // Severity doesn't climb with the count beyond that. Lesson 10.4.3 §5:
  // "the number of signals fired says nothing reliable about risk."
  if (signals.length < 2) {
    return null;
  }

  return createFinding(FINDING_TYPE, "medium", getSeverityWeight("medium"), reasons);
}

// Whether an http(s) link's address had a user name or password before its
// site (the scanner's hasUrlCredentials, decision 0031).
function hasNameBeforeSite(link) {
  return (
    link?.destination?.isHttp === true &&
    link.url?.hasUrlCredentials === true &&
    typeof link.url.hostname === "string" &&
    link.url.hostname !== ""
  );
}

// A javascript: URL that runs nothing: empty, ";", "void(0)" or "void 0",
// optionally ending in ";" and padded with whitespace. Anything else is
// treated as code.
const SCRIPT_PLACEHOLDER = /^\s*(?:void\s*\(\s*0\s*\)|void\s+0)?\s*;?\s*$/;

// Every uncertain case resolves toward "code", so missing or ambiguous data
// can't quietly turn into "no finding":
// - no stored path string at all;
// - a path the scanner cut at its length cap (url-utils.js). A long run of
//   spaces after "void(0)" could otherwise push real code past the cut;
// - percent-encoding that doesn't decode. Browsers decode a javascript:
//   URL before running it, so "void%280%29" is a placeholder and
//   "void(0)%3Balert(1)" is not, and an encoding that won't decode isn't
//   trusted either way.
function isScriptPlaceholder(url) {
  if (typeof url.pathname !== "string" || url.pathTruncated) {
    return false;
  }

  try {
    return SCRIPT_PLACEHOLDER.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

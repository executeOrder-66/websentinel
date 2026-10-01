// Detection rule: suspicious-url-structure, built on Lesson 10.5.3's
// finding pattern. This is the repo's own first rule: in the current
// course, the first detection rule is overlay detection in Chapter 10.6
// (see docs/lesson-map.md). It is deliberately scoped to what the project
// had actually built when it was written.
//
// Scope note: docs/models.md's "MVP finding types" lists five candidates
// (external destination, new-tab navigation, download-indicator link,
// mismatched visible-text-vs-destination, suspicious URL pattern). This
// rule implements only "suspicious URL pattern" -- the one Phase 5's
// scanner output can actually support without inventing new observations.
// The other four all need signals the scanner doesn't collect yet (a
// link's `target` attribute, file-extension/download heuristics, or
// text-vs-destination comparison), so implementing them here would mean
// fabricating data, not detecting it. "External destination" specifically
// is NOT implemented as its own rule: Lesson 10.4.2 §3 ("Classification Is
// Not Detection") and §7 ("Treating `cross-origin` as a warning by itself")
// explicitly warn against treating cross-origin alone as suspicious, so a
// same-origin/cross-origin-only rule would just be the noisy heuristic that
// lesson tells us not to build.
//
// Input: one link observation as scanLinks() produces it --
// { text, url, destination, signals } -- not a bare signals array, because
// this rule also needs `url.protocol` directly (see below), and re-deriving
// that from a signal's human-readable `reason` string would be fragile.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

const FINDING_TYPE = "suspicious-url-structure";

export function detectSuspiciousUrlStructure(link) {
  const signals = link?.signals ?? [];

  if (signals.length === 0) {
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

  // A javascript: destination is more than a weak structural signal:
  // navigating to one executes code, which is qualitatively different from
  // an ordinary special scheme like mailto: or tel:. Lesson 10.4.3 §3
  // ("`javascript:` URLs Deserve a Specific Mention") makes the same point
  // and leaves "distinguishing schemes further" to "a later, more specific
  // rule", which is what this is. That still isn't proof of an attack (the lesson is
  // explicit about that too), so it raises severity rather than blocking
  // anything -- CLAUDE.md's hard boundaries rule out detection code that
  // blocks or intercepts navigation in this MVP pass regardless.
  const isJavaScriptUrl = link?.url?.protocol === "javascript:";

  // Multiple independent signals are stronger evidence than one weak
  // signal alone (Lesson 10.5.1 §4, "Why One Signal Is Rarely Enough") --
  // so severity reflects how much structural evidence combined, not just
  // whether any single heuristic fired.
  //
  // OPEN TENSION, flagged 2026-10-01 (docs/phases.md): that same section
  // warns "A rule that fires on one signal alone is usually a rule that will
  // fire constantly on ordinary pages", and Lesson 10.4.3 §5 says "the
  // number of signals fired says nothing reliable about risk". This rule
  // still reports a single signal as low and grades the rest by count. Left
  // unchanged pending a tuning decision, not because it was judged right.
  let severity;
  if (isJavaScriptUrl) {
    severity = "high";
  } else if (signals.length > 1) {
    severity = "medium";
  } else {
    severity = "low";
  }

  return createFinding(
    FINDING_TYPE,
    severity,
    getSeverityWeight(severity),
    reasons
  );
}

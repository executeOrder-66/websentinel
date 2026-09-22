// Detection rule: suspicious-url-structure. Per Lesson 10.5.3, combined
// with the "Combining Weak Signals" idea from Lesson 10.4.3 Sec. 24-25 --
// this is the first real detection rule in the project, and it is
// deliberately scoped to what the project has actually built so far.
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
// is NOT implemented as its own rule: Lesson 10.4.2 Sec. 35 explicitly
// warns against treating cross-origin alone as suspicious, so a same-
// origin/cross-origin-only rule would just be the noisy heuristic that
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

  const reasons = signals.map((signal) => signal.reason);

  // A javascript: destination is more than a weak structural signal --
  // per Lesson 10.4.3 Sec. 19-20, navigating to one executes code, which
  // is qualitatively different from an ordinary special scheme like
  // mailto: or tel:. That still isn't proof of an attack (the lesson is
  // explicit about that too), so it raises severity rather than blocking
  // anything -- CLAUDE.md's hard boundaries rule out detection code that
  // blocks or intercepts navigation in this MVP pass regardless.
  const isJavaScriptUrl = link?.url?.protocol === "javascript:";

  // Multiple independent signals are stronger evidence than one weak
  // signal alone (Lesson 10.4.3 Sec. 24-25, Lesson 10.5.1 Sec. 15) -- so
  // severity reflects how much structural evidence combined, not just
  // whether any single heuristic fired.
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

// Runs every detection rule over the scan's observations and returns the
// page's Findings, aggregated to one per type.
//
// Lives in detection/ rather than in service-worker.js so it can be
// imported directly: service-worker.js registers chrome.runtime listeners
// when it loads, so Node tests can't import it, and the pipeline test used
// to keep a hand-maintained copy of this loop instead. A copy that drifts
// from the real thing tests nothing, so there is now one implementation,
// used by both.
//
// Per Lesson 10.5.3 Page 8's "finding returned -> detected; null returned
// -> not detected" pattern, applied across every link on the page rather
// than just one. The per-element Findings are then collapsed to one per
// type before they reach the risk engine (see aggregate-findings.js for
// why: a page with hundreds of links would otherwise pin the score at its
// cap and bury the popup in near-identical entries).

import { detectSuspiciousUrlStructure } from "./url-structure-rule.js";
import { detectTextDestinationMismatch } from "./text-destination-mismatch-rule.js";
import { detectDownloadIndicator } from "./download-indicator-rule.js";
import { detectNewTabOpenerAccess } from "./new-tab-opener-rule.js";
import { aggregateFindings } from "./aggregate-findings.js";

// Every detection rule that takes a single link observation. Adding a rule
// here is all it takes to get it into the pipeline.
export const LINK_RULES = [
  detectSuspiciousUrlStructure,
  detectTextDestinationMismatch,
  detectDownloadIndicator,
  detectNewTabOpenerAccess
];

export function collectFindings(observations) {
  const links = observations?.links ?? [];
  const findings = [];

  for (const link of links) {
    for (const rule of LINK_RULES) {
      const finding = rule(link);

      if (finding) {
        findings.push(finding);
      }
    }
  }

  return aggregateFindings(findings);
}

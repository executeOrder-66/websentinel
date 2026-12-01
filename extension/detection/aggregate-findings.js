// Finding aggregation: collapses the per-element Findings a detection rule
// produces into one page-level Finding per type.
//
// Why this exists. Detection rules run per element -- url-structure-rule.js
// examines one link and returns one Finding -- and the service worker runs
// them across every link on the page. Without this step, a page with forty
// links that each open in a new tab yields forty Findings, and
// risk-engine.js sums all forty against its cap of 100. Two things break at
// once: the score pins at 100 and can no longer distinguish forty ordinary
// links from a genuinely dangerous page, and the popup renders forty
// near-identical entries. The 2026-09-29 smoke test found pages with 700
// links (docs/phases.md), so this is the normal case, not a pathological
// one.
//
// Lesson 10.5.3 §6 ("Duplicate Findings Can Double-Count") names the same
// problem from the other side -- the Risk Engine counts one condition once
// per finding -- and says "Real deduplication, if it's ever needed, is a
// later concern." This module is that later step, applied by type. Each
// merged Finding still describes one pattern, as Lesson 7.2.1 §6 asks of
// findings ("each describing one detected pattern").
//
// What this is NOT: a detection rule. It decides nothing about whether a
// pattern matched -- the rules already did that. It only restates Findings
// that already exist at page scope instead of element scope, which is why
// it lives in detection/ next to the rules whose output it reshapes, and
// not in risk/ (which must only sum what it is given) or popup/ (which must
// not compute anything at all). See CLAUDE.md's pipeline separation.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";

// Severity rank is derived from risk-engine.js's own weight table rather
// than from a second ordering constant declared here. Lesson 10.5.2 §4
// centralizes the severity scale so it isn't "scattered across every
// detection rule" -- retuning weights should not silently leave a stale
// ordering behind. An unrecognized severity weighs 0 and therefore ranks
// lowest, matching the risk engine's zero-for-unknown rule rather than
// throwing.
function isMoreSevere(candidate, current) {
  return getSeverityWeight(candidate) > getSeverityWeight(current);
}

export function aggregateFindings(findings) {
  const byType = new Map();

  for (const finding of findings ?? []) {
    const existing = byType.get(finding.type);

    if (!existing) {
      // `seen` answers "kept already?" without walking the list: checking
      // each new reason against every kept one took about 5 seconds for
      // 12,000 long reasons (decision 0043, flag F33). Set.has and
      // Array.includes compare the same way (SameValueZero), so the same
      // reasons are kept, in the same order.
      byType.set(finding.type, {
        severity: finding.severity,
        reasons: [...finding.reasons],
        seen: new Set(finding.reasons),
        count: finding.count ?? 1
      });
      continue;
    }

    // The merged Finding takes the highest severity seen for this type, not
    // an average or a sum. One high-severity link among thirty low ones is
    // still a high-severity observation about the page; averaging it away
    // would hide exactly the element the user most needs to see.
    if (isMoreSevere(finding.severity, existing.severity)) {
      existing.severity = finding.severity;
    }

    // Reasons are deduplicated by their exact text. Rule reason strings are
    // templated, so thirty links with long hostnames collapse to the single
    // sentence they all share, while genuinely different evidence (a
    // different port, a different label count) is preserved as its own
    // entry. Deduplication is what keeps this list bounded in practice --
    // there is deliberately no cap on its length, because truncating
    // evidence would undercut the explainability the project exists for
    // (README.md), and `count` already carries the magnitude separately.
    for (const reason of finding.reasons) {
      if (!existing.seen.has(reason)) {
        existing.seen.add(reason);
        existing.reasons.push(reason);
      }
    }

    existing.count += finding.count ?? 1;
  }

  // Each type now contributes its severity weight exactly once, which is
  // what removes the saturation problem described at the top of this file.
  return Array.from(byType, ([type, merged]) =>
    createFinding(
      type,
      merged.severity,
      getSeverityWeight(merged.severity),
      merged.reasons,
      merged.count
    )
  );
}

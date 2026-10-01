// Finding factory. Per Lesson 10.5.3 §1 ("One Shape, Not Five"): a single,
// shared way to build the Finding shape (docs/models.md: {type, severity,
// score, reasons, count}) so every detection rule produces the same
// structure instead of drifting -- the lesson's examples: "one rule calls
// the field `level` instead of `severity`, another omits `reasons`
// entirely, another returns a bare `true`." The lesson's factory
// (models/finding.js, §2) has the first four fields; `count` is this repo's
// addition, explained below.
//
// This function does not detect anything. It has one job: assemble an
// already-decided result into WebSentinel's standard shape. The decision
// of whether a pattern matched, and what severity/reasons apply, belongs
// to the calling detection rule (see url-structure-rule.js).

// `count` is how many observed elements this Finding stands for. A rule
// examining a single element leaves it at its default of 1; aggregation
// (aggregate-findings.js) sets it when it merges same-type Findings into
// one page-level Finding. It exists because the popup and the risk score
// both need to distinguish "one link does this" from "forty links do this"
// without the Finding list itself growing to forty entries -- see
// docs/models.md's Finding section for the full reasoning.
export function createFinding(type, severity, score, reasons, count = 1) {
  return {
    type,
    severity,
    score,
    reasons,
    count
  };
}

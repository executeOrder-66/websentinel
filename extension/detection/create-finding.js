// Finding factory. Per Lesson 10.5.3 Page 4 ("Creating Findings
// Consistently"): a single, shared way to build the Finding shape
// (docs/models.md: {type, severity, score, reasons}) so every detection
// rule produces the same structure instead of each one inventing its own
// ad hoc fields (the lesson's own counter-examples: {level, points},
// {findingType, explanation}, or a bare `true`).
//
// This function does not detect anything. It has one job: assemble an
// already-decided result into WebSentinel's standard shape. The decision
// of whether a pattern matched, and what severity/reasons apply, belongs
// to the calling detection rule (see url-structure-rule.js).

export function createFinding(type, severity, score, reasons) {
  return {
    type,
    severity,
    score,
    reasons
  };
}

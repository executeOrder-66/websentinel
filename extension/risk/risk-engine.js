// Risk Engine. Per Lesson 10.5.2: combines Findings (docs/models.md's
// Finding shape: {type, severity, score, reasons, count}) into a bounded,
// 0-100 heuristic summary -- NOT a probability of maliciousness (§2, "A
// Score Is a Summary, Not a Probability"), and not a website-reputation
// verdict (§7: "no remote reputation lookups").
//
// It returns { score, contributions } rather than a bare number, the same
// shape as the lesson's own calculateRisk() (§4): "returning only the
// number would make 'why is it 75?' unanswerable." Once the score caps at
// 100, "a page with 3 high findings and one with 12 both read 100, which is
// exactly why the findings themselves must never be discarded" (§3).
//
// Scope boundary (§7, "Scanning the DOM or creating findings inside the
// Risk Engine"): this module ONLY sums weighted
// contributions and caps the total. It does not scan the DOM, does not
// decide what counts as a finding, and does not get called from the
// scanner or the popup's own logic -- those stay on their own side of the
// scanner/detection/risk/UI separation in CLAUDE.md.

const SEVERITY_WEIGHTS = {
  low: 10,
  medium: 25,
  high: 40
};

const MAX_SCORE = 100;

// An unrecognized severity contributes 0 rather than throwing, so one
// malformed finding can't crash the whole risk calculation -- Lesson
// 10.5.2 §4: "an unexpected severity value should never produce a broken
// score, just a zero contribution."
//
// Exported (not just used internally) so detection/ can stamp a Finding's
// own `score` field from this exact table when a rule matches -- Lesson
// 10.5.3's examples (§3, §4) give a medium finding a score of 25, the
// medium weight from Lesson 10.5.2 §3. Duplicating {low:10, medium:25,
// high:40} inside detection/ instead would bring back exactly what Lesson
// 10.5.2 §4 centralizes SEVERITY_WEIGHTS to avoid: "values scattered across
// every detection rule", so that retuning means updating every copy.
export function getSeverityWeight(severity) {
  return SEVERITY_WEIGHTS[severity] ?? 0;
}

export function calculateRisk(findings) {
  let total = 0;
  const contributions = [];

  for (const finding of findings) {
    const points = getSeverityWeight(finding.severity);

    total += points;

    contributions.push({
      type: finding.type,
      severity: finding.severity,
      points
    });
  }

  return {
    score: Math.min(total, MAX_SCORE),
    contributions
  };
}

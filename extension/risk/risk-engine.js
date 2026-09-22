// Risk Engine. Per Lesson 10.5.2: combines Findings (docs/models.md's
// Finding shape: {type, severity, score, reasons}) into a bounded, 0-100
// heuristic summary -- NOT a probability of maliciousness, and not a
// website-reputation or antivirus verdict. See Sec. 6/32-34.
//
// This is deliberately the lesson's "stretch exercise" shape, not its
// "basic exercise" one: it returns { score, contributions } rather than a
// bare number. Per Sec. 8 ("Findings Must Remain Visible") and Sec. 25
// ("Score and Evidence Are Complementary"), a number alone can't explain
// itself -- score 100 from three high-severity findings and score 100 from
// twelve look identical without the contributions list. There is no
// separate bare-number function here alongside this one; that would just
// be the same logic twice, which the project's own instructions ask to
// avoid.
//
// Scope boundary (Sec. 27, 44-46): this module ONLY sums weighted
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
// malformed finding can't crash the whole risk calculation -- see Sec. 19,
// "never allow malformed input to produce an unpredictable score."
//
// Exported (not just used internally) so detection/ can stamp a Finding's
// own `score` field from this exact table when a rule matches -- per
// Lesson 10.5.3 Page 2, a finding's score IS the severity weight from
// 10.5.2's model ("a medium finding can therefore contribute: 25 points").
// Duplicating {low:10, medium:25, high:40} inside detection/ instead would
// be exactly the "scattered constants" maintenance problem Lesson 10.5.2
// Sec. 18 warns against -- retuning weights would then require finding and
// updating every copy instead of one.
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

// Presentation helpers shared by the popup (popup.js) and the full-report
// page (report/report.js), so the two always describe a finding the same
// way. Labels, wording and ordering only: nothing here detects, scores, or
// decides severity -- those arrive with the Finding (CLAUDE.md: the popup
// presents; it does not scan, score, or detect).
//
// A classic script, loaded with a <script> tag before each page's own
// script; its functions are globals on that page. It's also a content
// script (manifest.json), so Inspect Mode's panel (inspect/panel.js) words
// findings the same way; none of its names clash with the scanners'.

// Human-readable labels for finding types. Falls back to the raw type
// string for any type not in this map, so a future finding type doesn't
// silently disappear or crash a page.
const FINDING_TYPE_LABELS = {
  "suspicious-url-structure": "Potentially suspicious URL structure",
  "text-destination-mismatch": "Link text does not match its destination",
  "download-indicator-link": "Link appears download-related",
  "new-tab-opener-access": "New tab can reach back to this page",
  "unencrypted-form-submission": "Form's destination isn't encrypted",
  "sensitive-form-other-host": "Sensitive form's destination is another host",
  "possible-click-interception": "Nearly invisible layer may catch clicks",
  "new-tab-after-press": "New tab opened after a press on this page"
};

// What a finding's count counts. Most rules run per element; the new-tab
// rule runs per tab opened, so "3 elements" would misdescribe it.
const FINDING_COUNT_NOUNS = {
  "new-tab-after-press": ["new tab", "new tabs"]
};

// "3 elements", "1 new tab".
function describeFindingCount(finding) {
  const [singular, plural] = FINDING_COUNT_NOUNS[finding.type] ?? ["element", "elements"];
  return countOf(finding.count, singular, plural);
}

// Highest first. Severity values come from the risk engine's weights
// (risk/risk-engine.js); anything else sorts last.
const SEVERITY_ORDER = ["high", "medium", "low"];

// Deliberately not "no suspicious URL patterns": findings are not
// URL-structure-only. The second sentence is load-bearing -- CLAUDE.md hard
// boundary #4 and Lesson 7.2.1 §6 both rule out letting an empty list read
// as a clean bill of health.
const NO_FINDINGS_TEXT =
  "None of the patterns WebSentinel checks for were detected in this " +
  "scan. That is not the same as the page being safe.";

function describeFindingType(type) {
  return FINDING_TYPE_LABELS[type] ?? type;
}

// "1 form", "2 forms". Every count goes through here so no line reads
// "1 iframes".
function countOf(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`;
}

// Host for web pages ("youtube.com", "localhost:8000"). Pages with no host
// fall back to their scheme, so the line is never blank.
function describePage(page) {
  return page?.host || page?.protocol || "Unknown page";
}

// "high" -> "High". Every page shows severity through this, so the headline,
// the finding lines and the score breakdown always read the same way
// (decided 2026-10-09: capitalised in the text, not uppercased by CSS). An
// unknown value is shown as it arrived rather than hidden.
function describeSeverity(severity) {
  return SEVERITY_ORDER.includes(severity)
    ? `${severity[0].toUpperCase()}${severity.slice(1)}`
    : String(severity);
}

// The severity badge every surface shows: the popup's finding lines and
// headline, the report, and Inspect Mode's panel (decided 2026-10-18). A
// filled pill with the level written in it, so colour is never the only
// signal. Yellow, orange and red, from least to most severe. No green: a
// finding of any severity is still something WebSentinel flagged, and
// green reads as "fine", which CLAUDE.md hard boundary #4 rules out. A
// page with no findings gets no badge. Text colours are chosen for
// contrast against each fill: dark on yellow and orange, white on red.
const SEVERITY_BADGE_COLORS = {
  low: { background: "#fbc02d", color: "#1f2328" },
  medium: { background: "#ef6c00", color: "#1f2328" },
  high: { background: "#c62828", color: "#ffffff" }
};
const UNKNOWN_SEVERITY_COLORS = { background: "#d0d7de", color: "#1f2328" };

// A badge element: "Severity: High" in a red pill; the popup's and the
// report's headline pass "Highest severity". The word stays in the badge
// (the maintainer, 2026-10-18): a bare "High" doesn't say high what.
// `createElement` is the page's document.createElement, or Inspect Mode's
// prototype-read equivalent.
// Styles are inline, so the popup, the report and the panel's closed
// shadow root all draw it the same way without sharing a stylesheet.
function createSeverityBadge(severity, createElement = (tag) => document.createElement(tag), label = "Severity") {
  const badge = createElement("span");
  const { background, color } = SEVERITY_BADGE_COLORS[severity] ?? UNKNOWN_SEVERITY_COLORS;
  const styles = {
    display: "inline-block",
    padding: "2px 9px",
    "border-radius": "999px",
    "font-size": "13px",
    "font-weight": "700",
    "line-height": "1.4",
    background,
    color
  };

  badge.className = `severity-badge severity-${SEVERITY_BADGE_COLORS[severity] ? severity : "unknown"}`;
  for (const [property, value] of Object.entries(styles)) {
    badge.style.setProperty(property, value);
  }
  badge.textContent = `${label}: ${describeSeverity(severity)}`;
  return badge;
}

function severityRank(severity) {
  const rank = SEVERITY_ORDER.indexOf(severity);
  return rank === -1 ? SEVERITY_ORDER.length : rank;
}

// A copy, highest severity first. Array.prototype.sort is stable, so
// findings of equal severity keep the order the rules produced them in.
function bySeverity(findings) {
  return [...findings].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
}

// The headline (decided with the user 2026-10-06): the highest severity any
// finding reached, then the score. No "risk level" label -- that would need
// score bands that no lesson or source defines. Both parts are things the
// rules and the risk engine already report; nothing is inferred here.
function describeHeadline(findings, score) {
  if (findings.length === 0) {
    return `Risk score: ${score}/100.`;
  }

  return `Highest severity: ${describeSeverity(bySeverity(findings)[0].severity)}. Risk score: ${score}/100.`;
}

// The headline as shown since 2026-10-18: the highest severity as a badge
// (null with no findings), then the score. Same content as
// describeHeadline(), which stays the plain-text form.
function headlineParts(findings, score) {
  return {
    severity: findings.length === 0 ? null : bySeverity(findings)[0].severity,
    text: `Risk score: ${score}/100.`
  };
}

const HIGHEST_SEVERITY_LABEL = "Highest severity";

function describeCounts(counts) {
  return (
    `Observed ${countOf(counts.elements, "element")}, ` +
    `${countOf(counts.links, "link")}, ` +
    `${countOf(counts.buttons, "button")}, ` +
    `${countOf(counts.forms, "form")}, ` +
    `${countOf(counts.iframes, "iframe")}.`
  );
}

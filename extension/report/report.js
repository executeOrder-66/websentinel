// The full report for one tab's most recent scan: every finding with its
// reasons, the page counts, and how the score adds up. Opened from the
// popup's "Open full report" button as report.html?tab=<id>.
//
// It reads the scan the service worker stored (storage/scan-store.js)
// straight from chrome.storage.session. Extension pages may; content
// scripts may not, and there is deliberately no message that returns it
// (Lesson 10.10.3 §6, "Reading Events"). Like the popup, it only presents:
// nothing here detects, scores, or decides severity.
//
// Everything is rendered with textContent. Reasons contain text that came
// from the page -- link text, host names, file names -- and Lesson 9.4.1 §9
// says to render untrusted text that way, never as HTML. Each reason goes
// through showReason() first (decision 0019).
//
// Depends on ../popup/presentation.js, loaded before it by report.html.

// Must match SCAN_KEY_PREFIX in storage/scan-store.js. That file is an ES
// module for the service worker, and this page loads classic scripts, so
// the prefix is repeated here; tests/report.test.js checks the two agree.
const REPORT_KEY_PREFIX = "scan:";

const UNAVAILABLE_TEXT =
  "This report isn't available any more. WebSentinel keeps a report only " +
  "until its tab is closed, the extension is reloaded, or the browser " +
  "restarts. Scan the page again from the WebSentinel popup and open the " +
  "report from there.";

const REPORT_NOTE =
  "WebSentinel reports patterns it can see in this page's code. A finding " +
  "is a reason to look more closely, not proof of harm. No findings " +
  "doesn't mean the page is safe.";

// The points match risk/risk-engine.js's weights; a test checks they do.
const SCORE_EXPLANATION =
  "Each kind of finding adds points once, by severity: Low 10, Medium 25, " +
  "High 40. The score is the total, capped at 100.";

const root = document.getElementById("report");

function element(tag, className, text) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

// "?tab=123" -> 123. Anything else -> null.
function tabIdFrom(search) {
  const value = new URLSearchParams(search).get("tab");

  return value !== null && /^\d{1,15}$/.test(value) ? Number(value) : null;
}

// The record comes from WebSentinel's own service worker, but check its
// shape anyway, so a record from an older version can't crash the page.
function isScanRecord(record) {
  return (
    record !== null &&
    typeof record === "object" &&
    Number.isFinite(record.scannedAt) &&
    record.page !== null &&
    typeof record.page === "object" &&
    record.counts !== null &&
    typeof record.counts === "object" &&
    Array.isArray(record.findings) &&
    record.risk !== null &&
    typeof record.risk === "object" &&
    Number.isFinite(record.risk.score) &&
    Array.isArray(record.risk.contributions)
  );
}

// A finding whose reasons weren't all kept (decision 0036, flag F3): the
// scan record keeps a finding's first 25 and counts the rest. The Page Scan
// Report says the same (dashboard/report-builders.js); a test checks the two
// agree. WebSentinel's own words, so not through showReason().
function groupDigits(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function describeReasonsNotKept(kept, notKept) {
  return `WebSentinel kept the first ${kept} ${kept === 1 ? "reason" : "reasons"}. ${groupDigits(notKept)} more like these ${notKept === 1 ? "wasn't" : "weren't"} kept.`;
}

// A severity badge in its own line (decided 2026-10-18).
function severityLine(severity, label) {
  const line = element("p", "finding-severity");
  line.appendChild(createSeverityBadge(severity, undefined, label));
  return line;
}

function renderFinding(finding) {
  const item = element("li", "finding");

  item.append(
    element("h3", "finding-type", describeFindingType(finding.type)),
    severityLine(finding.severity),
    element("p", "finding-count", describeFindingCountLine(finding))
  );

  const context = describeFindingContext(finding.type);
  if (context) {
    item.appendChild(element("p", "finding-context", context));
  }

  // A reason can quote the page's own file name; showReason() writes its
  // hidden and lookalike characters as codes (decision 0019).
  let coded = false;
  const reasons = element("ul", "finding-reasons");
  for (const reason of finding.reasons ?? []) {
    const shown = showReason(reason);
    reasons.appendChild(element("li", undefined, shown.text));
    coded ||= shown.coded;
  }
  item.appendChild(reasons);

  const notKept = finding.reasonsNotKept;
  if (Number.isSafeInteger(notKept) && notKept > 0) {
    const kept = Array.isArray(finding.reasons) ? finding.reasons.length : 0;
    item.appendChild(element("p", "finding-not-kept", describeReasonsNotKept(kept, notKept)));
  }

  return { item, coded };
}

function renderFindings(findings) {
  const section = element("section", "findings");
  section.appendChild(element("h2", undefined, "Findings"));

  if (findings.length === 0) {
    section.appendChild(element("p", "findings-empty", NO_FINDINGS_TEXT));
    return section;
  }

  let coded = false;
  const list = element("ul", "findings-list");
  for (const finding of bySeverity(findings)) {
    const rendered = renderFinding(finding);
    list.appendChild(rendered.item);
    coded ||= rendered.coded;
  }
  section.appendChild(list);
  if (coded) {
    section.appendChild(element("p", "codes-note", REASON_CODES_NOTE));
  }

  return section;
}

// The risk engine's own breakdown (risk/risk-engine.js `contributions`), so
// the number in the headline can be traced back to the findings above.
function renderScore(risk) {
  const section = element("section", "score");
  section.append(
    element("h2", undefined, "How the score adds up"),
    element("p", "score-explanation", SCORE_EXPLANATION)
  );

  if (risk.contributions.length > 0) {
    const list = element("ul", "score-list");
    for (const { type, severity, points } of bySeverity(risk.contributions)) {
      list.appendChild(
        element("li", undefined, `${describeFindingType(type)} (${describeSeverity(severity)}): ${countOf(points, "point")}`)
      );
    }
    section.appendChild(list);
  }

  const total = risk.contributions.reduce((sum, { points }) => sum + points, 0);
  section.appendChild(
    element(
      "p",
      "score-total",
      total > risk.score
        ? `Total: ${countOf(total, "point")}, capped at ${risk.score}.`
        : `Total: ${countOf(total, "point")}.`
    )
  );

  return section;
}

function renderReport(record) {
  const pageName = describePage(record.page);
  document.title = `WebSentinel report: ${pageName}`;

  const header = element("header", "report-header");
  header.append(
    element("p", "report-brand", "WebSentinel report"),
    element("h1", undefined, pageName),
    element("p", "report-time", `Scanned ${new Date(record.scannedAt).toLocaleString()}`)
  );

  const summary = element("section", "summary");
  const { severity, text } = headlineParts(record.findings, record.risk.score);
  if (severity !== null) {
    summary.appendChild(severityLine(severity, HIGHEST_SEVERITY_LABEL));
  }
  summary.append(
    element("p", "headline", text),
    element("p", "counts", describeCounts(record.counts)),
    element("p", "report-note", REPORT_NOTE)
  );

  root.replaceChildren(header, summary, renderFindings(record.findings), renderScore(record.risk));
}

function renderUnavailable() {
  root.replaceChildren(
    element("p", "report-brand", "WebSentinel report"),
    element("p", "report-unavailable", UNAVAILABLE_TEXT)
  );
}

async function showReport() {
  const tabId = tabIdFrom(location.search);

  if (tabId === null) {
    renderUnavailable();
    return;
  }

  const key = `${REPORT_KEY_PREFIX}${tabId}`;
  const stored = (await chrome.storage.session.get(key))[key];

  if (isScanRecord(stored)) {
    renderReport(stored);
  } else {
    renderUnavailable();
  }
}

// Kept in a name only so tests/report.test.js can wait for rendering to end.
const reportShown = showReport().catch((error) => {
  console.error("Couldn't show the report:", error?.name);
  renderUnavailable();
});

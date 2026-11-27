// Sends a scan request through the extension's message-passing path:
//   popup -> service worker -> content script -> scanner -> (response) -> popup
// and shows a short summary of the result. The details -- every reason, the
// counts, how the score adds up -- are on the full-report page
// (report/report.html), which reads the stored scan itself. Project
// proposal §7-§8: the popup is a "remote control", and "Detailed results
// will open in a dedicated WebSentinel dashboard tab rather than being
// squeezed into the extension popup."
//
// This file only renders what it receives -- it does not decide severity,
// compute the risk score, or run any detection logic itself. See
// CLAUDE.md: the popup presents; it does not scan, score, or detect
// (Lesson 7.1.1 §4, "Detection Rule vs. UI", is the same rule: the UI
// renders a finding "without recomputing anything itself"). Language stays
// calibrated throughout: a bounded 0-100 score and the severities the rules
// assigned, never "safe" or "malicious" (CLAUDE.md hard boundary #4;
// Lesson 10.5.2 §2, "A Score Is a Summary, Not a Probability"). A finding
// list with zero entries is never reported as "this page is safe" --
// "Absence of a finding is not proof of absence of risk" (Lesson 7.2.1 §6,
// "Findings, Explainability, and Absence of a Finding").
//
// Depends on presentation.js, loaded before it by popup.html.

const scanButton = document.getElementById("scan-button");
const pageStatus = document.getElementById("page-status");
const status = document.getElementById("status");
const statusSeverity = document.getElementById("status-severity");
const findingsSection = document.getElementById("findings-section");
const findingsList = document.getElementById("findings-list");
const findingsNote = document.getElementById("findings-note");
const reportButton = document.getElementById("report-button");

// What the note under the list says, by what the service worker did with
// the report ("saved", "private-window", "not-saved").
const REPORT_NOTES = {
  "private-window":
    "WebSentinel doesn't keep reports for private windows, so there's no " +
    "full report for this scan.",
  "not-saved": "The full report couldn't be kept for this scan. Scan again to try once more."
};

const FINDINGS_NOTE =
  "These are things worth a closer look, not proof of harm. The full " +
  "report explains each one.";

let reportTabId = null;

function renderSummary(findings) {
  findingsList.replaceChildren();

  if (findings.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "findings-empty";
    emptyItem.textContent = NO_FINDINGS_TEXT;
    findingsList.appendChild(emptyItem);
    return;
  }

  for (const finding of bySeverity(findings)) {
    const item = document.createElement("li");
    item.className = "finding";

    const typeEl = document.createElement("p");
    typeEl.className = "finding-type";
    typeEl.textContent = describeFindingType(finding.type);

    // One line under the label: a severity badge, then "· 3 elements". Two lines
    // per finding made the popup scroll on a page with six finding types
    // (2026-10-09 smoke test). Severity is shown as text, not colour alone.
    // The count says how many elements (or, for the new-tab rule, tabs)
    // this one entry stands for: findings arrive merged by type
    // (detection/aggregate-findings.js), and a pattern on forty elements
    // and on one are different situations. The report page keeps the
    // longer "Matched N elements on this page."
    const metaEl = document.createElement("p");
    metaEl.className = "finding-meta";

    const severityEl = createSeverityBadge(finding.severity);

    const countEl = document.createElement("span");
    countEl.className = "finding-count";
    countEl.textContent = ` · ${describeFindingCount(finding)}`;

    metaEl.append(severityEl, countEl);
    item.append(typeEl, metaEl);
    findingsList.appendChild(item);
  }
}

// The highest severity as a badge, above the score (decided 2026-10-18).
function renderHeadline(findings, score) {
  const { severity, text } = headlineParts(findings, score);

  statusSeverity.replaceChildren();
  if (severity !== null) {
    statusSeverity.append(createSeverityBadge(severity, undefined, HIGHEST_SEVERITY_LABEL));
  }
  statusSeverity.hidden = severity === null;
  status.textContent = text;
}

function renderReportOffer(report, hasFindings) {
  const offered = report === "saved";

  reportButton.hidden = !offered;
  findingsNote.textContent = offered
    ? hasFindings
      ? FINDINGS_NOTE
      : ""
    : REPORT_NOTES[report] ?? REPORT_NOTES["not-saved"];
  findingsNote.hidden = findingsNote.textContent === "";
}

scanButton.addEventListener("click", async () => {
  status.textContent = "Sending scan request...";
  statusSeverity.hidden = true;
  findingsSection.hidden = true;
  reportTabId = null;

  // ask-worker.js (decision 0035): no answer in time, or a failed request,
  // is said as such, not as a problem with the page.
  const result = await requestFromWorker({ type: "scan-page" });
  const response = result.answered ? result.reply : null;
  if (response?.type === "scan-response") {
    const findings = response.findings ?? [];

    pageStatus.textContent = describePage(response.page);
    renderHeadline(findings, response.score ?? 0);

    renderSummary(findings);
    renderReportOffer(response.report, findings.length > 0);
    reportTabId = response.report === "saved" ? response.tabId : null;
    findingsSection.hidden = false;
  } else {
    pageStatus.textContent = "Not scanned";
    status.textContent =
      response?.type === "scan-error" && typeof response.message === "string" ? response.message : WORKER_NO_ANSWER_TEXT;
  }
});

// Opens the report in a new tab. Creating a tab needs no permission
// (Chrome's tabs reference: "Most features don't require any permissions to
// use. For example: creating a new tab"). The tab id in the address only
// says which stored scan to show; it is not browsing data.
reportButton.addEventListener("click", () => {
  if (!Number.isInteger(reportTabId)) {
    return;
  }

  chrome.tabs.create({ url: chrome.runtime.getURL(`report/report.html?tab=${reportTabId}`) });
});

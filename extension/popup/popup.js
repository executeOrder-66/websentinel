// Sends a scan request through the extension's message-passing path:
//   popup -> service worker -> content script -> scanner -> (response) -> popup
// The service worker now also runs detection/ and risk/ (Phase 7), so the
// response includes `findings` and `risk` alongside the raw observations.
// This file only renders what it receives -- it does not decide severity,
// compute the risk score, or run any detection logic itself. See
// CLAUDE.md: the popup presents; it does not scan, score, or detect
// (Lesson 7.1.1 §4, "Detection Rule vs. UI", is the same rule: the UI
// renders a finding "without recomputing anything itself"). Language stays
// calibrated throughout: "potentially suspicious" language and a bounded
// 0-100 score, never "safe" or "malicious" (CLAUDE.md hard boundary #4;
// Lesson 10.5.2 §2, "A Score Is a Summary, Not a Probability"). A finding
// list with zero entries is never reported as "this page is safe" --
// "Absence of a finding is not proof of absence of risk" (Lesson 7.2.1 §6,
// "Findings, Explainability, and Absence of a Finding").

const scanButton = document.getElementById("scan-button");
const pageStatus = document.getElementById("page-status");
const status = document.getElementById("status");
const findingsSection = document.getElementById("findings-section");
const findingsList = document.getElementById("findings-list");

// Human-readable labels for finding types, kept here because labeling is a
// presentation concern (popup.js's job), not a detection concern. Falls
// back to the raw type string for any type not yet in this map, so a
// future finding type doesn't silently disappear or crash the popup.
const FINDING_TYPE_LABELS = {
  "suspicious-url-structure": "Potentially suspicious URL structure",
  "text-destination-mismatch": "Link text does not match its destination",
  "download-indicator-link": "Link appears download-related",
  "new-tab-opener-access": "New tab can reach back to this page",
  "unencrypted-form-submission": "Form's destination isn't encrypted",
  "password-form-other-host": "Password form's destination is another host"
};

function describeFindingType(type) {
  return FINDING_TYPE_LABELS[type] ?? type;
}

// "1 form", "2 forms". Every count the popup shows goes through here so no
// line reads "1 iframes" again.
function countOf(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`;
}

// Host for web pages ("youtube.com", "localhost:8000"). Pages with no host
// fall back to their scheme, so the line is never blank.
function describePage(page) {
  return page?.host || page?.protocol || "Unknown page";
}

function renderFindings(findings) {
  findingsList.replaceChildren();

  if (!findings || findings.length === 0) {
    const emptyItem = document.createElement("li");
    emptyItem.className = "findings-empty";
    // Deliberately not "no suspicious URL patterns": findings are no
    // longer URL-structure-only. The second sentence is load-bearing --
    // CLAUDE.md hard boundary #4 and Lesson 7.2.1 §6 both rule out
    // letting an empty list read as a clean bill of health.
    emptyItem.textContent =
      "None of the patterns WebSentinel checks for were detected in this " +
      "scan. That is not the same as the page being safe.";
    findingsList.appendChild(emptyItem);
    return;
  }

  for (const finding of findings) {
    const item = document.createElement("li");
    item.className = "finding";

    const typeEl = document.createElement("p");
    typeEl.className = "finding-type";
    typeEl.textContent = describeFindingType(finding.type);

    const severityEl = document.createElement("p");
    severityEl.className = "finding-severity";
    severityEl.textContent = `Severity: ${finding.severity}`;

    // Findings arrive aggregated by type (detection/aggregate-findings.js),
    // so one entry can stand for many elements. Stating the count keeps
    // that visible -- a pattern on forty elements and the same pattern on
    // one are different situations, and collapsing them in the list
    // shouldn't collapse them in what the user is told. Counting is not
    // done here; the number comes from the Finding.
    const countEl = document.createElement("p");
    countEl.className = "finding-count";
    countEl.textContent = `Matched ${countOf(finding.count, "element")} on this page.`;

    const reasonsEl = document.createElement("ul");
    reasonsEl.className = "finding-reasons";
    for (const reason of finding.reasons) {
      const reasonItem = document.createElement("li");
      reasonItem.textContent = reason;
      reasonsEl.appendChild(reasonItem);
    }

    item.append(typeEl, severityEl, countEl, reasonsEl);
    findingsList.appendChild(item);
  }
}

scanButton.addEventListener("click", async () => {
  status.textContent = "Sending scan request...";
  findingsSection.hidden = true;

  try {
    const response = await chrome.runtime.sendMessage({
      type: "scan-page"
    });

    if (response?.observations) {
      const { page, elementCount, links, buttons, forms, iframes } =
        response.observations;
      const risk = response.risk ?? { score: 0 };

      pageStatus.textContent = describePage(page);
      status.textContent =
        `Observed ${countOf(elementCount, "element")}, ` +
        `${countOf(links.length, "link")}, ` +
        `${countOf(buttons.length, "button")}, ` +
        `${countOf(forms.length, "form")}, ` +
        `${countOf(iframes.length, "iframe")}. ` +
        `Risk score: ${risk.score}/100.`;

      renderFindings(response.findings);
      findingsSection.hidden = false;
    } else {
      pageStatus.textContent = "Not scanned";
      status.textContent = response?.message ?? "No response from page.";
    }
  } catch (error) {
    console.error("Failed to send scan request:", error);
    pageStatus.textContent = "Not scanned";
    status.textContent = "Unable to request a scan.";
  }
});

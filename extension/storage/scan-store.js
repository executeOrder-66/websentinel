// Each tab's most recent scan, kept for the full-report page
// (report/report.html). The popup shows a summary; the report shows the
// whole record, read directly from storage.
//
// Where and how, following Lesson 10.10.3 ("Storage"):
//
//   - chrome.storage.session. Chrome's storage reference (checked
//     2026-10-06): "Session storage holds data in memory while an extension
//     is loaded. The storage is cleared if the extension is disabled,
//     reloaded, updated, and when the browser restarts." By default "it's
//     not exposed to content scripts", and nothing here changes that.
//     Nothing is written to disk.
//   - Only the service worker writes. Extension pages read directly, and
//     there is deliberately no "give me the report" message: a message
//     handler answers whoever can send to it, and content scripts can
//     (10.10.3 §6, "Reading Events").
//   - Filed under the tab id, one record per tab; a new scan replaces the
//     old one, and closing the tab removes it (service-worker.js).
//   - Incognito tabs are not stored (service-worker.js), so a private
//     window's scan never sits beside a normal window's.
//
// What a record holds is what the report shows: the page's host and
// protocol, counts, the findings with their reasons, and the risk
// breakdown. URLs in reasons are already stripped of credentials, query
// and fragment by the scanner (url-utils.js). No raw observations are kept.
//
// How much it keeps (decision 0036, flag F3): each finding's first
// MAX_REASONS_KEPT reasons, each at most MAX_REASON_LENGTH characters
// (shortened in the middle, decision 0041), and
// `reasonsNotKept`, the number left out, when there are any. Measured in
// headed Brave, one page of 2,000 links with 1,000-character download names
// made a record of 2,370,400 bytes, and one 3,000,000-character name one of
// 3,002,576, against a session quota of 10,485,760 bytes for every tab
// together. Only reasons are cut: detection and the score use the findings
// as the rules returned them, and the popup's summary and the activity
// record read no reasons.

export const SCAN_KEY_PREFIX = "scan:";

export function scanKey(tabId) {
  return `${SCAN_KEY_PREFIX}${tabId}`;
}

export const MAX_REASONS_KEPT = 25;
export const MAX_REASON_LENGTH = 1000;

function text(value) {
  return typeof value === "string" ? value : "";
}

// A reason longer than MAX_REASON_LENGTH keeps its first KEPT_START and last
// KEPT_END characters, with three ASCII dots between (decision 0041), as the
// reports' cut does (models/page-text.js): a rule writes the page's words
// in the middle and its explanation last, so the explanation stays. Not
// "\u2026": the full report page writes every character outside printable
// ASCII as its code (decision 0019), so it would show as "[U+2026]", with
// the note that the page's characters were coded. A character written as
// two code units isn't split on either side: its half is left out.
const KEPT_START = 498;
const KEPT_END = MAX_REASON_LENGTH - KEPT_START - 3;

const isHighSurrogate = (unit) => unit >= 0xd800 && unit <= 0xdbff;
const isLowSurrogate = (unit) => unit >= 0xdc00 && unit <= 0xdfff;

function keptReason(reason) {
  if (typeof reason !== "string" || reason.length <= MAX_REASON_LENGTH) {
    return reason;
  }
  let start = reason.slice(0, KEPT_START);
  if (isHighSurrogate(start.charCodeAt(start.length - 1))) {
    start = start.slice(0, -1);
  }
  let end = reason.slice(reason.length - KEPT_END);
  if (isLowSurrogate(end.charCodeAt(0))) {
    end = end.slice(1);
  }
  return `${start}...${end}`;
}

// A copy, so the findings the worker sends on aren't changed. An ordinary
// finding's copy is the same, key for key.
function keptFinding(finding) {
  if (finding === null || typeof finding !== "object" || !Array.isArray(finding.reasons)) {
    return finding;
  }
  const kept = { ...finding, reasons: finding.reasons.slice(0, MAX_REASONS_KEPT).map(keptReason) };
  const notKept = finding.reasons.length - MAX_REASONS_KEPT;
  if (notKept > 0) {
    kept.reasonsNotKept = notKept;
  }
  return kept;
}

export function buildScanRecord({ observations, findings, risk, scannedAt }) {
  return {
    scannedAt,
    page: {
      host: text(observations.page.host),
      protocol: text(observations.page.protocol)
    },
    counts: {
      elements: observations.elementCount,
      links: observations.links.length,
      buttons: observations.buttons.length,
      forms: observations.forms.length,
      iframes: observations.iframes.length
    },
    findings: Array.isArray(findings) ? findings.map(keptFinding) : findings,
    risk
  };
}

export function saveScan(tabId, record) {
  return chrome.storage.session.set({ [scanKey(tabId)]: record });
}

export function removeScan(tabId) {
  return chrome.storage.session.remove(scanKey(tabId));
}

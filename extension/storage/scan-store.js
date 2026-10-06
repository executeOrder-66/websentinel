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

export const SCAN_KEY_PREFIX = "scan:";

export function scanKey(tabId) {
  return `${SCAN_KEY_PREFIX}${tabId}`;
}

function text(value) {
  return typeof value === "string" ? value : "";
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
    findings,
    risk
  };
}

export function saveScan(tabId, record) {
  return chrome.storage.session.set({ [scanKey(tabId)]: record });
}

export function removeScan(tabId) {
  return chrome.storage.session.remove(scanKey(tabId));
}

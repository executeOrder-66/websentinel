// "Copy or save this report" on the full report page (decision 0015 §5): the
// Page Scan Report of the scan this page shows, in plain text, Markdown or
// PDF, with the dashboard's shared controls (dashboard/export-controls.js).
// report.js draws the report itself; this module only offers it as a file.
//
// It reads the stored scan as report.js does, straight from
// chrome.storage.session, for the tab in the page's own address
// ("?tab=12"), and builds the report with the dashboard's builder, which
// prepares every piece of page text (decision 0015 §3). It never reads the
// page: the buttons hand over the text built in the same draw.
//
// Uses presentation.js's FINDING_TYPE_LABELS, describeFindingContext() and
// describeDownloadChecks(), loaded before it as a classic script.

import { SCAN_KEY_PREFIX } from "../storage/scan-store.js";
import { buildPageScanReport } from "../dashboard/report-builders.js";
import { REPORT_FORMATS } from "../dashboard/report-formats.js";
import { buildExportFile } from "../dashboard/report-preview.js";
import { appendElement, appendNote, announce, captureFocusKey, restoreFocusKey } from "../dashboard/dashboard-view.js";
import { appendChoiceGroup, appendExportControls, createExportState, SCAN_EXPORT_NOTICE } from "../dashboard/export-controls.js";

const INTRO = "Save this report as a file, or copy its text, as plain text, Markdown or PDF. It's the same report as the dashboard's Page Scan Report.";
const NOT_EXPORTABLE = "This report couldn't be made into a file.";
const FORMAT_PHRASES = Object.freeze([
  ["text", "plain text"],
  ["markdown", "Markdown"],
  ["pdf", "PDF"]
]);

const root = document.getElementById("report-export");
const state = createExportState();
let format = "text";
let scan = null;

// "?tab=123" -> 123, as report.js reads it. Anything else -> null.
export function tabIdFrom(search) {
  const value = new URLSearchParams(search).get("tab");
  return value !== null && /^\d{1,15}$/.test(value) ? Number(value) : null;
}

function draw(focusKey) {
  const kept = focusKey ?? captureFocusKey(root);
  root.replaceChildren();
  root.hidden = scan === null;
  if (scan === null) return;

  appendElement(root, "h2", "Copy or save this report").id = "export-heading";
  appendElement(root, "p", INTRO);
  appendChoiceGroup(root, "Format", "report-format", REPORT_FORMATS, format, (id, key) => {
    format = id;
    state.message = "";
    draw(key);
    announce(`The report will be saved as ${FORMAT_PHRASES.find(([phrase]) => phrase === id)[1]}.`);
  });

  const words = { findingLabels: FINDING_TYPE_LABELS, describeFindingContext, describeDownloadChecks };
  const report = buildPageScanReport({ scans: [{ tabId: scan.tabId, record: scan.record }], loadedAt: scan.readAt }, scan.tabId, words);
  const written = report === null ? null : REPORT_FORMATS.find(([id]) => id === format)[4](report);
  const file = written === null ? null : buildExportFile("page-scan", format, written.content);

  state.status = null;
  if (file === null) appendNote(root, NOT_EXPORTABLE);
  else appendExportControls(root, state, written.shown, file, SCAN_EXPORT_NOTICE);
  restoreFocusKey(root, kept);
}

async function load() {
  const tabId = tabIdFrom(location.search);
  if (tabId !== null) {
    try {
      const key = `${SCAN_KEY_PREFIX}${tabId}`;
      const stored = (await chrome.storage.session.get(key))[key];
      if (stored !== null && typeof stored === "object" && !Array.isArray(stored)) scan = { tabId, record: stored, readAt: Date.now() };
    } catch {
      // Left hidden: report.js says the report isn't available.
    }
  }
  draw();
}

export const exportShown = load();

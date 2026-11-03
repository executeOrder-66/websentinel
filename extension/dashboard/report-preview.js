// Chooses a report and a format, and builds what the Reports section shows
// and what Save hands over (decision 0014 §5; Lessons 10.17.2 §6 and
// 10.17.3 §5). It takes the dashboard's snapshot and a choice { kind, tabId,
// format } and returns numbers, fixed labels, fixed sentences and the
// report's text. It reads no stored field: the builders do that through
// dashboard-summaries.js. Pure: no page, no browser call.

import { REPORT_KINDS } from "../models/report.js";
import { REPORT_FORMATS } from "./report-formats.js";
import { buildSessionActivityReport, buildTabActivityReport, buildPageScanReport, listReportTabs, listScanTabs } from "./report-builders.js";

export const DEFAULT_REPORT_CHOICE = Object.freeze({ kind: "session-activity", tabId: null, format: "text" });

// Fixed sentences, never the reason a report couldn't be made: a reason
// would come from stored data.
export const PREVIEW_MESSAGES = Object.freeze({
  noTabs: "No tab has anything in the activity record yet.",
  noScans: "No tab has a scan yet. Scan a page from the popup, and its report appears here.",
  tabGone: "The tab you chose has nothing in the activity record now, so another tab is shown.",
  // The Page Scan Report lists tabs with a stored scan, so a tab chosen for
  // another report can be left out with events still in the record.
  scanGone: "The tab you chose has no stored scan, so another tab's scan is shown.",
  noReport: "No report can be made from what WebSentinel holds now."
});

const EXPORT_FILE_PREFIX = "websentinel-";

// Printable ASCII and "\n", the only characters the writers print. An
// export is a new door, so it checks again what it's about to hand over
// (Lesson 10.17.3 §5). It's about encoding, not markup: keeping markup out
// is the model's job.
const EXPORTABLE = /^[\n\x20-\x7e]+$/;

function pickId(table, value, fallback) {
  const found = typeof value === "string" ? table.find(([id]) => id === value) : undefined;
  return found === undefined ? fallback : found[0];
}

// { content, fileName, mediaType }, or null. The name and the type come from
// the two tables, so there are six names and three types, and nothing a
// page or a store holds can reach either.
export function buildExportFile(kindId, formatId, content) {
  if (typeof content !== "string" || !EXPORTABLE.test(content)) return null;
  const kind = REPORT_KINDS.find(([id]) => id === kindId);
  const format = REPORT_FORMATS.find(([id]) => id === formatId);
  if (kind === undefined || format === undefined) return null;
  return Object.freeze({ content, fileName: `${EXPORT_FILE_PREFIX}${kind[0]}.${format[2]}`, mediaType: format[3] });
}

// An unknown kind or format becomes the default, and a tab that has no
// events becomes the first tab that has. Returns
//   { kind, format, needsTab, tabs: [{ tabId, events? }], tabId,
//     tabWasNotListed, text, file, message }
// where `text` is what to show and `file` what Save hands over, or `text`
// and `file` are null and `message` is one of the fixed sentences.
export function buildReportPreview(snapshot, choice, words) {
  const wanted = choice !== null && typeof choice === "object" ? choice : DEFAULT_REPORT_CHOICE;
  const kind = pickId(REPORT_KINDS, wanted.kind, DEFAULT_REPORT_CHOICE.kind);
  const format = pickId(REPORT_FORMATS, wanted.format, DEFAULT_REPORT_CHOICE.format);
  const wantedTab = Number.isSafeInteger(wanted.tabId) && wanted.tabId >= 0 ? wanted.tabId : null;

  const needsTab = kind === "tab-activity" || kind === "page-scan";
  let tabs = [];
  if (kind === "tab-activity") tabs = listReportTabs(snapshot, words);
  if (kind === "page-scan") tabs = listScanTabs(snapshot);
  const listed = wantedTab !== null && tabs.some((tab) => tab.tabId === wantedTab);
  const tabId = !needsTab || tabs.length === 0 ? null : listed ? wantedTab : tabs[0].tabId;
  const result = {
    kind,
    format,
    needsTab,
    tabs,
    tabId,
    tabWasNotListed: needsTab && tabId !== null && wantedTab !== null && !listed,
    text: null,
    file: null,
    message: ""
  };

  if (needsTab && tabId === null) {
    result.message = kind === "page-scan" ? PREVIEW_MESSAGES.noScans : PREVIEW_MESSAGES.noTabs;
    return result;
  }

  let report = buildSessionActivityReport(snapshot, words);
  if (kind === "tab-activity") report = buildTabActivityReport(snapshot, tabId, words);
  if (kind === "page-scan") report = buildPageScanReport(snapshot, tabId, words);
  const written = report === null ? null : REPORT_FORMATS.find(([id]) => id === format)[4](report);
  if (written === null) {
    result.message = PREVIEW_MESSAGES.noReport;
    return result;
  }
  result.text = written.shown;
  result.file = buildExportFile(kind, format, written.content);
  return result;
}

// The dashboard's Reports section (decision 0014 §5; Lessons 10.17.2 §7 and
// 10.17.3 §7; the Page Scan Report, decision 0015). The person picks a
// report, a tab when the report is about one, and a format; sees the text
// exactly as it's saved; and can copy it or save it as a file, with the
// controls of export-controls.js. The text goes into a <pre> with textContent, so
// it's shown and never parsed, and Markdown is shown as text, not drawn.
//
// The choice and the last copy or save sentence live here, outside the
// elements, because a refresh replaces the elements (Lesson 10.16.2 §7).
// Each control has a focus key. The buttons close over the text and the
// file built in the same draw, so a button hands over only what's shown
// next to it, and never reads the page.
//
// Uses presentation.js's FINDING_TYPE_LABELS, describeFindingContext() and
// describeDownloadChecks(), loaded before the module as a classic script.

import { REPORT_KINDS } from "../models/report.js";
import { REPORT_FORMATS } from "./report-formats.js";
import { buildReportPreview, DEFAULT_REPORT_CHOICE, PREVIEW_MESSAGES } from "./report-preview.js";
import { appendElement, appendNote, announce } from "./dashboard-view.js";
import { appendChoiceGroup, appendExportControls, createExportState, EXPORT_NOTICE, SCAN_EXPORT_NOTICE } from "./export-controls.js";
import { describeReportTab, scanSitesByTab } from "./dashboard-summaries.js";

export { EXPORT_MESSAGES } from "./export-controls.js";

const INTRO = "Text WebSentinel can make from its activity record, its download checks and each tab's newest scan, to read here, copy, or save as a file.";
const FORMAT_NOTES = Object.freeze([
  ["markdown", "Markdown is shown as text, exactly as it's saved."],
  ["pdf", "The PDF holds this same report, laid out on A4 pages. Copy copies the text shown here."]
]);
const FORMAT_PHRASES = Object.freeze([
  ["text", "plain text"],
  ["markdown", "Markdown"],
  ["pdf", "PDF"]
]);

const reportsView = { ...DEFAULT_REPORT_CHOICE };
const exportState = createExportState();
let lastPreview = null;

const labelOf = (table, id) => table.find((entry) => entry[0] === id)?.[1] ?? "";

function describePreview(preview) {
  if (preview === null) return "";
  if (preview.text === null) return preview.message;
  const forTab = preview.tabId === null ? "" : ` for tab ${preview.tabId}`;
  return `Showing the ${labelOf(REPORT_KINDS, preview.kind)}${forTab} as ${labelOf(FORMAT_PHRASES, preview.format)}.`;
}

// Applies a choice, draws again with focus on the control used, and says
// what's shown. The last copy or save sentence was about the report before,
// so it goes.
function choose(page, apply, focusKey) {
  apply();
  exportState.message = "";
  page.redraw(focusKey);
  announce(describePreview(lastPreview));
}

// Each tab is named by the site of its newest stored scan, where it has one
// (decision 0017 B).
function appendTabPicker(container, page, preview, sites) {
  const field = appendElement(container, "label");
  field.className = "field";
  appendElement(field, "span", "Tab");
  const select = appendElement(field, "select");
  select.dataset.focusKey = "report-tab";
  for (const tab of preview.tabs) {
    const option = appendElement(select, "option", describeReportTab(tab, sites.get(tab.tabId)));
    option.value = String(tab.tabId);
    option.selected = tab.tabId === preview.tabId;
  }
  select.value = String(preview.tabId);
  select.addEventListener("change", () => {
    const chosen = Number(select.value);
    choose(
      page,
      () => {
        if (Number.isSafeInteger(chosen) && chosen >= 0) reportsView.tabId = chosen;
      },
      "report-tab"
    );
  });
}

function appendReportText(container, preview) {
  const region = appendElement(container, "div");
  region.className = "table-region report-region";
  region.tabIndex = 0;
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", `Report text, ${labelOf(FORMAT_PHRASES, preview.format)}`);
  region.dataset.focusKey = "report-text";
  appendElement(region, "pre", preview.text).className = "report-text";
}

function renderReports(container, snapshot, page) {
  const preview = buildReportPreview(snapshot, reportsView, { findingLabels: FINDING_TYPE_LABELS, describeFindingContext, describeDownloadChecks });
  lastPreview = preview;

  appendElement(container, "p", INTRO);
  appendChoiceGroup(container, "Report", "report-kind", REPORT_KINDS, preview.kind, (id, key) =>
    choose(page, () => {
      reportsView.kind = id;
    }, key)
  );
  if (preview.needsTab && preview.tabs.length > 0) appendTabPicker(container, page, preview, scanSitesByTab(snapshot));
  appendChoiceGroup(container, "Format", "report-format", REPORT_FORMATS, preview.format, (id, key) =>
    choose(page, () => {
      reportsView.format = id;
    }, key)
  );

  if (preview.tabWasNotListed) appendNote(container, preview.kind === "page-scan" ? PREVIEW_MESSAGES.scanGone : PREVIEW_MESSAGES.tabGone);
  const formatNote = labelOf(FORMAT_NOTES, preview.format);
  if (formatNote) appendNote(container, formatNote);

  // No report, no buttons: the page already says why in a fixed sentence.
  exportState.status = null;
  if (preview.file !== null) {
    appendExportControls(container, exportState, preview.text, preview.file, preview.kind === "page-scan" ? SCAN_EXPORT_NOTICE : EXPORT_NOTICE);
  }

  if (preview.text === null) appendElement(container, "p", preview.message);
  else appendReportText(container, preview);
}

export const REPORTS_SECTION = Object.freeze({ id: "reports", title: "Reports", render: renderReports });

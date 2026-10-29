// The dashboard's Reports section (decision 0014 §5; Lessons 10.17.2 §7 and
// 10.17.3 §7). The person picks a report, a tab when the report is about
// one, and a format; sees the text exactly as it's saved; and can copy it
// or save it as a file. The text goes into a <pre> with textContent, so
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
import { appendElement, appendNote, appendActionButton, announce } from "./dashboard-view.js";
import { copyReportText, saveReportFile } from "./dashboard-actions.js";
import { plural } from "./dashboard-summaries.js";

// Fixed sentences. None carries an error message, a file name or a path.
export const EXPORT_MESSAGES = Object.freeze({
  copied: "Report text copied to the clipboard.",
  copyFailed: "The report text couldn't be copied. Click in this page and try again, or save it as a file.",
  saveStarted: "The browser was asked to save the report. It saves it as it saves other downloads, so it may ask you where.",
  saveFailed: "The report couldn't be saved. Try again, or copy the text instead."
});

const INTRO = "Text WebSentinel can make from its activity record and its download checks, to read here, copy, or save as a file.";
const NOTICE =
  "A report holds counts and fixed labels, never a page address, a page title, a file name or anything you typed. WebSentinel sends nothing anywhere. Copy puts the text on your clipboard, where other programs can read it. Save hands it to the browser, which saves it as it saves other downloads.";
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
let lastPreview = null;
let exportMessage = "";
let exportStatus = null;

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
  exportMessage = "";
  page.redraw(focusKey);
  announce(describePreview(lastPreview));
}

function appendChoiceGroup(container, page, legend, name, options, checkedId, apply) {
  const group = appendElement(container, "fieldset");
  group.className = "choice";
  appendElement(group, "legend", legend);
  for (const [id, label] of options) {
    const row = appendElement(group, "label");
    const input = appendElement(row, "input");
    input.type = "radio";
    input.name = name;
    input.value = id;
    input.checked = id === checkedId;
    input.dataset.focusKey = `${name}:${id}`;
    input.addEventListener("change", () => choose(page, () => apply(id), `${name}:${id}`));
    appendElement(row, "span", label);
  }
}

function appendTabPicker(container, page, preview) {
  const field = appendElement(container, "label");
  field.className = "field";
  appendElement(field, "span", "Tab");
  const select = appendElement(field, "select");
  select.dataset.focusKey = "report-tab";
  for (const tab of preview.tabs) {
    const option = appendElement(select, "option", `Tab ${tab.tabId}, ${plural(tab.events, "event", "events")}`);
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

function showExportMessage(text) {
  exportMessage = text;
  if (exportStatus !== null) exportStatus.textContent = text;
  announce(text);
}

function appendExportControls(container, text, file) {
  const row = appendElement(container, "div");
  row.className = "actions";
  appendActionButton(row, "Copy report text", "report-copy", async () => {
    showExportMessage((await copyReportText(text)) ? EXPORT_MESSAGES.copied : EXPORT_MESSAGES.copyFailed);
  });
  appendActionButton(row, "Save report file", "report-save", () => {
    const result = saveReportFile(file);
    if (result === "busy") return;
    showExportMessage(result === "started" ? EXPORT_MESSAGES.saveStarted : EXPORT_MESSAGES.saveFailed);
  });

  exportStatus = appendNote(container, exportMessage);
  appendNote(container, NOTICE);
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
  appendChoiceGroup(container, page, "Report", "report-kind", REPORT_KINDS, preview.kind, (id) => {
    reportsView.kind = id;
  });
  if (preview.needsTab && preview.tabs.length > 0) appendTabPicker(container, page, preview);
  appendChoiceGroup(container, page, "Format", "report-format", REPORT_FORMATS, preview.format, (id) => {
    reportsView.format = id;
  });

  if (preview.tabWasNotListed) appendNote(container, PREVIEW_MESSAGES.tabGone);
  const formatNote = labelOf(FORMAT_NOTES, preview.format);
  if (formatNote) appendNote(container, formatNote);

  // No report, no buttons: the page already says why in a fixed sentence.
  exportStatus = null;
  if (preview.file !== null) appendExportControls(container, preview.text, preview.file);

  if (preview.text === null) appendElement(container, "p", preview.message);
  else appendReportText(container, preview);
}

export const REPORTS_SECTION = Object.freeze({ id: "reports", title: "Reports", render: renderReports });

// The controls a report is copied or saved with, shared by the dashboard's
// Reports section and the full report page (decision 0015 §5; decision 0014
// §5): a group of radio buttons, Copy and Save, the sentence about the last
// copy or save, and the notice. Each control has a focus key, so a redraw
// can put focus back.
//
// The sentence lives in a state object the page keeps, outside the
// elements, because a redraw replaces them (Lesson 10.16.2 §7). The buttons
// close over the text and the file of the draw they're in, so a button
// hands over only what was built beside it, and never reads the page.

import { appendElement, appendNote, appendActionButton, announce } from "./dashboard-view.js";
import { copyReportText, saveReportFile } from "./dashboard-actions.js";

// Fixed sentences. None carries an error message, a file name or a path.
export const EXPORT_MESSAGES = Object.freeze({
  copied: "Report text copied to the clipboard.",
  copyFailed: "The report text couldn't be copied. Click in this page and try again, or save it as a file.",
  saveStarted: "The browser was asked to save the report. It saves it as it saves other downloads, so it may ask you where.",
  saveFailed: "The report couldn't be saved. Try again, or copy the text instead."
});

export const EXPORT_NOTICE =
  "A report holds counts and fixed labels, never a page address, a page title, a file name or anything you typed. WebSentinel sends nothing anywhere. Copy puts the text on your clipboard, where other programs can read it. Save hands it to the browser, which saves it as it saves other downloads.";

// The Page Scan Report holds what the page chose too (decision 0015 §6).
export const SCAN_EXPORT_NOTICE =
  "This report holds the site's name, and the names and file names its findings quote from the page, with their dots in square brackets. It holds no full address, page title or anything you typed. WebSentinel sends nothing anywhere. Copy puts the text on your clipboard, where other programs can read it. Save hands it to the browser, which saves it as it saves other downloads.";

// { message, status }: the last copy or save sentence, and the paragraph
// showing it in the current draw.
export function createExportState() {
  return { message: "", status: null };
}

// A fieldset of radio buttons. `onChoose(id, focusKey)` runs on a change.
export function appendChoiceGroup(container, legend, name, options, checkedId, onChoose) {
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
    input.addEventListener("change", () => onChoose(id, `${name}:${id}`));
    appendElement(row, "span", label);
  }
  return group;
}

function showExportMessage(state, text) {
  state.message = text;
  if (state.status !== null) state.status.textContent = text;
  announce(text);
}

// Copy and Save for `text` and `file`, the sentence under them and the notice.
export function appendExportControls(container, state, text, file, notice = EXPORT_NOTICE) {
  const row = appendElement(container, "div");
  row.className = "actions";
  appendActionButton(row, "Copy report text", "report-copy", async () => {
    showExportMessage(state, (await copyReportText(text)) ? EXPORT_MESSAGES.copied : EXPORT_MESSAGES.copyFailed);
  });
  appendActionButton(row, "Save report file", "report-save", () => {
    const result = saveReportFile(file);
    if (result === "busy") return;
    showExportMessage(state, result === "started" ? EXPORT_MESSAGES.saveStarted : EXPORT_MESSAGES.saveFailed);
  });

  state.status = appendNote(container, state.message);
  appendNote(container, notice);
}

// The popup's Downloads section (decision 0012 §5): whether download checks
// are on, how many downloads were checked and since when, and each finding,
// with "Show in folder" when the file is still there. It asks
// the service worker, which runs the rule, and presents the answer; it
// decides nothing (CLAUDE.md: the popup presents).
//
// No file name is shown: a finding names only extensions from the
// file-type table. "Show in folder" asks the browser to show the file in
// the person's own file manager (chrome.downloads.show), which is how they
// tell which download it was. Every text goes in with textContent.
//
// Uses presentation.js's describeFindingType(), describeFindingContext(),
// createSeverityBadge() and describeDownloadChecks(), loaded before it as a
// classic script. The dashboard says the count in the same words.
//
// "Check a file" opens the file check (decision 0047 §4.1) whether the
// checks are on, off or unanswered: it needs no permission.
//
// The switch (decision 0051 §3.2) is the settings page's, shared through
// downloads/download-switch.js: "Turn on download checks" asks the browser
// for the permission inside the press, and "Turn off download checks" gives
// it back. Then the section asks the worker again. When the browser shows
// its prompt, the popup closes, and shows the state when it's opened again.
// With no answer from the worker there's no state to switch from, so no
// switch; the settings page still has its own.

import { openFileCheck } from "../file-check/open-file-check.js";
import { DOWNLOAD_SWITCH_TEXT, switchDownloadChecks } from "../downloads/download-switch.js";

const status = document.getElementById("downloads-status");
const list = document.getElementById("downloads-list");
const toggle = document.getElementById("downloads-toggle");
const note = document.getElementById("downloads-note");
const checkFileButton = document.getElementById("downloads-check-file");

// "May ask": the browser asks only the first time, or after a refusal
// (decision 0050 §2.2).
export const DOWNLOADS_TEXT = Object.freeze({
  off: "Off. Turn it on to check each finished download's file type. Your browser may ask you to allow it.",
  failed: "WebSentinel couldn't read its download checks."
});

// Whether the checks were on in the worker's last answer, or null when
// there was no answer.
let shownOn = null;

// "Finished at 14:32", in the person's own time format.
export function describeFinishedAt(at) {
  return Number.isFinite(at)
    ? `Finished at ${new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : "";
}

function findingItem({ id, at, exists, finding }) {
  const item = document.createElement("li");

  const name = document.createElement("span");
  name.className = "download-name";
  name.textContent = describeFindingType(finding.type);

  const reasons = document.createElement("ul");
  for (const reason of finding.reasons) {
    const line = document.createElement("li");
    line.textContent = reason;
    reasons.append(line);
  }

  const context = document.createElement("p");
  context.className = "download-time";
  context.textContent = describeFindingContext(finding.type) ?? "";

  const time = document.createElement("p");
  time.className = "download-time";
  time.textContent = describeFinishedAt(at);

  item.append(createSeverityBadge(finding.severity), name, context, reasons, time);

  if (exists) {
    const show = document.createElement("button");
    show.type = "button";
    show.textContent = "Show in folder";
    show.addEventListener("click", () => chrome.downloads?.show(id));
    item.append(show);
  }
  return item;
}

export function renderDownloads(reply) {
  list.replaceChildren();
  list.hidden = true;
  toggle.hidden = true;
  shownOn = null;

  if (reply?.type !== "download-checks") {
    status.textContent = DOWNLOADS_TEXT.failed;
    return;
  }

  shownOn = reply.enabled === true;
  toggle.textContent = shownOn ? DOWNLOAD_SWITCH_TEXT.turnOff : DOWNLOAD_SWITCH_TEXT.turnOn;
  toggle.hidden = false;
  if (!shownOn) {
    status.textContent = DOWNLOADS_TEXT.off;
    return;
  }

  const checked = Number.isInteger(reply.checked) ? reply.checked : 0;
  const findings = Array.isArray(reply.findings) ? reply.findings : [];
  const sentence = describeDownloadChecks(checked, findings.length);
  status.textContent = checked === 0 && findings.length === 0 ? `On. ${sentence}` : sentence;

  if (findings.length > 0) {
    list.append(...findings.map(findingItem));
    list.hidden = false;
  }
}

function say(text) {
  note.textContent = text ?? "";
  note.hidden = !text;
}

// ask-worker.js (decision 0035): no answer in time shows the failed line.
async function showChecks() {
  const result = await requestFromWorker({ type: "download-checks" });
  renderDownloads(result.answered ? result.reply : null);
}

toggle.addEventListener("click", async () => {
  if (shownOn === null) return;
  say(null);
  try {
    // Called before anything is awaited, so the request is inside the press.
    if (!(await switchDownloadChecks(!shownOn))) say(DOWNLOAD_SWITCH_TEXT.declined);
  } catch {
    // Nothing changed: the section keeps what it showed.
    say(DOWNLOAD_SWITCH_TEXT.failed);
    return;
  }
  await showChecks();
});
checkFileButton.addEventListener("click", () => openFileCheck());

export const downloadsLineShown = showChecks();

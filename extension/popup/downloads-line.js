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

import { openFileCheck } from "../file-check/open-file-check.js";

const status = document.getElementById("downloads-status");
const list = document.getElementById("downloads-list");
const settingsButton = document.getElementById("downloads-settings");
const checkFileButton = document.getElementById("downloads-check-file");

export const DOWNLOADS_TEXT = Object.freeze({
  off: "Off. Turn it on in settings to check each finished download's file type.",
  failed: "WebSentinel couldn't read its download checks."
});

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
  settingsButton.hidden = true;

  if (reply?.type !== "download-checks") {
    status.textContent = DOWNLOADS_TEXT.failed;
    return;
  }
  if (!reply.enabled) {
    status.textContent = DOWNLOADS_TEXT.off;
    settingsButton.hidden = false;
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

settingsButton.addEventListener("click", () => chrome.runtime.openOptionsPage());
checkFileButton.addEventListener("click", () => openFileCheck());

// ask-worker.js (decision 0035): no answer in time shows the failed line.
export const downloadsLineShown = requestFromWorker({ type: "download-checks" }).then((result) =>
  renderDownloads(result.answered ? result.reply : null)
);

// The only dashboard file that calls an extension API other than storage
// (decision 0013 §5). It sends two requests, and listens for none: an
// extension page hears content scripts' messages, so a listener here would
// answer them (Lesson 10.16.1 §2).
//
//   - download-checks: this session's download checks, which the worker
//     answers as it does the popup's (the rule runs in the worker,
//     decision 0012);
//   - clear-activity: the worker clears the activity record inside its
//     store's queue, and only for this page's top frame. The page can't
//     clear it itself: a remove here can land between the worker's read
//     and write of a list, and the list comes back (Lesson 10.16.2 §8).
//
// It also opens the settings page and the file check (decision 0047, through
// file-check/open-file-check.js), shows a download in its folder, and
// copies or saves a report (decision 0014 §5): the only dashboard file that
// touches the clipboard, makes a blob or starts a download. Every function
// resolves or returns, and never rejects or throws.

// Both ask through ask-worker.js's requestFromWorker() (decision 0035), so a
// worker that doesn't answer in time ends the wait, and the dashboard shows
// its record without download checks instead of staying blank.
export async function requestDownloadChecks() {
  const { answered, reply } = await requestFromWorker({ type: "download-checks" });
  return answered && reply?.type === "download-checks" ? reply : null;
}

// { ok, cleared }: how many tabs' lists were removed, or ok false.
export async function requestClearActivity() {
  const { answered, reply } = await requestFromWorker({ type: "clear-activity" });
  if (answered && reply?.type === "activity-cleared" && Number.isSafeInteger(reply.cleared) && reply.cleared >= 0) {
    return { ok: true, cleared: reply.cleared };
  }
  return { ok: false, cleared: 0 };
}

export async function openSettingsPage() {
  try {
    await chrome.runtime.openOptionsPage();
    return true;
  } catch {
    return false;
  }
}

// The file check, in a new tab (decision 0047 §4.1). True when it opened.
export { openFileCheck } from "../file-check/open-file-check.js";

export function showDownload(id) {
  try {
    chrome.downloads?.show(id);
  } catch {
    // The permission was given back since the page drew.
  }
}

// Copies a report's text: the string the preview was drawn from, never a
// read of the page (a selection of the <pre> is one character short,
// Lesson 10.17.2 §8). It writes and never reads the clipboard. In Chromium,
// writing "requires either the clipboard-write permission or transient
// activation" (MDN, Clipboard API), and a click gives the activation, so no
// permission is asked for. True when the browser took it.
export async function copyReportText(text) {
  if (typeof text !== "string" || text === "") return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Most often the page didn't have focus (Lesson 10.17.3 §3).
    return false;
  }
}

// One save per second: a double click saves once (Lesson 10.17.3 §4).
export const SAVE_PAUSE_MS = 1000;
let lastSaveAt = -Infinity;

// The blob URL of the last save. It's revoked at the next save, not at
// once: the browser may still be reading it, or waiting for the person to
// choose where to save (Lesson 10.17.3 §4).
let lastReportUrl = null;

// Hands { content, fileName, mediaType } to the browser through an ordinary
// download link, which needs no permission ("download" works for "same-origin
// blob:" URLs, MDN). The browser saves it as it saves other downloads, and
// may ask where. Returns "started", "failed", or "busy" within a second of
// the last save. "started" means the browser was asked, not that a file was
// written.
export function saveReportFile(file, now = Date.now()) {
  if (now - lastSaveAt < SAVE_PAUSE_MS) return "busy";
  let url = null;
  try {
    const content = file?.content;
    const fileName = file?.fileName;
    const mediaType = file?.mediaType;
    if (typeof content !== "string" || typeof fileName !== "string" || typeof mediaType !== "string") return "failed";

    if (lastReportUrl !== null) {
      URL.revokeObjectURL(lastReportUrl);
      lastReportUrl = null;
    }
    url = URL.createObjectURL(new Blob([content], { type: mediaType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();

    lastReportUrl = url;
    lastSaveAt = now;
    return "started";
  } catch {
    if (url !== null) URL.revokeObjectURL(url);
    return "failed";
  }
}

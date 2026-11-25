// Download checks, the service worker's side (decision 0012). Watches
// finished downloads, compares the file that arrived with its address and
// its name, and keeps the findings for the popup and for the page that
// started the download. Nothing here opens, cancels, pauses or deletes a
// download.
//
// The "downloads" permission is optional (decision 0012 §4): granted from
// the settings page, and until then chrome.downloads is undefined (Lesson
// 10.13.1 §4). startDownloadChecks() registers the listeners when the API
// is there, at the worker's top level so a stopped worker has them again
// (Lesson 10.13.1 §5), and again when the permission is granted.
//
// For one download:
//   onCreated  -> ask every open tab whether it had a click or key press in
//                 the last 5 seconds (decision 0012 §4a; Lesson 10.13.2 §3),
//                 waiting up to 2 seconds for the answers (decision 0024).
//                 If exactly one did, keep which tab, until it finishes.
//   onChanged  -> when it completes, read it once: its address and its
//                 file name are reduced to three extensions from the
//                 file-type table, and then dropped. Count it, and keep a
//                 finding if the rule raises one.
//
// No onDeterminingFilename listener: it holds the download for as long as
// the listener takes (Lesson 10.13.1 §5). Nothing kept or logged holds a
// file name, a path, an address or a MIME type (decision 0012 §6).

import { detectDownloadTypeMismatch, DOWNLOAD_PRESS_WINDOW_MS } from "../detection/download-type-mismatch-rule.js";
import { categoryOf, fileNameFromPath, extensionsOf } from "../detection/file-types.js";

export const DOWNLOADS_PERMISSION = "downloads";
export const DOWNLOAD_PRESS_QUERY = "download-press-query";
export const DOWNLOAD_CHECKED_KEY = "downloads:checked";
export const DOWNLOAD_PENDING_KEY = "downloads:pending";
export const DOWNLOAD_FINDINGS_KEY = "downloads:findings";
export const MAX_DOWNLOAD_FINDINGS = 20;
const MAX_PENDING_DOWNLOADS = 20;
const MAX_TABS_ASKED = 50;
// Decision 0024: headed Brave took 550 to 561 ms to bring the answers back
// when a download had just started, past Lesson 10.13.2 §7's 500 ms. The
// tabs are asked all at once, so this is one wait, for the slowest.
const TAB_REPLY_TIMEOUT_MS = 2000;
const TAG_NAME = /^[a-z][a-z0-9-]{0,63}$/;

// --- Reading one download ---------------------------------------------------

// The text after the last "/" or "\".
function lastSegment(path) {
  return path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
}

// Chrome saves a second copy of "a.pdf.exe" as "a.pdf (1).exe" (Lesson
// 10.13.2 §4, measured on Linux), so " (n)" before the last extension goes.
function withoutCopyNumber(name) {
  return name.replace(/ \(\d+\)(?=\.[^.]*$)/, "");
}

// An extension the table lists, or null: nothing else leaves this file.
function listed(extension) {
  return typeof extension === "string" && categoryOf(extension) ? extension : null;
}

// { addressExtension, fileExtension, innerExtension }, each a lowercase
// extension the file-type table lists, or null. The address is the one the
// download "initiated from, before any redirects" (Chrome's DownloadItem
// reference), and only its path's last segment is read.
export function observeDownload(item) {
  const name = typeof item?.filename === "string" ? withoutCopyNumber(lastSegment(item.filename)) : "";
  const fileExtensions = name ? extensionsOf(name) : [];

  let addressName = null;
  try {
    addressName = fileNameFromPath(new URL(item?.url));
  } catch {
    // No address, or not one the URL parser takes: nothing was promised.
  }
  const addressExtensions = addressName ? extensionsOf(addressName) : [];

  return {
    addressExtension: listed(addressExtensions.at(-1)),
    fileExtension: listed(fileExtensions.at(-1)),
    innerExtension: listed(fileExtensions.at(-2))
  };
}

// A report saved from the dashboard or the full report page (decision 0014
// §5, decision 0015 §5), which these checks skip so that saving a report
// doesn't change the next one. It's saved through a link to a blob: URL,
// and a blob URL holds "the origin of the creator of this URL" (MDN). Only
// this extension's pages have this origin, so a web page can't make a
// download look like ours. An ordinary download link gives no
// byExtensionId (Lesson 10.17.3 §4).
export function isOwnReport(item) {
  return typeof item?.url === "string" && item.url.startsWith(`blob:chrome-extension://${chrome.runtime.id}/`);
}

// --- Which page started it (decision 0012 §4a) -------------------------------

// A tab's answer, checked and rebuilt: { ageMs, kind, tagName, startedAt },
// or null for no press, or for anything off-shape.
export function pressFromReply(reply) {
  const press = reply?.type === "download-press" ? reply.press : null;
  if (!press || typeof press !== "object") return null;

  const { ageMs, kind, tagName, startedAt } = press;
  if (!Number.isInteger(ageMs) || ageMs < 0 || ageMs > DOWNLOAD_PRESS_WINDOW_MS) return null;
  if (kind !== "pointer" && kind !== "key") return null;
  if (tagName !== null && !(typeof tagName === "string" && TAG_NAME.test(tagName))) return null;
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;

  return { ageMs, kind, tagName, startedAt };
}

// Exactly one tab with a recent press places the download; none, or more
// than one, doesn't (Lesson 10.13.2 §3's "user-input" and "ambiguous").
export function choosePlacement(answers) {
  const pressed = answers.filter((answer) => answer.press !== null);
  if (pressed.length !== 1) return null;

  const [{ tabId, press }] = pressed;
  return { tabId, startedAt: press.startedAt, press: { ageMs: press.ageMs, kind: press.kind, tagName: press.tagName } };
}

function withTimeout(promise, milliseconds) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), milliseconds);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

// One question per open tab's top frame, active tabs first, at most 50,
// none in a private window. A tab with no content script (a browser page,
// or one opened before WebSentinel loaded) rejects, which is no answer.
export async function askTabs() {
  const tabs = await chrome.tabs.query({});
  const asked = tabs
    .filter((tab) => Number.isInteger(tab.id) && !tab.incognito)
    .sort((a, b) => Number(b.active === true) - Number(a.active === true))
    .slice(0, MAX_TABS_ASKED);

  return Promise.all(
    asked.map(async (tab) => {
      try {
        const reply = await withTimeout(
          chrome.tabs.sendMessage(tab.id, { type: DOWNLOAD_PRESS_QUERY }, { frameId: 0 }),
          TAB_REPLY_TIMEOUT_MS
        );
        return { tabId: tab.id, press: pressFromReply(reply) };
      } catch {
        return { tabId: tab.id, press: null };
      }
    })
  );
}

// --- What's kept (chrome.storage.session) ------------------------------------

async function read(key, fallback) {
  const stored = (await chrome.storage.session.get(key))[key];
  return stored === undefined ? fallback : stored;
}

async function readList(key) {
  const list = await read(key, []);
  return Array.isArray(list) ? list : [];
}

async function savePending(id, placement) {
  const pending = (await readList(DOWNLOAD_PENDING_KEY)).filter((entry) => entry?.id !== id);
  pending.push({ id, placement });
  await chrome.storage.session.set({ [DOWNLOAD_PENDING_KEY]: pending.slice(-MAX_PENDING_DOWNLOADS) });
}

// The placement kept for a download, removed as it's read; null if none.
async function takePending(id) {
  const pending = await readList(DOWNLOAD_PENDING_KEY);
  const found = pending.find((entry) => entry?.id === id);
  if (!found) return null;

  await chrome.storage.session.set({ [DOWNLOAD_PENDING_KEY]: pending.filter((entry) => entry !== found) });
  return found.placement ?? null;
}

async function countChecked() {
  const checked = await read(DOWNLOAD_CHECKED_KEY, 0);
  await chrome.storage.session.set({ [DOWNLOAD_CHECKED_KEY]: (Number.isInteger(checked) ? checked : 0) + 1 });
}

async function keepFinding(record) {
  const findings = await readList(DOWNLOAD_FINDINGS_KEY);
  findings.push(record);
  await chrome.storage.session.set({ [DOWNLOAD_FINDINGS_KEY]: findings.slice(-MAX_DOWNLOAD_FINDINGS) });
}

export async function clearDownloadChecks() {
  for (const key of [DOWNLOAD_CHECKED_KEY, DOWNLOAD_PENDING_KEY, DOWNLOAD_FINDINGS_KEY]) {
    await chrome.storage.session.remove(key);
  }
}

// --- The events ----------------------------------------------------------------

// Events arrive in order, but the work for each is asynchronous: one chain
// keeps a download's "created" finished before its "changed" starts
// (Lesson 10.13.2 §7), and keeps the storage writes one at a time.
let queue = Promise.resolve();

export function inDownloadQueue(task) {
  const run = queue.then(task);
  queue = run.catch((error) => {
    console.warn("WebSentinel's download check failed:", error?.name);
  });
  return run;
}

export async function handleDownloadCreated(item) {
  if (!Number.isInteger(item?.id) || item.incognito || isOwnReport(item)) return;

  const placement = choosePlacement(await askTabs());
  if (placement) await savePending(item.id, placement);
}

export async function handleDownloadChanged(delta) {
  if (delta?.state?.current !== "complete" || !Number.isInteger(delta.id)) return;

  const placement = await takePending(delta.id);
  const [item] = await chrome.downloads.search({ id: delta.id });
  if (!item || item.incognito || item.state !== "complete" || isOwnReport(item)) return;

  // The address and the file name are read here, once, and only table
  // extensions go further.
  const observation = observeDownload(item);
  await countChecked();
  if (detectDownloadTypeMismatch(observation)) {
    await keepFinding({ id: delta.id, at: Date.now(), observation, placement });
  }
}

let registered = false;

// Registers the two listeners once, if the API is there.
function registerDownloadListeners() {
  if (registered || !chrome.downloads?.onChanged) return false;

  chrome.downloads.onCreated.addListener((item) => inDownloadQueue(() => handleDownloadCreated(item)));
  chrome.downloads.onChanged.addListener((delta) => inDownloadQueue(() => handleDownloadChanged(delta)));
  registered = true;
  return true;
}

const namesDownloads = (permissions) => Array.isArray(permissions?.permissions) && permissions.permissions.includes(DOWNLOADS_PERMISSION);

// Called once, at the worker's top level.
export function startDownloadChecks() {
  registerDownloadListeners();
  chrome.permissions?.onAdded?.addListener((permissions) => {
    if (namesDownloads(permissions)) registerDownloadListeners();
  });
  chrome.permissions?.onRemoved?.addListener((permissions) => {
    if (namesDownloads(permissions)) inDownloadQueue(clearDownloadChecks);
  });
}

// --- What the popup and the page scan read ---------------------------------------

function isObservation(value) {
  return value !== null && typeof value === "object" && ["addressExtension", "fileExtension", "innerExtension"].every((key) => value[key] === null || listed(value[key]) !== null);
}

async function readFindings() {
  return (await readList(DOWNLOAD_FINDINGS_KEY)).filter((record) => Number.isInteger(record?.id) && isObservation(record.observation));
}

// The popup's Downloads section (decision 0012 §5):
//   { type: "download-checks", enabled: false }
//   { type: "download-checks", enabled: true, checked, findings: [{ id, at, exists, finding }] }
// newest first. `exists` says whether "Show in folder" has a file to show.
export function answerDownloadChecks() {
  return inDownloadQueue(async () => {
    const enabled = (await chrome.permissions?.contains?.({ permissions: [DOWNLOADS_PERMISSION] })) === true;
    if (!enabled || !chrome.downloads) {
      return { type: "download-checks", enabled: false };
    }

    const checked = await read(DOWNLOAD_CHECKED_KEY, 0);
    const findings = [];
    for (const record of (await readFindings()).reverse()) {
      const finding = detectDownloadTypeMismatch(record.observation);
      if (!finding) continue;
      const [item] = await chrome.downloads.search({ id: record.id }).catch(() => []);
      findings.push({ id: record.id, at: Number.isFinite(record.at) ? record.at : null, exists: item?.exists === true, finding });
    }
    return { type: "download-checks", enabled: true, checked: Number.isInteger(checked) ? checked : 0, findings };
  });
}

// The downloads placed on this tab's current page, as observations for the
// page scan's rule (decision 0012 §4a). The page's start time tells this
// page from one that has since replaced it in the same tab.
export function placedOnPage(tabId, startedAt) {
  return inDownloadQueue(async () => {
    if (!Number.isInteger(tabId) || !Number.isFinite(startedAt)) return [];
    return (await readFindings())
      .filter(({ placement }) => placement?.tabId === tabId && placement.startedAt === startedAt)
      .map(({ observation, placement }) => ({ ...observation, press: placement.press }));
  });
}

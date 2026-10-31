// What the dashboard reads (decision 0013 §5; Lesson 10.16.1 §4,
// "Loading Data"). It writes nothing. Extension pages may read session and
// local storage directly; content scripts can't, which is why there's no
// "give me the record" message.
//
// The activity record is read in one get(null) and sorted into tabs, with
// shape gates: a list must be an array, an entry a plain object, a tab id
// one to ten digits, and no list longer than the store's limit (the newest
// are kept). Anything refused is counted, and the dashboard says so. The
// store's own functions aren't called here: its queue lives in the worker.
//
// The settings are read as counts (blocked-sites-store.js's reader, and
// whether the download permission is held), never as hostnames.

import { ACTIVITY_KEY_PREFIX, MAX_EVENTS_PER_TAB } from "../storage/activity-store.js";
import { SCAN_KEY_PREFIX } from "../storage/scan-store.js";
import { readBlockedSites } from "../blocking/blocked-sites-store.js";

const TAB_ID = /^[0-9]{1,10}$/;

const isPlainRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// What session storage holds, sorted. Pure: tested in Node.
export function partitionSessionData(all) {
  const snapshot = { activity: [], scans: [], skipped: 0, reports: 0 };
  if (!isPlainRecord(all)) return snapshot;

  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith(ACTIVITY_KEY_PREFIX)) {
      const suffix = key.slice(ACTIVITY_KEY_PREFIX.length);
      if (!TAB_ID.test(suffix) || !Array.isArray(value)) {
        snapshot.skipped += 1;
        continue;
      }
      const items = value.filter(isPlainRecord);
      snapshot.skipped += value.length - items.length;
      snapshot.activity.push({ tabId: Number(suffix), items: items.slice(-MAX_EVENTS_PER_TAB) });
    } else if (key.startsWith(SCAN_KEY_PREFIX)) {
      snapshot.reports += 1;
      // Kept for the Page Scan Report (decision 0015 §5), read through
      // dashboard-summaries.js's readScanRecord().
      const suffix = key.slice(SCAN_KEY_PREFIX.length);
      if (TAB_ID.test(suffix) && isPlainRecord(value)) snapshot.scans.push({ tabId: Number(suffix), record: value });
    }
  }
  snapshot.activity.sort((a, b) => a.tabId - b.tabId);
  snapshot.scans.sort((a, b) => a.tabId - b.tabId);
  return snapshot;
}

// { blockedSites, action, downloadChecks }, each null when it couldn't be
// read, so a section says "not read" and not "0".
async function readSettings() {
  const settings = { blockedSites: null, action: null, downloadChecks: null };
  try {
    const { sites, action } = await readBlockedSites();
    settings.blockedSites = sites.length;
    settings.action = action;
  } catch {
    // Left null.
  }
  try {
    settings.downloadChecks = (await chrome.permissions.contains({ permissions: ["downloads"] })) === true;
  } catch {
    // Left null.
  }
  return settings;
}

export async function loadStoredData() {
  const snapshot = partitionSessionData(await chrome.storage.session.get(null));
  snapshot.settings = await readSettings();
  snapshot.loadedAt = Date.now();
  return snapshot;
}

// The keys whose change redraws the dashboard.
export function isDashboardChange(changes, area) {
  const keys = Object.keys(changes ?? {});
  if (area === "session") {
    return keys.some((key) => key.startsWith(ACTIVITY_KEY_PREFIX) || key.startsWith(SCAN_KEY_PREFIX) || key.startsWith("downloads:"));
  }
  return area === "local" && keys.some((key) => key === "blockedSites" || key === "blockedSiteAction");
}

// At most one run per `delayMs`, and a request made during a run schedules
// one more. Coalescing, not a debounce: a steady stream of writes still
// redraws every `delayMs` (Lesson 10.16.1 §4 measured a debounce giving 0
// redraws during a stream).
export function createRefreshScheduler(run, delayMs, timers = { set: (fn, ms) => setTimeout(fn, ms) }) {
  let timer = null;
  let running = false;
  let again = false;

  async function fire() {
    timer = null;
    running = true;
    try {
      await run();
    } catch {
      // run() reports its own failure.
    } finally {
      running = false;
    }
    if (again) {
      again = false;
      request();
    }
  }

  function request() {
    if (running) {
      again = true;
      return;
    }
    if (timer === null) timer = timers.set(fire, delayMs);
  }

  return { request };
}

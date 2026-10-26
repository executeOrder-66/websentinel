// The activity record's storage (decision 0013 §4; Lesson 10.10.3,
// "Storage"). Each tab's events, oldest first, in chrome.storage.session
// under `activity:<tabId>`: held in memory, cleared when the browser
// restarts or the extension reloads, and closed to content scripts by
// default. Only the service worker writes; the dashboard reads directly.
//
// Every write goes through one queue. An append reads a tab's list, adds to
// it and writes it back, so two at once would lose an event, and a clear
// made outside the queue can land between that read and write and bring the
// cleared events back (Lesson 10.16.2 §8 measured it, 7 of 40 trials). The
// queue lives in the worker's memory; it only orders work happening now.
//
// A tab keeps its newest 200 events (Lesson 10.10.3 §7 measured 200 at
// 121,600 to 137,600 bytes against the 10,485,760-byte quota).

export const ACTIVITY_KEY_PREFIX = "activity:";
export const MAX_EVENTS_PER_TAB = 200;

export function activityKey(tabId) {
  return `${ACTIVITY_KEY_PREFIX}${tabId}`;
}

let queue = Promise.resolve();

export function inActivityQueue(task) {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

// Adds events to a tab's list, keeping the newest 200.
export function appendActivity(tabId, events) {
  return inActivityQueue(async () => {
    if (!Number.isInteger(tabId) || tabId < 0 || events.length === 0) return;

    const key = activityKey(tabId);
    const stored = (await chrome.storage.session.get(key))[key];
    const list = Array.isArray(stored) ? stored : [];
    list.push(...events);
    await chrome.storage.session.set({ [key]: list.slice(-MAX_EVENTS_PER_TAB) });
  });
}

// A closed tab's events go with it.
export function removeTabActivity(tabId) {
  return inActivityQueue(() => chrome.storage.session.remove(activityKey(tabId)));
}

// Every tab's events, and nothing else. Returns how many tabs' lists were
// removed. getKeys() is Chrome 130 and later; older versions read
// everything and filter.
export function clearAllActivity() {
  return inActivityQueue(async () => {
    const session = chrome.storage.session;
    const keys = typeof session.getKeys === "function" ? await session.getKeys() : Object.keys(await session.get(null));
    const activityKeys = keys.filter((key) => typeof key === "string" && key.startsWith(ACTIVITY_KEY_PREFIX));
    for (const key of activityKeys) {
      await session.remove(key);
    }
    return activityKeys.length;
  });
}

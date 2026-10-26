// Opens the dashboard in a tab, or brings the open one to the front
// (decision 0013 §5; Lesson 10.16.1 §3, "Opening the Dashboard"). Used by
// the popup. It needs no permission: tabs.create, tabs.update,
// windows.update and runtime.getContexts (Chrome 116+) work from an
// extension page without one.
//
// getContexts() doesn't list a new tab until its document has started,
// after tabs.create has resolved; the lesson measured 17 to 39 ms. So a
// second press right after the first would find nothing and open a second
// tab. A Web Lock makes the second caller wait its turn, and the wait lets
// it find the first one's tab: with both, two quick calls left one tab in
// 20 of 20 runs; with the lock alone, 2 to 9 of 20.

export const DASHBOARD_PAGE = "dashboard/dashboard.html";
const OPEN_LOCK = "websentinel-open-dashboard";
const APPEAR_TIMEOUT_MS = 2000;
const APPEAR_POLL_MS = 25;

// By protocol, host and path: an open dashboard's address carries its
// "#/section" fragment.
export function isDashboardContext(context) {
  if (typeof context?.documentUrl !== "string") return false;
  try {
    const url = new URL(context.documentUrl);
    return url.protocol === "chrome-extension:" && url.host === chrome.runtime.id && url.pathname === `/${DASHBOARD_PAGE}`;
  } catch {
    return false;
  }
}

async function findDashboardTab() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["TAB"] });
  return contexts.find(isDashboardContext) ?? null;
}

async function waitForDashboardTab(sleep) {
  const deadline = Date.now() + APPEAR_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if ((await findDashboardTab()) !== null) return true;
    await sleep(APPEAR_POLL_MS);
  }
  return false;
}

// Resolves to "created" or "focused".
export function openDashboard(sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
  return navigator.locks.request(OPEN_LOCK, async () => {
    const existing = await findDashboardTab();
    if (existing !== null) {
      await chrome.tabs.update(existing.tabId, { active: true });
      await chrome.windows.update(existing.windowId, { focused: true });
      return "focused";
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL(DASHBOARD_PAGE) });
    await waitForDashboardTab(sleep);
    return "created";
  });
}

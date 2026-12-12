// The popup's ad and tracker blocking panel (decision 0005 §2): whether the
// filter lists are blocking on this site, a button to switch them off or
// back on here, and what they blocked on this page (Phase 12). It asks the
// service worker, which owns the rules and does the counting, and shows the
// answer. It decides nothing itself.
//
// Wording: the lists, not WebSentinel, decide what counts as an ad or a
// tracker, so the panel names them and claims nothing about the page
// (CLAUDE.md hard boundary #4).
//
// Classic script, loaded after presentation.js by popup.html.

const blockingStatus = document.getElementById("blocking-status");
const blockingSummary = document.getElementById("blocking-summary");
const blockingButton = document.getElementById("blocking-button");
const blockingNote = document.getElementById("blocking-note");

const BLOCKING_UNAVAILABLE_TEXT = {
  "private-window": "Blocking can't be switched off for a site in a private window.",
  "blocking-error": "WebSentinel couldn't read its blocking settings. That's a bug in WebSentinel.",
  default: "Blocking can't be switched for this page. The browser's own pages can't be changed."
};

// Chrome applies the switch when a page loads (blocking/site-switch.js), so
// the worker reloads the tab after a switch; if it couldn't, the person is
// asked to. Either note stays until the panel asks again after the load
// (below).
const RELOADING_NOTE = "Reloading the page…";
const RELOAD_NOTE = "Reload the page for this to take effect.";

// The summary's wording. The lists decide what counts as an ad or a
// tracker, and the summary says so (CLAUDE.md hard boundary #4); hidden
// page elements aren't counted (blocking/summary.js).
const SUMMARY_LISTS = [
  { id: "easylist", title: "EasyList", covers: "ads" },
  { id: "easyprivacy", title: "EasyPrivacy", covers: "trackers" }
];
const SUMMARY_NOTE =
  "WebSentinel didn't judge these requests itself: the lists decide what counts as an ad or a tracker.";
const NOTHING_BLOCKED_TEXT = "No requests on this page matched the filter lists.";
const NOT_COUNTED_TEXT = "WebSentinel couldn't count what was blocked on this page.";

// { counted, total, byList } -> the summary's sentences.
function describeBlocked(blocked) {
  if (!blocked?.counted) {
    return [NOT_COUNTED_TEXT];
  }
  if (blocked.total === 0) {
    return [NOTHING_BLOCKED_TEXT];
  }

  const parts = SUMMARY_LISTS.filter(({ id }) => blocked.byList?.[id] > 0).map(({ id, title, covers }) => {
    const n = blocked.byList[id];
    return `${n} matching ${title} (${covers}) ${n === 1 ? "rule" : "rules"}`;
  });
  const requests = `${blocked.total} ${blocked.total === 1 ? "request" : "requests"}`;
  const which = parts.length === 1 ? `, ${parts[0]}` : `: ${parts.join(" and ")}`;

  return [`Blocked ${requests} on this page${which}.`, SUMMARY_NOTE];
}

// Tabs this page opened that WebSentinel closed, because a list's pop-up
// rules name their address (decision 0009 §5): { total, byList } -> a
// sentence, or none. The sentence names the list, as the request count
// does.
function describeClosedTabs(closedTabs) {
  const total = closedTabs?.total;
  const lists = SUMMARY_LISTS.filter(({ id }) => closedTabs?.byList?.[id] > 0).map(({ title }) => `${title}'s`);

  if (!Number.isInteger(total) || total <= 0 || lists.length === 0) {
    return [];
  }

  const one = total === 1;
  return [
    `Closed ${total} ${one ? "tab" : "tabs"} this page opened: ${one ? "its address is" : "their addresses are"} on ${lists.join(" or ")} pop-up ${lists.length === 1 ? "list" : "lists"}.`
  ];
}

let shownState = null;

function renderBlocking(response, { changed = false } = {}) {
  if (response?.type !== "blocking-state") {
    shownState = null;
    // The "browser's own pages" sentence only when the worker said so; no
    // answer is said as such (decision 0035).
    blockingStatus.textContent =
      response?.type === "blocking-error"
        ? BLOCKING_UNAVAILABLE_TEXT["blocking-error"]
        : response?.type === "blocking-unavailable"
          ? BLOCKING_UNAVAILABLE_TEXT[response.reason] ?? BLOCKING_UNAVAILABLE_TEXT.default
          : WORKER_NO_ANSWER_TEXT;
    blockingButton.hidden = true;
    blockingNote.hidden = true;
    blockingSummary.hidden = true;
    return;
  }

  shownState = { host: response.host, blocking: response.blocking };
  blockingStatus.textContent = `${response.blocking ? "On" : "Off"} for ${response.host}.`;
  blockingButton.textContent = response.blocking ? "Turn off for this site" : "Turn on for this site";
  blockingButton.hidden = false;
  blockingNote.textContent = changed ? (response.reloaded === true ? RELOADING_NOTE : RELOAD_NOTE) : "";
  blockingNote.hidden = !changed;

  // Shown only with what the worker counted for this page load: not after a
  // switch (the page hasn't reloaded) and not while blocking is off.
  if (response.blocking && response.blocked !== undefined && !changed) {
    blockingSummary.textContent = [...describeBlocked(response.blocked), ...describeClosedTabs(response.closedTabs)].join(" ");
    blockingSummary.hidden = false;
  } else {
    blockingSummary.hidden = true;
  }
}

// Resolves to the worker's reply, or null if there was none in time
// (ask-worker.js, decision 0035).
async function askWorker(message, options) {
  const result = await requestFromWorker(message);
  const response = result.answered ? result.reply : null;
  renderBlocking(response, options);
  return response;
}

// After a switch, the panel asks for the state again once its tab has
// finished loading, so the note goes and the count for the new page load
// shows (decision 0051 §3.3, flag F40). Nothing told it before, so the note
// stayed until the popup was opened again.
//
// The worker's answer and the finished load can come in either order, so
// whichever comes last asks. A load counts only if the tab started loading
// after the press: a page still loading when the button was pressed
// doesn't end the wait. If the worker couldn't reload the page, the
// person's own reload ends it the same way.
//
// The panel reads its tab's id and loading status only. Neither needs the
// "tabs" permission (Chrome's tabs reference; decision 0051 §2.3). Counting
// after the reload still has activeTab: Chromium keeps it across
// same-origin navigations on web pages (decision 0051's build notes).
const blockingTabId = chrome.tabs?.query
  ? chrome.tabs.query({ active: true, currentWindow: true }).then(
      ([tab]) => tab?.id ?? null,
      () => null
    )
  : Promise.resolve(null);
let blockingSwitch = null;

function askAfterSwitch() {
  if (!blockingSwitch?.answered || !blockingSwitch.loaded) {
    return;
  }
  blockingSwitch = null;
  return askWorker({ type: "blocking-state" });
}

chrome.tabs?.onUpdated?.addListener(async (tabId, changeInfo) => {
  const pending = blockingSwitch;
  if (!pending || tabId !== (await blockingTabId)) {
    return;
  }
  if (changeInfo.status === "loading") {
    pending.loading = true;
  } else if (changeInfo.status === "complete" && pending.loading) {
    pending.loaded = true;
    return askAfterSwitch();
  }
});

blockingButton.addEventListener("click", async () => {
  if (!shownState) {
    return;
  }
  const pending = (blockingSwitch = { answered: false, loading: false, loaded: false });
  const response = await askWorker({ type: "set-blocking", blocking: !shownState.blocking }, { changed: true });
  if (blockingSwitch !== pending) {
    return;
  }
  if (response?.type !== "blocking-state") {
    blockingSwitch = null;
    return;
  }
  pending.answered = true;
  return askAfterSwitch();
});

// The panel's state when the popup opens. The blocked-sites line
// (blocked-sites-line.js) reads the same reply for the page's site, rather
// than asking the worker again (decision 0010's 2026-10-24 amendment).
const blockingPanelShown = askWorker({ type: "blocking-state" });

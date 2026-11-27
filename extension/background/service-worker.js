// Extension-level coordination point: relays the popup's scan request to
// the content script in the active tab, then composes the returned
// observations into Findings (detection/) and an overall risk assessment
// (risk/), keeps the result for the full-report page (storage/), and
// answers the popup with a summary. This module does not contain
// scanning, detection, or scoring LOGIC itself -- each stage is delegated
// to its own module, the same way content.js delegates scanning to
// scanner.js rather than scanning inline. See CLAUDE.md's pipeline
// separation rule.
//
// Why here and not in content.js or popup.js: detection/ and risk/ are
// pure functions over plain data with no DOM dependency (that's exactly
// why their test suites run under plain Node, no browser needed) -- so
// they don't belong in content.js, whose job is specifically DOM access.
// They can't live in popup.js either: CLAUDE.md's "the popup presents; it
// does not scan, score, or detect" rule (and Lesson 7.1.1 §4, "Detection
// Rule vs. UI": the UI renders a finding "without recomputing anything
// itself") rule that out directly. That
// leaves the service worker, which was already the message-passing hub
// between popup and content script.
//
// No "tabs" permission needed here. It gates url, pendingUrl, title and
// favIconUrl, and host permissions expose those too. The worker reads
// tab.id, tab.incognito and tab.openerTabId everywhere, and url and
// pendingUrl only to close pop-ups (decision 0009 §3, below), never title
// or favIconUrl. declarativeNetRequest (the per-site blocking switch) and
// scripting (element hiding) need their own permissions, in manifest.json
// and the ledger.

import { collectFindings } from "../detection/collect-findings.js";
import { describeFileKind } from "../detection/download-indicator-rule.js";
import { calculateRisk } from "../risk/risk-engine.js";
import { buildScanRecord, saveScan, removeScan } from "../storage/scan-store.js";
import { isSiteHost, siteAllowRule, findSiteAllowRule, nextRuleId } from "../blocking/site-switch.js";
import {
  GENERIC_HIDING_STYLESHEETS,
  SITE_SELECTORS_FILE,
  EXCEPTION_SITES_FILE,
  switchedOffHosts,
  isHostSwitchedOff,
  genericHidingScripts,
  siteSelectors,
  hidingCss
} from "../blocking/hiding.js";
import { ALLOW_RULES_FILE, summarizeMatches } from "../blocking/summary.js";
import { POPUP_RULES_FILE, compilePopupRules, popupListFor, countClosures } from "../blocking/popup-rules.js";
import {
  BLOCKED_SITES_KEY,
  BLOCKED_SITE_ACTION_KEY,
  WARNING_PAGE_PATH,
  buildBlockedSiteRules,
  isBlockedSiteRuleId,
  rulesDiffer,
  blockedAddressState
} from "../blocking/blocked-sites.js";
import { lockBlockedSitesStorage, readBlockedSites, removeBlockedSite } from "../blocking/blocked-sites-store.js";
import { startDownloadChecks, answerDownloadChecks, placedOnPage } from "../downloads/download-watch.js";
import { appendActivity, removeTabActivity, clearAllActivity } from "../storage/activity-store.js";
import { eventsForScan, eventsForInspection } from "../activity/activity-record.js";

// Three different failures get three different messages, because they call
// for different things from the user.
//
// Unreachable page: the popup can't talk to a content script in the tab.
// Per Chrome's match-patterns docs, <all_urls> only covers http, https and
// file URLs, so the browser's own pages (settings and the like) never get
// the content script. The reload advice is advice, not a diagnosis: Chrome's
// content-script docs don't say whether tabs open before the extension
// loaded receive the script, so the message doesn't claim that as the cause.
//
// Analysis failure: the page answered, but detection or scoring threw. That
// is a WebSentinel bug. Before this split it surfaced as "Unable to contact
// the page", which sent the user off to reload a tab that was fine -- and
// the message says outright that it says nothing about the page itself
// (CLAUDE.md hard boundary #4).
const NO_TAB_MESSAGE = "There's no active tab to scan.";
const UNREACHABLE_PAGE_MESSAGE =
  "Couldn't reach this page. If it's a web page, reload the tab and scan " +
  "again. The browser's own pages, such as settings, can't be scanned.";
const ANALYSIS_FAILED_MESSAGE =
  "The page was scanned, but WebSentinel hit an error while analysing it. " +
  "That's a bug in WebSentinel, not a sign of anything about the page.";
// Unreadable scan: the content script answered with something that isn't a
// scan result. Chrome's messaging docs (checked 2026-10-06): "Assume that
// messages from a content script might have been crafted by an attacker and
// make sure to validate and sanitize all input." So the reply is checked
// before analysis, and a reply's own message text never reaches the popup
// -- until 2026-10-06 a reply without observations was passed through unchanged,
// which would have let a compromised page put any sentence in WebSentinel's
// status line. The message doesn't guess at a cause: a WebSentinel bug and
// a compromised page look the same from here.
const UNREADABLE_SCAN_MESSAGE =
  "The page's scan came back in a form WebSentinel couldn't read, so it " +
  "wasn't analysed.";

// Only the popup may ask for a scan. The same messaging docs: "Content
// scripts are less trustworthy than the extension service worker. For
// example, a malicious web page might be able to compromise the rendering
// process that runs the content scripts." Without this check, a compromised
// page's content script could send "scan-page" and receive the scan of
// whichever tab is active -- possibly a different site's.
//
// MessageSender, per Chrome's runtime reference: `tab` is present "only ...
// when the connection was opened from a tab (including content scripts)",
// and `url` is "The URL of the page or frame that opened the connection".
// The popup isn't a tab, and its URL is this extension's popup page.
// Lesson 9.4.1 §10 ("Sender Information and Delivery Failures") says not to
// add sender validation "before a feature actually needs it"; this handler
// returns another tab's data, which is that need.
const POPUP_PAGE = new URL(chrome.runtime.getURL("popup/popup.html"));

// The dashboard page (decision 0013 §5), open in a tab: its top frame,
// matched by scheme, host and path like the popup. A content script carries
// this extension's id too, so the id alone proves nothing (Lesson 10.16.2
// §8 measured a content script clearing everything past an id-only check).
const DASHBOARD_PAGE = new URL(chrome.runtime.getURL("dashboard/dashboard.html"));

function isFromDashboard(sender) {
  if (!sender || sender.id !== chrome.runtime.id || sender.frameId !== 0 || typeof sender.url !== "string") {
    return false;
  }
  try {
    const url = new URL(sender.url);
    return url.protocol === DASHBOARD_PAGE.protocol && url.host === DASHBOARD_PAGE.host && url.pathname === DASHBOARD_PAGE.pathname;
  } catch {
    return false;
  }
}

// Adds a scan's or an inspection's events to its tab's activity record
// (decision 0013 §4). Never for a private window, and a failure costs only
// the record: the scan or the inspection is answered either way.
async function recordActivity(tab, events) {
  if (!Number.isInteger(tab?.id) || tab.incognito) {
    return;
  }
  try {
    await appendActivity(tab.id, events);
  } catch (error) {
    console.warn("WebSentinel couldn't record activity:", error?.name);
  }
}

function isFromPopup(sender) {
  if (!sender || sender.tab !== undefined || typeof sender.url !== "string") {
    return false;
  }

  // Compared by scheme, host and path, not by `origin`: for a
  // chrome-extension: URL the URL standard gives an opaque origin, "null",
  // which every extension's pages would share (caught by a test 2026-10-06).
  try {
    const url = new URL(sender.url);
    return (
      url.protocol === POPUP_PAGE.protocol &&
      url.host === POPUP_PAGE.host &&
      url.pathname === POPUP_PAGE.pathname
    );
  } catch {
    return false;
  }
}

// The shape scanPage() returns (docs/models.md). Checked only as far as the
// analysis relies on: the eight observation lists are arrays of objects, and
// page, viewport and elementCount are present. The rules themselves read every field
// defensively, the site's notification permission included.
const OBSERVATION_LISTS = ["links", "buttons", "forms", "iframes", "overlays", "hitTests", "newTabs", "notificationRequests"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isScanReply(reply) {
  const observations = reply?.observations;

  return (
    isObject(observations) &&
    isObject(observations.page) &&
    isObject(observations.viewport) &&
    Number.isInteger(observations.elementCount) &&
    OBSERVATION_LISTS.every(
      (key) => Array.isArray(observations[key]) && observations[key].every(isObject)
    )
  );
}

// Keeps the scan for the full-report page (storage/scan-store.js), and says
// what happened so the popup can offer the report or explain why not:
// "saved", "private-window" (incognito tabs are never stored, Lesson
// 10.10.3 §4), or "not-saved" (storage failed, e.g. over quota). A storage
// failure costs the report, never the scan: the popup still gets its
// summary.
async function keepReport(tab, record) {
  if (tab.incognito) {
    return "private-window";
  }

  try {
    await saveScan(tab.id, record);
    return "saved";
  } catch (error) {
    console.warn("WebSentinel couldn't keep the report:", error?.name);
    return "not-saved";
  }
}

// What the popup shows, and nothing more (Lesson 9.4.1 §9, "Minimize
// contents": "Send only the fields the receiver actually needs"). The
// reasons and the score breakdown are in the stored record, for the report.
function summaryFor(tab, record, report) {
  return {
    type: "scan-response",
    tabId: tab.id,
    report,
    page: record.page,
    counts: record.counts,
    score: record.risk.score,
    findings: record.findings.map(({ type, severity, count }) => ({ type, severity, count }))
  };
}

// A closed tab's report goes with it (Lesson 10.10.3 §7). Registered at the
// top level so the event can wake a stopped worker. tabs.onRemoved needs no
// permission: Chrome's tabs reference says "Most features don't require any
// permissions to use", and the "tabs" permission gates only url,
// pendingUrl, title and favIconUrl.
chrome.tabs.onRemoved.addListener((tabId) => {
  removeScan(tabId).catch((error) => {
    console.warn("WebSentinel couldn't remove a closed tab's report:", error?.name);
  });
  stopWatching(tabId);
  chrome.storage.session.remove(popupClosuresKey(tabId)).catch((error) => {
    console.warn("WebSentinel couldn't remove a closed tab's pop-up count:", error?.name);
  });
  removeTabActivity(tabId).catch((error) => {
    console.warn("WebSentinel couldn't remove a closed tab's activity:", error?.name);
  });
});

// New-tab observation (decision 0004): when a tab is opened from another,
// tell the opener's top frame, whose observer (scanner/new-tab-observer.js)
// logs its last press. Chrome's tabs reference on openerTabId: "This
// property is only present if the opener tab still exists." Needs no
// permission, for the same reason as onRemoved.
//
// The relay reads id, openerTabId and incognito and nothing else. The id
// goes with it so that a later "opened-tab-closed" (pop-up blocking,
// below) can name the same entry; the observer never reports it. `tab`
// may also carry the new tab's url or pendingUrl, because this extension
// holds host permissions, and Chrome's tabs reference says those "allow
// an extension to read and query a matching tab's four sensitive tabs.Tab
// properties". Only the pop-up watcher reads them (decision 0009 §3).
//
// Private tabs are skipped, as their reports are. A failed message (no
// observer in the opener, as on the browser's own pages, or the opener
// gone) means nothing is logged, which is all it can mean.
function isOpenedFromAnotherTab({ id, openerTabId, incognito }) {
  return Number.isInteger(id) && Number.isInteger(openerTabId) && openerTabId >= 0 && incognito === false;
}

chrome.tabs.onCreated.addListener((tab) => {
  if (!isOpenedFromAnotherTab(tab)) {
    return;
  }

  chrome.tabs
    .sendMessage(tab.openerTabId, { type: "tab-opened-from-here", tab: tab.id }, { frameId: 0 })
    .catch(() => {});
  watchForPopup(tab);
});

// Pop-up blocking (decision 0009): a tab a page opens is closed if its
// address is on a list's $popup rules (blocking/popup-rules.js). Chrome
// has no pop-up resource type for declarativeNetRequest, so this reacts
// after the tab exists: its request has already gone out (Lesson 10.15.2
// §3, "What Cannot Be Intercepted Perfectly"), and the person may see it
// appear and close.
//
// What is read (decision 0009 §3): the new tab's pendingUrl and url, from
// when it opens until its first web page finishes loading or
// POPUP_WATCH_MS passes. A tab that starts on about:blank stays watched,
// since a script may send it on. In Brave (2026-10-20) onCreated carried no
// address for a window.open() or a _blank link. The first onUpdated
// brought it 32-42 ms later, and the tab was closed 88-129 ms after it
// was created. And the opener's url, once, for the
// rules' $domain= and $third-party and for the per-site switch. Each
// address is matched in memory and dropped: never stored, logged, sent or
// passed to a content script. Kept, in chrome.storage.session, are the
// times of closures per opening tab, for the popup's summary.
//
// Nothing is closed when the opener isn't a web page, or when blocking is
// switched off for the opener's site or for the new tab's own site.
// chrome.tabs.remove() names no permission in Chrome's reference. The
// badge count goes up by one on the opening tab with tabUpdate ("The
// amount to increment the tab's action count by").
const POPUP_WATCH_MS = 30_000;
const POPUP_CLOSURES_PREFIX = "popups:";
const MAX_CLOSURES_KEPT = 100;
// New tab id -> { openerTabId, openerUrl (a promise), until, done }.
const watchedTabs = new Map();
let popupRules = null;

function popupClosuresKey(tabId) {
  return `${POPUP_CLOSURES_PREFIX}${tabId}`;
}

function isWebAddress(url) {
  return typeof url === "string" && /^https?:/i.test(url);
}

function loadPopupRules() {
  popupRules ??= loadPackagedData(POPUP_RULES_FILE)
    .then(compilePopupRules)
    .catch((error) => {
      popupRules = null;
      throw error;
    });
  return popupRules;
}

function stopWatching(tabId) {
  const watch = watchedTabs.get(tabId);
  if (watch) {
    watch.done = true;
    watchedTabs.delete(tabId);
  }
}

function watchForPopup(tab) {
  const now = Date.now();
  for (const [tabId, watch] of watchedTabs) {
    if (now > watch.until) stopWatching(tabId);
  }

  const watch = {
    openerTabId: tab.openerTabId,
    openerUrl: chrome.tabs.get(tab.openerTabId).then(
      (opener) => (isWebAddress(opener?.url) ? opener.url : null),
      () => null
    ),
    until: now + POPUP_WATCH_MS,
    done: false
  };
  watchedTabs.set(tab.id, watch);
  checkPopup(tab.id, watch, tab.pendingUrl || tab.url);
}

async function checkPopup(tabId, watch, url) {
  if (typeof url !== "string" || url === "" || watch.done) {
    return;
  }

  try {
    const [openerUrl, compiled] = await Promise.all([watch.openerUrl, loadPopupRules()]);
    const list = openerUrl === null ? null : popupListFor(compiled, url, openerUrl);
    if (list === null || watch.done) {
      return;
    }

    const dynamicRules = await chrome.declarativeNetRequest.getDynamicRules();
    if (
      watch.done ||
      isHostSwitchedOff(dynamicRules, new URL(openerUrl).hostname) ||
      isHostSwitchedOff(dynamicRules, new URL(url).hostname)
    ) {
      return;
    }

    stopWatching(tabId);
    await chrome.tabs.remove(tabId);
    await recordClosure(watch.openerTabId, tabId, list);
  } catch (error) {
    // The error's message, never the address.
    console.warn("WebSentinel couldn't check or close a tab a page opened:", error?.message);
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const watch = watchedTabs.get(tabId);
  if (!watch) {
    return;
  }
  if (Date.now() > watch.until) {
    stopWatching(tabId);
    return;
  }

  checkPopup(tabId, watch, changeInfo.url);
  if (changeInfo.status === "complete" && isWebAddress(tab?.url)) {
    // Its first web page has loaded: one last check, then no more reads.
    checkPopup(tabId, watch, tab.url);
    watchedTabs.delete(tabId);
  }
});

// The closure's time and list for the opening tab's summary, one more on
// its badge, and word to its observer for the new-tab finding (decision
// 0009 §5). Writes are queued so two closures can't overwrite each other.
let closureWrites = Promise.resolve();

function recordClosure(openerTabId, closedTabId, list) {
  chrome.declarativeNetRequest
    .setExtensionActionOptions({ tabUpdate: { tabId: openerTabId, increment: 1 } })
    .catch((error) => console.warn("WebSentinel couldn't count a closed tab on the badge:", error?.message));
  chrome.tabs
    .sendMessage(openerTabId, { type: "opened-tab-closed", tab: closedTabId, list }, { frameId: 0 })
    .catch(() => {});

  closureWrites = closureWrites
    .then(async () => {
      const key = popupClosuresKey(openerTabId);
      const kept = (await chrome.storage.session.get(key))[key];
      const closures = [...(Array.isArray(kept) ? kept : []), { at: Date.now(), list }].slice(-MAX_CLOSURES_KEPT);
      await chrome.storage.session.set({ [key]: closures });
    })
    .catch((error) => console.warn("WebSentinel couldn't keep a closed tab's count:", error?.name));
  return closureWrites;
}

// The download checks, for the popup and the dashboard (decision 0012 §5).
function answerDownloadChecksTo(sendResponse) {
  answerDownloadChecks().then(sendResponse, (error) => {
    console.warn("WebSentinel couldn't read its download checks:", error?.name);
    sendResponse({ type: "download-checks-error" });
  });
}

// Answers the popup's scan request: the active tab's observations, analysed
// and kept for the report.
async function answerScan(sendResponse) {
  let tab;
  let response;

  try {
    [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true
    });

    if (!tab?.id) {
      sendResponse({ type: "scan-error", message: NO_TAB_MESSAGE });
      return;
    }

    response = await chrome.tabs.sendMessage(tab.id, {
      type: "scan-page"
    });
  } catch (error) {
    // Expected on the browser's own pages, which have no content script,
    // and the popup says why. Logged as info: as an error it showed under
    // "Errors" on Brave's extension card, and Chrome's debugging guide says
    // warnings are recorded there too (decision 0027, F19).
    console.info("WebSentinel couldn't reach this page's content script:", error?.message);
    sendResponse({ type: "scan-error", message: UNREACHABLE_PAGE_MESSAGE });
    return;
  }

  if (!isScanReply(response)) {
    sendResponse({ type: "scan-error", message: UNREADABLE_SCAN_MESSAGE });
    return;
  }

  // Downloads placed on this page (decision 0012 §4a). The page's own
  // reply never carries any; a failure to read them costs only them.
  const downloads = await placedOnPage(tab.id, response.startedAt).catch((error) => {
    console.warn("WebSentinel couldn't read this page's download checks:", error?.name);
    return [];
  });

  let record;

  try {
    const findings = collectFindings({ ...response.observations, downloads });
    const risk = calculateRisk(findings);

    record = buildScanRecord({
      observations: response.observations,
      findings,
      risk,
      scannedAt: Date.now()
    });
  } catch (error) {
    console.error("Detection or risk scoring failed:", error);
    sendResponse({ type: "scan-error", message: ANALYSIS_FAILED_MESSAGE });
    return;
  }

  await recordActivity(tab, eventsForScan(record));
  const report = await keepReport(tab, record);
  sendResponse(summaryFor(tab, record, report));
}

// The per-site blocking switch (decision 0005 §2; blocking/site-switch.js).
// The site is the active tab's hostname, which the content script reads
// from location (unforgeable from the page, as noted in
// scanner/document-reads.js) and this worker validates. Private windows
// get no switch: a dynamic rule would keep the private site's hostname.
// Replies carry a reason code, and the popup words it:
//   { type: "blocking-state", host, blocking }
//   { type: "blocking-unavailable", reason: "no-tab" | "private-window" | "unreachable" }
//   { type: "blocking-error" }   (a declarativeNetRequest call failed)
async function blockingTarget() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });

  if (!tab?.id) {
    return { unavailable: "no-tab" };
  }
  if (tab.incognito) {
    return { unavailable: "private-window" };
  }

  let reply;
  try {
    reply = await chrome.tabs.sendMessage(tab.id, { type: "page-host" });
  } catch {
    return { unavailable: "unreachable" };
  }

  const host = reply?.type === "page-host" ? reply.host : null;
  if (!isSiteHost(host)) {
    return { unavailable: "unreachable" };
  }

  // When this page started (performance.timeOrigin, milliseconds since the
  // epoch), so the summary counts only this page's matches, not an earlier
  // page's in the same tab. A missing or odd value leaves it out, and the
  // summary says it couldn't count.
  const startedAt = Number.isFinite(reply.startedAt) && reply.startedAt > 0 ? reply.startedAt : null;
  return { host, tabId: tab.id, startedAt };
}

// The tabs this page opened that were closed as pop-ups, since it started:
// { total, byList }, or null when that can't be said.
async function closedTabsOnPage(target) {
  if (target.startedAt === null) {
    return null;
  }

  try {
    const key = popupClosuresKey(target.tabId);
    return countClosures((await chrome.storage.session.get(key))[key], target.startedAt);
  } catch (error) {
    console.warn("WebSentinel couldn't read this page's closed tabs:", error?.name);
    return null;
  }
}

// What the lists blocked on this page (blocking/summary.js), or why it
// can't be said: { counted: true, total, byList } or { counted: false }.
// getMatchedRules() needs "declarativeNetRequestFeedback", which isn't
// requested, or activeTab granted for the tab, which opening the popup is
// expected to give (decision 0005 §5). It's also limited to 20 calls in 10
// minutes, except calls "associated with a user gesture". Any refusal is
// reported as "couldn't count", never as zero.
async function blockedOnPage(target) {
  if (target.startedAt === null) {
    return { counted: false };
  }

  try {
    const [{ rulesMatchedInfo }, allowRules] = await Promise.all([
      chrome.declarativeNetRequest.getMatchedRules({ tabId: target.tabId, minTimeStamp: target.startedAt }),
      loadPackagedData(ALLOW_RULES_FILE)
    ]);
    return { counted: true, ...summarizeMatches(rulesMatchedInfo, allowRules) };
  } catch (error) {
    console.warn("WebSentinel couldn't count what was blocked on this page:", error?.message);
    return { counted: false };
  }
}

async function answerBlocking(message, sendResponse) {
  const target = await blockingTarget().catch(() => ({ unavailable: "unreachable" }));

  if (target.unavailable) {
    sendResponse({ type: "blocking-unavailable", reason: target.unavailable });
    return;
  }

  try {
    const rules = await chrome.declarativeNetRequest.getDynamicRules();
    let allowRule = findSiteAllowRule(rules, target.host);
    const switching = message.type === "set-blocking" && message.blocking === (allowRule !== null);

    if (switching) {
      if (allowRule) {
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [allowRule.id] });
        allowRule = null;
      } else {
        allowRule = siteAllowRule(nextRuleId(rules), target.host);
        await chrome.declarativeNetRequest.updateDynamicRules({ addRules: [allowRule] });
      }
    }

    if (message.type === "set-blocking") {
      await syncGenericHiding();
    }

    const blocking = allowRule === null;
    const reply = { type: "blocking-state", host: target.host, blocking };

    // A switch takes effect when a page loads, so the tab is reloaded, as
    // Brave Shields does (decided 2026-10-17; decision 0005 §2's build
    // notes). Only after the rule and the hiding stylesheets are both in
    // place, or the page could load under the old setting. Like any reload,
    // it loses anything typed and not yet sent, and a page reached by a form
    // asks to resubmit it. If it fails, the popup asks the person to reload.
    if (switching) {
      reply.reloaded = await chrome.tabs.reload(target.tabId).then(
        () => true,
        (error) => {
          console.warn("WebSentinel couldn't reload the page after the switch:", error?.message);
          return false;
        }
      );
    }

    // The summary is only asked for when the popup opens, and only while
    // blocking is on here: after a switch, the page hasn't reloaded yet.
    if (message.type === "blocking-state" && blocking) {
      reply.blocked = await blockedOnPage(target);
      reply.closedTabs = await closedTabsOnPage(target);
    }

    sendResponse(reply);
  } catch (error) {
    console.warn("WebSentinel couldn't read or change the blocking rules:", error?.message);
    sendResponse({ type: "blocking-error" });
  }
}

// Element hiding (decision 0006; blocking/hiding.js). The two generic
// stylesheets are registered content scripts that skip the switched-off
// sites and the lists' exception sites. Registrations persist ("The default
// is true"), so they are brought in line when the extension is installed
// or updated, when the browser starts, and after each switch.
const packagedData = {};

function loadPackagedData(file) {
  packagedData[file] ??= fetch(chrome.runtime.getURL(file))
    .then((response) => response.json())
    .catch((error) => {
      delete packagedData[file];
      throw error;
    });
  return packagedData[file];
}

async function syncGenericHiding() {
  try {
    const [dynamicRules, exceptionSites] = await Promise.all([
      chrome.declarativeNetRequest.getDynamicRules(),
      loadPackagedData(EXCEPTION_SITES_FILE)
    ]);
    const wanted = genericHidingScripts([...switchedOffHosts(dynamicRules), ...exceptionSites]);
    const registered = new Set(
      (await chrome.scripting.getRegisteredContentScripts({ ids: GENERIC_HIDING_STYLESHEETS.map(({ id }) => id) })).map(
        ({ id }) => id
      )
    );
    const toUpdate = wanted.filter(({ id }) => registered.has(id));
    const toRegister = wanted.filter(({ id }) => !registered.has(id));

    if (toUpdate.length > 0) await chrome.scripting.updateContentScripts(toUpdate);
    if (toRegister.length > 0) await chrome.scripting.registerContentScripts(toRegister);
  } catch (error) {
    console.warn("WebSentinel couldn't register its element-hiding stylesheets:", error?.message);
  }
}

// The toolbar badge shows Chrome's per-tab "action count" for the rules
// (decision 0005 §2). Chrome's reference doesn't say which rule actions
// increment it. Measured in Brave: the lists' blocks do, and so do the
// blocked-sites redirects (decision 0010 §7).
// The setting persists, but it's set again on each start in case it didn't
// take.
function showBlockedCountOnBadge() {
  chrome.declarativeNetRequest
    .setExtensionActionOptions({ displayActionCountAsBadgeText: true })
    .catch((error) => console.warn("WebSentinel couldn't turn on the blocked-count badge:", error?.message));
}

function onInstallOrStart() {
  showBlockedCountOnBadge();
  return Promise.all([syncGenericHiding(), startBlockedSites(true)]);
}

chrome.runtime.onInstalled.addListener(onInstallOrStart);
chrome.runtime.onStartup.addListener(onInstallOrStart);

// A page's site-specific hiding rules, inserted when its content script
// asks at document_start (content/hiding-request.js). The site is the
// sender's origin, which the browser fills in, not anything the page says.
// Top frame only, and nothing for a switched-off site. Inserted with the
// USER origin, so the page's own !important styles can't undo a hidden
// element. Nothing is kept, so private windows are treated like any other.
async function answerHiding(sender) {
  if (sender?.id !== chrome.runtime.id || !Number.isInteger(sender.tab?.id) || sender.frameId !== 0) {
    return;
  }

  let host;
  try {
    host = new URL(sender.origin).hostname;
  } catch {
    return;
  }
  if (!isSiteHost(host)) {
    return;
  }

  try {
    const [dynamicRules, sites] = await Promise.all([
      chrome.declarativeNetRequest.getDynamicRules(),
      loadPackagedData(SITE_SELECTORS_FILE)
    ]);
    if (isHostSwitchedOff(dynamicRules, host)) {
      return;
    }

    const selectors = siteSelectors(sites, host);
    if (selectors.length === 0) {
      return;
    }

    await chrome.scripting.insertCSS({
      target: { tabId: sender.tab.id, frameIds: [0] },
      css: hidingCss(selectors),
      origin: "USER"
    });
  } catch (error) {
    console.warn("WebSentinel couldn't insert this site's element-hiding rules:", error?.message);
  }
}

// Blocked sites (decision 0010; blocking/blocked-sites.js). The rules are
// derived from the list and its setting, every time, and kept equal to
// them:
//   - when the worker starts: the storage lock, then a sync if they differ;
//   - when the list or the setting changes, from any extension page
//     (storage.onChanged, at the top level, so a change wakes a stopped
//     worker; Lesson 10.15.1 §7);
//   - when the browser starts or the extension is installed or updated
//     (onInstallOrStart): a rewrite even if they look right. After an
//     unclean exit Chromium listed saved rules but didn't apply them until
//     they were written again (Lesson 10.15.3 §10).
// Syncs run one at a time, so two can't each write the other's stale
// answer. Only the reserved ids are touched: the per-site switch's rules
// are left alone.
let blockedSiteSyncs = Promise.resolve();

function syncBlockedSiteRules(force = false) {
  const run = blockedSiteSyncs.then(async () => {
    const { sites, action } = await readBlockedSites();
    const wanted = buildBlockedSiteRules({
      sites,
      action,
      warningPageUrl: chrome.runtime.getURL(WARNING_PAGE_PATH),
      extensionId: chrome.runtime.id
    });
    const installed = (await chrome.declarativeNetRequest.getDynamicRules()).filter((rule) => isBlockedSiteRuleId(rule.id));

    if (!rulesDiffer(installed, wanted) && (!force || wanted.length === 0)) {
      return false;
    }
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: installed.map((rule) => rule.id), addRules: wanted });
    return true;
  });
  blockedSiteSyncs = run.catch(() => {});
  return run;
}

function startBlockedSites(force) {
  return lockBlockedSitesStorage()
    .catch((error) => console.warn("WebSentinel couldn't lock its blocked-sites storage:", error?.message))
    .then(() => syncBlockedSiteRules(force === true))
    .catch((error) => console.warn("WebSentinel couldn't install its blocked-sites rules:", error?.message));
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (BLOCKED_SITES_KEY in changes || BLOCKED_SITE_ACTION_KEY in changes)) {
    syncBlockedSiteRules().catch((error) => console.warn("WebSentinel couldn't update its blocked-sites rules:", error?.message));
  }
});

startBlockedSites(false);

// Download checks (decision 0012): listeners now if the optional
// "downloads" permission is granted, and whenever it's granted later.
startDownloadChecks();

// The warning page's questions and buttons (decision 0010 §4). Answered
// only for the warning page's own top frame: the extension's id alone
// isn't enough, since a content script carries it too, and a framed
// warning page reports a non-zero frame (Lesson 10.15.3 §5). The page is
// compared by protocol, host and path, not by `origin`, which is opaque
// for chrome-extension: in some URL parsers. The blocked address is read
// from the page's own address in sender.url, which a web page can't set,
// and never kept.
//   { request: "open" }         -> { ok, state }
//   { request: "go-back" }      -> back one page, or a new tab page
//   { request: "open-once" }    -> ok only in the "warn" state; the page then
//                                  navigates, and the open-once rule lets it through
//   { request: "stop-blocking" }-> the site removed, the rules rewritten, then ok
const WARNING_PAGE = new URL(chrome.runtime.getURL(WARNING_PAGE_PATH));
const WARNING_REQUESTS = ["open", "go-back", "open-once", "stop-blocking"];

function warningSender(sender) {
  if (sender?.id !== chrome.runtime.id || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) || typeof sender.url !== "string") {
    return null;
  }

  let url;
  try {
    url = new URL(sender.url);
  } catch {
    return null;
  }
  if (url.protocol !== WARNING_PAGE.protocol || url.host !== WARNING_PAGE.host || url.pathname !== WARNING_PAGE.pathname) {
    return null;
  }
  return { tabId: sender.tab.id, address: url.hash.slice(1) };
}

async function leaveWarningPage(tabId) {
  try {
    await chrome.tabs.goBack(tabId);
  } catch {
    // Nothing to go back to: a tab opened straight onto the warning page.
    await chrome.tabs.update(tabId, { url: "chrome://newtab/" });
  }
}

async function answerWarningRequest(request, sender) {
  const page = warningSender(sender);
  if (page === null) {
    return { ok: false, reason: "sender" };
  }

  const { state, site } = blockedAddressState(page.address, await readBlockedSites());

  if (request === "open") {
    return { ok: true, state };
  }
  if (request === "go-back") {
    await leaveWarningPage(page.tabId);
    return { ok: true };
  }
  // Both are offered only with a warning. With "stop it" there is no
  // open-once rule either, so the page's navigation would be stopped again.
  if (state !== "warn") {
    return { ok: false, reason: "state" };
  }
  if (request === "open-once") {
    return { ok: true };
  }
  // stop-blocking: the page navigates as soon as it hears back, so the
  // rules must have changed first.
  await removeBlockedSite(site);
  await syncBlockedSiteRules();
  return { ok: true };
}

function answerWarning(message, sender, sendResponse) {
  if (!WARNING_REQUESTS.includes(message.request)) {
    return false;
  }

  answerWarningRequest(message.request, sender)
    .then(sendResponse)
    .catch((error) => {
      console.warn("WebSentinel couldn't answer the warning page:", error?.message);
      sendResponse({ ok: false, reason: "error" });
    });
  return true;
}

// Inspect Mode's analysis of one selected element (decision 0007 §4). The
// content script sends its observations, in the page scan's shapes; this
// runs the page scan's own rule lists on them (collectFindings), so the two
// can't disagree about an element, and replies with the findings. Nothing
// is stored.
//
// Accepted only from this extension's content script in a tab's top frame.
// A compromised page could send made-up observations; it would only get
// findings about them, in its own tab's panel. The reply is checked as scan
// replies are, and each list holds at most what one element can give.
function isInspectionReport(observation) {
  const isObjectList = (value, max) => Array.isArray(value) && value.length <= max && value.every(isObject);

  return (
    isObject(observation) &&
    isObject(observation.page) &&
    isObject(observation.viewport) &&
    (observation.destination === null || isObject(observation.destination)) &&
    isObjectList(observation.links, 1) &&
    isObjectList(observation.forms, 1) &&
    isObjectList(observation.overlays, 1) &&
    isObjectList(observation.hitTests, Infinity) &&
    isObjectList(observation.iframes, 1) &&
    isObjectList(observation.allowControls, 1) &&
    (observation.element === undefined || isObject(observation.element))
  );
}

function answerInspection(message, sender, sendResponse) {
  if (sender?.id !== chrome.runtime.id || !Number.isInteger(sender.tab?.id) || sender.frameId !== 0) {
    return false;
  }

  if (!isInspectionReport(message.observation)) {
    sendResponse({ type: "inspect-error" });
    return false;
  }

  try {
    const { page, viewport, links, forms, overlays, hitTests, iframes, allowControls, notificationPermission } = message.observation;
    const findings = collectFindings({
      page,
      viewport,
      links,
      forms,
      overlays,
      hitTests,
      iframes,
      allowControls,
      notificationPermission
    });
    // What kind of file the destination's path names, in words, from the
    // download rule's table, so the panel mentions only real file types and
    // not page addresses ending in .php or .html (decision 0008 §5).
    const fileKind = describeFileKind(message.observation.destination?.pathExtension);
    sendResponse({ type: "inspect-result", findings, fileKind });
    recordActivity(sender.tab, eventsForInspection(message.observation.element, { links }, findings));
  } catch (error) {
    console.error("Inspect Mode's analysis failed:", error);
    sendResponse({ type: "inspect-error" });
  }
  return false;
}

// Inspect Mode's panel, in the browser's side panel (decision 0026): an
// extension page beside the page, for the inspected tab only. Its address
// carries the tab's id, so the page knows which tab to ask for results.
// The manifest names no default side panel, so WebSentinel is in the side
// panel only for a tab being inspected.
const INSPECT_PANEL_PATH = "inspect/side-panel.html";
const INSPECT_PANEL_PAGE = new URL(chrome.runtime.getURL(INSPECT_PANEL_PATH));

// Closes a tab's panel by switching it off for that tab. Measured in Brave
// (decision 0026 §2): that closes it at once, and close() alone left it
// mid-animation. Already off, or a tab that's gone, is fine.
async function closeInspectPanel(tabId) {
  try {
    await chrome.sidePanel.setOptions({ tabId, enabled: false });
  } catch {
    // The tab is gone.
  }
}

// Inspect Mode on or off in the active tab's top frame (decision 0007).
// When it's on, the tab's side panel is set to WebSentinel's panel, and the
// popup opens it: open() is refused outside the person's press, and the
// worker's own waits lose the press (decision 0026 §2). When it's off, the
// panel is closed.
//   { type: "inspect-state", active: true, tabId }
//   { type: "inspect-state", active: false }
//   { type: "inspect-unavailable" }     (no tab, or no content script there)
//   { type: "inspect-panel-failed" }    (the panel couldn't be set; Inspect
//                                        Mode is stopped again)
async function answerInspectToggle(sendResponse) {
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id) {
      sendResponse({ type: "inspect-unavailable" });
      return;
    }

    const reply = await chrome.tabs.sendMessage(tab.id, { type: "inspect-toggle" }, { frameId: 0 });
    if (reply?.type !== "inspect-state" || typeof reply.active !== "boolean") {
      sendResponse({ type: "inspect-unavailable" });
      return;
    }
    if (!reply.active) {
      await closeInspectPanel(tab.id);
      sendResponse({ type: "inspect-state", active: false });
      return;
    }
  } catch {
    sendResponse({ type: "inspect-unavailable" });
    return;
  }

  try {
    await chrome.sidePanel.setOptions({ tabId: tab.id, path: `${INSPECT_PANEL_PATH}?tab=${tab.id}`, enabled: true });
    sendResponse({ type: "inspect-state", active: true, tabId: tab.id });
  } catch (error) {
    console.warn("WebSentinel couldn't set the inspection panel:", error?.message);
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "inspect-stop" }, { frameId: 0 });
    } catch {
      // The page is gone.
    }
    sendResponse({ type: "inspect-panel-failed" });
  }
}

// The panel page itself, by scheme, host and path (as the popup is), and
// the tab its address names. Null for anything else.
function inspectPanelTab(sender) {
  if (sender?.id !== chrome.runtime.id || sender.tab !== undefined || typeof sender.url !== "string") {
    return null;
  }
  try {
    const url = new URL(sender.url);
    if (url.protocol !== INSPECT_PANEL_PAGE.protocol || url.host !== INSPECT_PANEL_PAGE.host || url.pathname !== INSPECT_PANEL_PAGE.pathname) {
      return null;
    }
    // Digits only: Number() would read a missing or empty value as tab 0.
    const tabParam = url.searchParams.get("tab") ?? "";
    const tabId = /^\d+$/.test(tabParam) ? Number(tabParam) : null;
    return Number.isSafeInteger(tabId) ? tabId : null;
  } catch {
    return null;
  }
}

// The person closed the panel with the browser's own button: Inspect Mode
// stops in its tab (decision 0026 §4b). Also fired when WebSentinel closes
// it, where the tab's Inspect Mode is already off.
chrome.sidePanel?.onClosed?.addListener((info) => {
  if (!Number.isInteger(info?.tabId) || typeof info.path !== "string" || !info.path.replace(/^\//, "").startsWith(INSPECT_PANEL_PATH)) {
    return;
  }
  chrome.tabs.sendMessage(info.tabId, { type: "inspect-stop" }, { frameId: 0 }).catch(() => {});
  closeInspectPanel(info.tabId);
});

// Every message this worker answers comes from the popup (isFromPopup),
// except three from the content script, one from the warning page and one
// from Inspect Mode's panel page, each checked where it's answered: a
// page's request for its hiding rules (answerHiding), Inspect Mode's
// observations of a selected element (answerInspection), Inspect Mode
// stopping in a tab (inspect-stopped), the warning page's buttons
// (answerWarning), and the panel page losing its page (inspectPanelTab).
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return;
  }

  if (message.type === "hiding-request") {
    answerHiding(sender);
    return;
  }

  if (message.type === "inspect-element") {
    answerInspection(message, sender, sendResponse);
    return;
  }

  // Inspect Mode stopped in a tab's top frame (Esc, the panel's button, the
  // page left), or its panel page lost the page: the tab's panel is closed
  // (decision 0026). Neither carries anything but its sender.
  if (message.type === "inspect-stopped") {
    if (sender?.id === chrome.runtime.id && sender.frameId === 0 && Number.isInteger(sender.tab?.id)) {
      closeInspectPanel(sender.tab.id);
    }
    return;
  }
  if (message.type === "inspect-panel-closed") {
    const tabId = inspectPanelTab(sender);
    if (tabId !== null) {
      closeInspectPanel(tabId);
    }
    return;
  }

  if (message.type === "blocked-site-warning") {
    return answerWarning(message, sender, sendResponse);
  }

  // The dashboard's two requests (decision 0013 §5): its download checks, as
  // the popup gets them, and clearing the activity record, inside the
  // store's queue.
  if (isFromDashboard(sender) && message.type === "download-checks") {
    answerDownloadChecksTo(sendResponse);
    return true;
  }
  if (message.type === "clear-activity") {
    if (!isFromDashboard(sender)) {
      return;
    }
    clearAllActivity().then(
      (cleared) => sendResponse({ type: "activity-cleared", cleared }),
      (error) => {
        console.warn("WebSentinel couldn't clear the activity record:", error?.name);
        sendResponse({ type: "activity-clear-error" });
      }
    );
    return true;
  }

  if (!isFromPopup(sender)) {
    return;
  }

  if (message.type === "scan-page") {
    answerScan(sendResponse);
    return true; // keep the message channel open for the async response
  }

  if (message.type === "inspect-toggle") {
    answerInspectToggle(sendResponse);
    return true;
  }

  if (message.type === "download-checks") {
    answerDownloadChecksTo(sendResponse);
    return true;
  }

  if (
    message.type === "blocking-state" ||
    (message.type === "set-blocking" && typeof message.blocking === "boolean")
  ) {
    answerBlocking(message, sendResponse);
    return true;
  }
});

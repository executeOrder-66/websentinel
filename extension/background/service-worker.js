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
// No "tabs" permission needed here: only tab.id, tab.incognito and
// tab.openerTabId are read, and they are available without it (the
// permission gates url, pendingUrl, title and favIconUrl -- we don't use
// them). declarativeNetRequest (the per-site blocking switch) and scripting
// (element hiding) need their own permissions, in manifest.json and the
// ledger.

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
// analysis relies on: the seven observation lists are arrays of objects, and
// page, viewport and elementCount are present. The rules themselves read every field
// defensively.
const OBSERVATION_LISTS = ["links", "buttons", "forms", "iframes", "overlays", "hitTests", "newTabs"];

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
});

// New-tab observation (decision 0004): when a tab is opened from another,
// tell the opener's top frame, whose observer (scanner/new-tab-observer.js)
// logs its last press. Chrome's tabs reference on openerTabId: "This
// property is only present if the opener tab still exists." Needs no
// permission, for the same reason as onRemoved.
//
// Reads openerTabId and incognito and nothing else. Because the content
// scripts match <all_urls>, this extension holds host permissions, and
// Chrome's tabs reference says those "allow an extension to read and query
// a matching tab's four sensitive tabs.Tab properties" -- so `tab` here
// may carry the new tab's url or pendingUrl. Reading them would mean
// watching the address of every tab the person opens (hard boundary #3).
//
// Private tabs are skipped, as their reports are. A failed message (no
// observer in the opener, as on the browser's own pages, or the opener
// gone) means nothing is logged, which is all it can mean.
chrome.tabs.onCreated.addListener((tab) => {
  const { openerTabId, incognito } = tab;

  if (!Number.isInteger(openerTabId) || openerTabId < 0 || incognito !== false) {
    return;
  }

  chrome.tabs
    .sendMessage(openerTabId, { type: "tab-opened-from-here" }, { frameId: 0 })
    .catch(() => {});
});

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
    console.error("Failed to contact content script:", error);
    sendResponse({ type: "scan-error", message: UNREACHABLE_PAGE_MESSAGE });
    return;
  }

  if (!isScanReply(response)) {
    sendResponse({ type: "scan-error", message: UNREADABLE_SCAN_MESSAGE });
    return;
  }

  let record;

  try {
    const findings = collectFindings(response.observations);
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
      loadHidingData(ALLOW_RULES_FILE)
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
const hidingData = {};

function loadHidingData(file) {
  hidingData[file] ??= fetch(chrome.runtime.getURL(file))
    .then((response) => response.json())
    .catch((error) => {
      delete hidingData[file];
      throw error;
    });
  return hidingData[file];
}

async function syncGenericHiding() {
  try {
    const [dynamicRules, exceptionSites] = await Promise.all([
      chrome.declarativeNetRequest.getDynamicRules(),
      loadHidingData(EXCEPTION_SITES_FILE)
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
// increment it, so that is measured in Brave before the badge is relied on.
// The setting persists, but it's set again on each start in case it didn't
// take.
function showBlockedCountOnBadge() {
  chrome.declarativeNetRequest
    .setExtensionActionOptions({ displayActionCountAsBadgeText: true })
    .catch((error) => console.warn("WebSentinel couldn't turn on the blocked-count badge:", error?.message));
}

function onInstallOrStart() {
  showBlockedCountOnBadge();
  return syncGenericHiding();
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
      loadHidingData(SITE_SELECTORS_FILE)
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
    isObject(observation.profile) &&
    (observation.destination === null || isObject(observation.destination)) &&
    isObjectList(observation.links, 1) &&
    isObjectList(observation.forms, 1) &&
    isObjectList(observation.overlays, 1) &&
    isObjectList(observation.hitTests, Infinity)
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
    const { page, viewport, links, forms, overlays, hitTests } = message.observation;
    const findings = collectFindings({ page, viewport, links, forms, overlays, hitTests });
    // What kind of file the destination's path names, in words, from the
    // download rule's table, so the panel mentions only real file types and
    // not page addresses ending in .php or .html (decision 0008 §5).
    const fileKind = describeFileKind(message.observation.destination?.pathExtension);
    sendResponse({ type: "inspect-result", findings, fileKind });
  } catch (error) {
    console.error("Inspect Mode's analysis failed:", error);
    sendResponse({ type: "inspect-error" });
  }
  return false;
}

// Inspect Mode on or off in the active tab's top frame (decision 0007). The
// popup closes when it's on, so the person can press on the page.
//   { type: "inspect-state", active }
//   { type: "inspect-unavailable" }   (no tab, or no content script there)
async function answerInspectToggle(sendResponse) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id) {
      sendResponse({ type: "inspect-unavailable" });
      return;
    }

    const reply = await chrome.tabs.sendMessage(tab.id, { type: "inspect-toggle" }, { frameId: 0 });
    sendResponse(
      reply?.type === "inspect-state" && typeof reply.active === "boolean"
        ? { type: "inspect-state", active: reply.active }
        : { type: "inspect-unavailable" }
    );
  } catch {
    sendResponse({ type: "inspect-unavailable" });
  }
}

// Every message this worker answers comes from the popup (isFromPopup),
// except two from the content script, each checked where it's answered: a
// page's request for its hiding rules (answerHiding) and Inspect Mode's
// observations of a selected element (answerInspection).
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

  if (
    message.type === "blocking-state" ||
    (message.type === "set-blocking" && typeof message.blocking === "boolean")
  ) {
    answerBlocking(message, sendResponse);
    return true;
  }
});

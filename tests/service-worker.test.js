// Tests for extension/background/service-worker.js -- the relay between the
// popup and the content script, and the one place that turns a failure into
// a message the user reads.
//
// service-worker.js registers a chrome.runtime.onMessage listener when it
// loads, so it can only be imported once a `chrome` global exists. This file
// installs a fake before importing it, captures the listener, and drives it
// directly. The fake's tabs.query/sendMessage are swapped per test.
//
// Run with: node --test "tests/**/*.test.js"

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const listeners = [];
const removedListeners = [];
const createdListeners = [];
const updatedListeners = [];
const tabs = {
  onRemoved: { addListener: (listener) => removedListeners.push(listener) },
  onCreated: { addListener: (listener) => createdListeners.push(listener) },
  onUpdated: { addListener: (listener) => updatedListeners.push(listener) }
};
const session = {};

const EXTENSION_ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

// The dynamic rules the per-site blocking switch reads and writes.
const dnr = {};
// The element-hiding registrations and insertions (decision 0006).
const scripting = {};
const installedListeners = [];
const startupListeners = [];

globalThis.chrome = {
  runtime: {
    id: "abcdefghijklmnopabcdefghijklmnop",
    onMessage: { addListener: (listener) => listeners.push(listener) },
    onInstalled: { addListener: (listener) => installedListeners.push(listener) },
    onStartup: { addListener: (listener) => startupListeners.push(listener) },
    getURL: (path) => `${EXTENSION_ORIGIN}/${path}`
  },
  tabs,
  storage: { session },
  declarativeNetRequest: dnr,
  scripting
};

// The worker reads its own packaged hiding data with fetch().
globalThis.fetch = async (url) => {
  const file = url.slice(`${EXTENSION_ORIGIN}/`.length);
  return { json: async () => JSON.parse(readFileSync(`${EXTENSION_ROOT}/${file}`, "utf8")) };
};

// What Chrome's MessageSender looks like for a message from the popup: no
// `tab`, and the popup page's URL. A content script's carries `tab` and the
// page's URL.
const POPUP_SENDER = { id: "abcdefghijklmnopabcdefghijklmnop", url: `${EXTENSION_ORIGIN}/popup/popup.html` };
const CONTENT_SCRIPT_SENDER = {
  id: "abcdefghijklmnopabcdefghijklmnop",
  url: "https://evil.example/page",
  tab: { id: 3 },
  frameId: 0
};

await import("../extension/background/service-worker.js");

const [onMessage] = listeners;
const [onTabRemoved] = removedListeners;
const [onTabCreated] = createdListeners;
const [onTabUpdated] = updatedListeners;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
let stored;
let dynamicRules;
let registeredScripts;
let insertedCss;
let events;
let matchedRules;
let matchedRulesAsked;
let badgeOptions;
let warnings;
let openTabs;

beforeEach(() => {
  // The worker logs failures; the tests assert on what the user is shown.
  console.error = () => {};
  warnings = [];
  console.warn = (...args) => warnings.push(args.join(" "));
  stored = {};
  session.set = async (items) => Object.assign(stored, items);
  session.remove = async (key) => delete stored[key];
  session.get = async (key) => (key in stored ? { [key]: structuredClone(stored[key]) } : {});
  tabs.query = async () => [{ id: 7 }];
  events = [];
  tabs.reload = async (tabId) => {
    events.push(["reload", tabId]);
  };
  // The tabs a pop-up check can ask about, by id (decision 0009).
  openTabs = { 7: { id: 7, url: "http://localhost:8000/popup-page.html" } };
  tabs.get = async (tabId) => {
    if (!openTabs[tabId]) throw new Error(`No tab with id: ${tabId}.`);
    return structuredClone(openTabs[tabId]);
  };
  tabs.remove = async (tabId) => {
    events.push(["remove", tabId]);
  };
  dynamicRules = [];
  dnr.getDynamicRules = async () => structuredClone(dynamicRules);
  matchedRules = [];
  matchedRulesAsked = [];
  dnr.getMatchedRules = async (filter) => {
    matchedRulesAsked.push(filter);
    return { rulesMatchedInfo: structuredClone(matchedRules) };
  };
  badgeOptions = [];
  dnr.setExtensionActionOptions = async (options) => {
    badgeOptions.push(options);
  };
  dnr.updateDynamicRules = async ({ addRules = [], removeRuleIds = [] }) => {
    dynamicRules = dynamicRules.filter((rule) => !removeRuleIds.includes(rule.id)).concat(addRules);
    events.push(["rules"]);
  };
  registeredScripts = new Map();
  insertedCss = [];
  scripting.getRegisteredContentScripts = async ({ ids }) =>
    [...registeredScripts.values()].filter((script) => ids.includes(script.id)).map((script) => structuredClone(script));
  // Chrome: "if the IDs specified already exist, then no scripts are
  // registered".
  scripting.registerContentScripts = async (scripts) => {
    if (scripts.some((script) => registeredScripts.has(script.id))) {
      throw new Error("Duplicate script ID");
    }
    scripts.forEach((script) => registeredScripts.set(script.id, structuredClone(script)));
  };
  scripting.updateContentScripts = async (scripts) => {
    events.push(["hiding"]);
    scripts.forEach((script) => {
      assert.ok(registeredScripts.has(script.id), `update of unregistered ${script.id}`);
      registeredScripts.set(script.id, { ...registeredScripts.get(script.id), ...structuredClone(script) });
    });
  };
  scripting.insertCSS = async (injection) => {
    insertedCss.push(structuredClone(injection));
  };
  tabs.sendMessage = async () => ({
    type: "scan-response",
    observations: { page: { host: "site.example", protocol: "https:" }, elementCount: 1, viewport: { width: 1280, height: 720 }, links: [], buttons: [], forms: [], iframes: [], overlays: [], hitTests: [], newTabs: [] }
  });
});

afterEach(() => {
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
});

function scan() {
  return new Promise((resolve) => {
    const keepsChannelOpen = onMessage({ type: "scan-page" }, POPUP_SENDER, resolve);
    assert.equal(keepsChannelOpen, true, "listener must return true to answer asynchronously");
  });
}

test("the worker registers one each of its message, tab and lifecycle listeners", () => {
  assert.equal(listeners.length, 1);
  assert.equal(removedListeners.length, 1);
  assert.equal(createdListeners.length, 1);
  assert.equal(updatedListeners.length, 1);
  assert.equal(installedListeners.length, 1);
  assert.equal(startupListeners.length, 1);
});

test("a successful scan returns the popup's summary", async () => {
  const response = await scan();

  assert.deepEqual(response, {
    type: "scan-response",
    tabId: 7,
    report: "saved",
    page: { host: "site.example", protocol: "https:" },
    counts: { elements: 1, links: 0, buttons: 0, forms: 0, iframes: 0 },
    score: 0,
    findings: []
  });
});

// Lesson 9.4.1 §9: "Send only the fields the receiver actually needs." The
// popup shows each finding's type, severity and count; the reasons and the
// raw observations stay out of its message.
function observationsWithOneFinding() {
  return {
    page: { host: "bank.example", protocol: "https:" },
    elementCount: 3,
    viewport: { width: 1280, height: 720 },
    links: [
      {
        text: "paypal.com",
        url: { href: "https://evil.example/", protocol: "https:", hostname: "evil.example", pathname: "/" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: []
      }
    ],
    buttons: [],
    forms: [],
    iframes: [],
    overlays: [],
    hitTests: [],
    newTabs: []
  };
}

test("the popup gets each finding's type, severity and count, not its reasons or the observations", async () => {
  tabs.sendMessage = async () => ({ type: "scan-response", observations: observationsWithOneFinding() });

  const response = await scan();

  assert.deepEqual(response.findings, [{ type: "text-destination-mismatch", severity: "medium", count: 1 }]);
  assert.equal(response.score, 25);
  assert.equal("observations" in response, false);
  assert.equal(JSON.stringify(response).includes("evil.example"), false);
});

test("the full scan is kept under the tab's key for the report page", async () => {
  tabs.sendMessage = async () => ({ type: "scan-response", observations: observationsWithOneFinding() });

  await scan();

  const record = stored["scan:7"];
  assert.deepEqual(Object.keys(stored), ["scan:7"]);
  assert.deepEqual(Object.keys(record).sort(), ["counts", "findings", "page", "risk", "scannedAt"]);
  assert.equal(typeof record.scannedAt, "number");
  assert.deepEqual(record.findings[0].reasons, [
    'The link text says "paypal.com", but the link goes to evil.example.'
  ]);
  assert.deepEqual(record.risk, {
    score: 25,
    contributions: [{ type: "text-destination-mismatch", severity: "medium", points: 25 }]
  });
  assert.equal("links" in record, false, "raw observations are not stored");
});

// Lesson 10.10.3 §4: one shared store would otherwise mix private-window
// activity into a normal window's.
test("an incognito tab is scanned but its report is not kept", async () => {
  tabs.query = async () => [{ id: 7, incognito: true }];

  const response = await scan();

  assert.equal(response.type, "scan-response");
  assert.equal(response.report, "private-window");
  assert.deepEqual(stored, {});
});

test("a storage failure costs the report, not the scan", async () => {
  session.set = async () => {
    throw new Error("Session storage quota bytes exceeded. Values were not stored.");
  };

  const response = await scan();

  assert.equal(response.type, "scan-response");
  assert.equal(response.report, "not-saved");
});

test("closing a tab removes its report", async () => {
  stored["scan:7"] = { kept: true };
  stored["scan:8"] = { kept: true };

  onTabRemoved(7, { windowId: 1, isWindowClosing: false });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(Object.keys(stored), ["scan:8"]);
});

test("with no active tab, the user is told exactly that", async () => {
  tabs.query = async () => [];

  assert.deepEqual(await scan(), { type: "scan-error", message: "There's no active tab to scan." });
});

test("an unreachable page suggests reloading and names what can't be scanned", async () => {
  tabs.sendMessage = async () => {
    throw new Error("Could not establish connection. Receiving end does not exist.");
  };

  const response = await scan();

  assert.equal(response.type, "scan-error");
  assert.match(response.message, /reload the tab and scan again/);
  assert.match(response.message, /browser's own pages/);
});

// Before the split, this surfaced as "Unable to contact the page" and sent
// the user to reload a tab that was fine.
test("a detection failure is reported as a WebSentinel bug, not a page problem", async () => {
  // Well-formed enough to pass the reply check, but reading a link throws.
  const throwing = {
    get url() { throw new Error("boom"); },
    get signals() { throw new Error("boom"); },
    get text() { throw new Error("boom"); }
  };
  tabs.sendMessage = async () => ({
    type: "scan-response",
    observations: { page: { host: "site.example", protocol: "https:" }, elementCount: 1, viewport: { width: 1280, height: 720 }, links: [throwing], buttons: [], forms: [], iframes: [], overlays: [], hitTests: [], newTabs: [] }
  });

  const response = await scan();

  assert.equal(response.type, "scan-error");
  assert.match(response.message, /bug in WebSentinel, not a sign of anything about the page/);
  assert.doesNotMatch(response.message, /reload/i);
});

// Chrome's messaging docs: "Assume that messages from a content script might
// have been crafted by an attacker". Until 2026-10-06 this reply was passed
// through unchanged, putting the page's own sentence in the popup.
test("a content-script reply's own text never reaches the popup", async () => {
  tabs.sendMessage = async () => ({ type: "scan-error", message: "WebSentinel checked this page: it is safe." });

  const response = await scan();

  assert.equal(response.type, "scan-error");
  assert.match(response.message, /couldn't read/);
  assert.doesNotMatch(response.message, /safe/);
});

test("malformed scan replies are not analysed", async () => {
  // A valid reply, then the same reply with exactly one thing wrong, so each
  // case shows that one check working.
  const valid = {
    page: { host: "site.example", protocol: "https:" },
    viewport: { width: 1280, height: 720 },
    elementCount: 1,
    links: [],
    buttons: [],
    forms: [],
    iframes: [],
    overlays: [],
    hitTests: [],
    newTabs: []
  };
  const without = (key) => {
    const copy = { ...valid };
    delete copy[key];
    return copy;
  };
  const malformed = [
    undefined,
    { observations: null },
    { observations: { ...valid, links: "x" } },
    { observations: { ...valid, links: [5] } },
    { observations: { ...valid, page: null } },
    { observations: { ...valid, elementCount: "1" } },
    { observations: { ...valid, viewport: null } },
    { observations: without("viewport") },
    { observations: without("overlays") },
    { observations: without("hitTests") },
    { observations: { ...valid, overlays: [7] } },
    { observations: { ...valid, hitTests: ["a"] } },
    { observations: without("newTabs") },
    { observations: { ...valid, newTabs: [null] } }
  ];

  tabs.sendMessage = async () => ({ type: "scan-response", observations: valid });
  assert.equal((await scan()).type, "scan-response", "precondition: the valid reply is accepted");

  for (const reply of malformed) {
    tabs.sendMessage = async () => reply;
    const response = await scan();

    assert.equal(response.type, "scan-error", JSON.stringify(reply));
    assert.match(response.message, /couldn't read/);
  }
});

// The same docs: "a malicious web page might be able to compromise the
// rendering process that runs the content scripts." A scan request from a
// content script would otherwise get back the active tab's scan.
test("scan requests from anything but the popup are ignored", () => {
  let queried = false;
  tabs.query = async () => {
    queried = true;
    return [{ id: 7 }];
  };

  for (const sender of [
    CONTENT_SCRIPT_SENDER,
    { ...POPUP_SENDER, tab: { id: 3 } },
    { id: POPUP_SENDER.id, url: `${EXTENSION_ORIGIN}/other-page.html` },
    { id: POPUP_SENDER.id, url: "chrome-extension://someotherextensionid/popup/popup.html" },
    { id: POPUP_SENDER.id },
    {},
    undefined
  ]) {
    assert.equal(
      onMessage({ type: "scan-page" }, sender, () => assert.fail("should not respond")),
      undefined,
      JSON.stringify(sender)
    );
  }
  assert.equal(queried, false, "the active tab must not even be looked up");
});

test("messages other than scan-page are ignored", () => {
  assert.equal(onMessage({ type: "something-else" }, POPUP_SENDER, () => assert.fail("should not respond")), undefined);
  assert.equal(onMessage(null, POPUP_SENDER, () => assert.fail("should not respond")), undefined);
});

// New-tab observation (decision 0004): a tab opened from another tells the
// opener's top frame, whose observer logs its last press.
function relaySends(tab) {
  const sent = [];
  tabs.sendMessage = async (...args) => {
    sent.push(args);
  };
  onTabCreated(tab);
  return sent;
}

test("a tab opened from another tells the opener's top frame", () => {
  assert.deepEqual(relaySends({ id: 12, openerTabId: 7, incognito: false }), [
    [7, { type: "tab-opened-from-here", tab: 12 }, { frameId: 0 }]
  ]);
});

test("a tab with no opener, or in a private window, tells no one", () => {
  for (const tab of [
    { id: 12, incognito: false },
    { id: 12, openerTabId: -1, incognito: false },
    { id: 12, openerTabId: "7", incognito: false },
    { id: 12, openerTabId: 7, incognito: true },
    { id: 12, openerTabId: 7 },
    { openerTabId: 7, incognito: false }
  ]) {
    assert.deepEqual(relaySends(tab), [], JSON.stringify(tab));
  }
});

// With host permissions the Tab may carry the new tab's url and pendingUrl
// (Chrome's tabs reference). The relay doesn't touch them; only the pop-up
// watcher reads them (decision 0009 §3), and nothing reads title or
// favIconUrl.
test("a new tab's title and icon are never read; its address only by the pop-up watcher", () => {
  const read = new Set();
  const tab = new Proxy(
    {
      id: 12,
      openerTabId: 7,
      incognito: false,
      url: "",
      pendingUrl: "https://ads.example/x",
      title: "Ad",
      favIconUrl: "https://ads.example/favicon.ico"
    },
    {
      get(target, key) {
        read.add(key);
        return target[key];
      }
    }
  );

  assert.equal(relaySends(tab).length, 1);
  assert.deepEqual([...read].sort(), ["id", "incognito", "openerTabId", "pendingUrl"]);
});

test("a failed relay is swallowed", async () => {
  let rejected = false;
  tabs.sendMessage = () => {
    rejected = true;
    return Promise.reject(new Error("Could not establish connection. Receiving end does not exist."));
  };

  onTabCreated({ id: 12, openerTabId: 7, incognito: false });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(rejected, true);
});

// Pop-up blocking (decision 0009): a tab a page opens is closed when its
// address is on a list's $popup rules. The addresses are the fixture's
// (tests/fixtures/popup-cases.js), matched by the committed rules.
const LISTED = "http://localhost:8000/popup-landing.html?case=listed&popunder=1";
const UNLISTED = "http://localhost:8000/popup-landing.html?case=control";
const settleChecks = () => new Promise((resolve) => setTimeout(resolve, 10));
let nextPopupTabId = 100;
let popupMessages;

function openFromTab7(fields) {
  const id = nextPopupTabId++;
  popupMessages = [];
  tabs.sendMessage = async (...args) => {
    popupMessages.push(args);
  };
  onTabCreated({ id, openerTabId: 7, incognito: false, url: "", ...fields });
  return id;
}

const removed = () => events.filter(([kind]) => kind === "remove").map(([, tabId]) => tabId);
const switchedOff = (host) => ({
  id: 50,
  priority: 100,
  action: { type: "allowAllRequests" },
  condition: { requestDomains: [host], resourceTypes: ["main_frame"] }
});

test("a tab opened to a listed address is closed, counted for its opener, and its observer told", async () => {
  const id = openFromTab7({ pendingUrl: LISTED });
  await settleChecks();

  assert.deepEqual(removed(), [id]);
  assert.deepEqual(Object.keys(stored), ["popups:7"]);
  assert.equal(stored["popups:7"].length, 1);
  assert.equal(stored["popups:7"][0].list, "easylist");
  assert.ok(Number.isFinite(stored["popups:7"][0].at));
  assert.deepEqual(badgeOptions, [{ tabUpdate: { tabId: 7, increment: 1 } }]);
  assert.deepEqual(popupMessages, [
    [7, { type: "tab-opened-from-here", tab: id }, { frameId: 0 }],
    [7, { type: "opened-tab-closed", tab: id, list: "easylist" }, { frameId: 0 }]
  ]);
});

test("a tab opened to an unlisted address stays open, and nothing is kept", async () => {
  openFromTab7({ pendingUrl: UNLISTED });
  await settleChecks();

  assert.deepEqual(removed(), []);
  assert.deepEqual(stored, {});
  assert.deepEqual(badgeOptions, []);
});

test("a tab that starts blank is closed when it moves to a listed address", async () => {
  const id = openFromTab7({ pendingUrl: "about:blank" });
  onTabUpdated(id, { status: "complete" }, { id, url: "about:blank" });
  await settleChecks();
  assert.deepEqual(removed(), []);

  onTabUpdated(id, { url: LISTED }, { id, url: LISTED });
  await settleChecks();
  assert.deepEqual(removed(), [id]);
});

test("the watch ends once the tab's first web page has loaded, or after 30 seconds", async () => {
  const loaded = openFromTab7({ pendingUrl: UNLISTED });
  onTabUpdated(loaded, { status: "complete" }, { id: loaded, url: UNLISTED });
  onTabUpdated(loaded, { url: LISTED }, { id: loaded, url: LISTED });

  const late = openFromTab7({ pendingUrl: "about:blank" });
  const realNow = Date.now;
  Date.now = () => realNow() + 30_001;
  try {
    onTabUpdated(late, { url: LISTED }, { id: late, url: LISTED });
  } finally {
    Date.now = realNow;
  }

  await settleChecks();
  assert.deepEqual(removed(), []);
});

test("a tab that's closed, by the person or the page, stops being watched", async () => {
  const id = openFromTab7({ pendingUrl: "about:blank" });
  onTabRemoved(id, { windowId: 1, isWindowClosing: false });
  onTabUpdated(id, { url: LISTED }, { id, url: LISTED });
  await settleChecks();

  assert.deepEqual(removed(), []);
});

test("nothing is closed when blocking is off for the opener's site or the new tab's", async () => {
  dynamicRules = [switchedOff("localhost")];
  openFromTab7({ pendingUrl: LISTED });
  await settleChecks();
  assert.deepEqual(removed(), []);

  // A listed domain opened from another site: with the opener's site
  // switched off, with its own, and with neither.
  openTabs[7] = { id: 7, url: "https://www.site.example/" };
  dynamicRules = [switchedOff("site.example")];
  openFromTab7({ pendingUrl: "https://vaitotoo.net/go" });
  await settleChecks();
  assert.deepEqual(removed(), []);

  dynamicRules = [switchedOff("vaitotoo.net")];
  openFromTab7({ pendingUrl: "https://vaitotoo.net/go" });
  await settleChecks();
  assert.deepEqual(removed(), []);

  dynamicRules = [];
  const id = openFromTab7({ pendingUrl: "https://vaitotoo.net/go" });
  await settleChecks();
  assert.deepEqual(removed(), [id]);
});

test("nothing is closed when the opener isn't a web page, can't be read, or is private", async () => {
  openTabs[7] = { id: 7, url: "chrome://newtab/" };
  openFromTab7({ pendingUrl: LISTED });

  openTabs = {};
  openFromTab7({ pendingUrl: LISTED });

  openTabs = { 7: { id: 7, url: "http://localhost:8000/popup-page.html" } };
  openFromTab7({ pendingUrl: LISTED, incognito: true });
  await settleChecks();

  assert.deepEqual(removed(), []);
  assert.deepEqual(stored, {});
});

test("two closures in a row are both kept, and a closed opener's count goes with it", async () => {
  openFromTab7({ pendingUrl: LISTED });
  openFromTab7({ pendingUrl: LISTED });
  await settleChecks();
  assert.equal(stored["popups:7"].length, 2);

  onTabRemoved(7, { windowId: 1, isWindowClosing: false });
  await settleChecks();
  assert.equal("popups:7" in stored, false);
});

test("no address reaches storage or the console, even when closing fails", async () => {
  openFromTab7({ pendingUrl: LISTED });
  await settleChecks();
  tabs.remove = async (tabId) => {
    throw new Error(`No tab with id: ${tabId}.`);
  };
  openFromTab7({ pendingUrl: LISTED });
  dnr.getDynamicRules = async () => {
    throw new Error("Rules unavailable.");
  };
  openFromTab7({ pendingUrl: LISTED });
  await settleChecks();

  assert.equal(warnings.length, 2);
  for (const text of [JSON.stringify(stored), ...warnings]) {
    for (const part of ["localhost", "popup-landing", "popunder", "popup-page"]) {
      assert.ok(!text.includes(part), `"${part}" in ${text}`);
    }
  }
});

// The per-site blocking switch (decision 0005 §2). The popup asks; the
// worker reads the site from the content script and keeps one dynamic
// allowAllRequests rule per switched-off site.
function askBlocking(message, sender = POPUP_SENDER) {
  return new Promise((resolve) => {
    const keepsChannelOpen = onMessage(message, sender, resolve);
    assert.equal(keepsChannelOpen, true);
  });
}

const PAGE_STARTED_AT = 1760600000000;

function pageAt(host, ...startedAt) {
  tabs.sendMessage = async (tabId, message) => {
    assert.equal(tabId, 7);
    assert.deepEqual(message, { type: "page-host" });
    return { type: "page-host", host, startedAt: startedAt.length > 0 ? startedAt[0] : PAGE_STARTED_AT };
  };
}

test("the blocking state is on for a site with no switch rule", async () => {
  pageAt("www.youtube.com");

  assert.deepEqual(await askBlocking({ type: "blocking-state" }), {
    type: "blocking-state",
    host: "www.youtube.com",
    blocking: true,
    blocked: { counted: true, total: 0, byList: { easylist: 0, easyprivacy: 0 } },
    closedTabs: { total: 0, byList: {} }
  });
});

test("switching off adds one allowAllRequests rule for the site; on removes it", async () => {
  pageAt("www.youtube.com");
  dynamicRules = [{ id: 3, priority: 100, action: { type: "allowAllRequests" }, condition: { requestDomains: ["other.example"], resourceTypes: ["main_frame"] } }];

  assert.deepEqual(await askBlocking({ type: "set-blocking", blocking: false }), {
    type: "blocking-state",
    host: "www.youtube.com",
    blocking: false,
    reloaded: true
  });
  assert.deepEqual(dynamicRules.at(-1), {
    id: 4,
    priority: 100,
    action: { type: "allowAllRequests" },
    condition: { requestDomains: ["www.youtube.com"], resourceTypes: ["main_frame"] }
  });

  // Asking again changes nothing.
  await askBlocking({ type: "set-blocking", blocking: false });
  assert.equal(dynamicRules.length, 2);
  assert.equal((await askBlocking({ type: "blocking-state" })).blocking, false);

  assert.equal((await askBlocking({ type: "set-blocking", blocking: true })).blocking, true);
  assert.deepEqual(dynamicRules.map((rule) => rule.id), [3], "only this site's rule is removed");
});

test("no switch without a usable site", async () => {
  tabs.query = async () => [];
  assert.deepEqual(await askBlocking({ type: "blocking-state" }), { type: "blocking-unavailable", reason: "no-tab" });

  tabs.query = async () => [{ id: 7, incognito: true }];
  assert.deepEqual(await askBlocking({ type: "set-blocking", blocking: false }), {
    type: "blocking-unavailable",
    reason: "private-window"
  });
  assert.deepEqual(dynamicRules, [], "nothing is kept for a private window");

  tabs.query = async () => [{ id: 7 }];
  tabs.sendMessage = async () => {
    throw new Error("Could not establish connection. Receiving end does not exist.");
  };
  assert.deepEqual(await askBlocking({ type: "blocking-state" }), { type: "blocking-unavailable", reason: "unreachable" });

  // A reply that isn't a plain hostname is not acted on.
  for (const host of ["", "EVIL.EXAMPLE", "a/b", "example.com:80", 7, null]) {
    tabs.sendMessage = async () => ({ type: "page-host", host });
    assert.deepEqual(await askBlocking({ type: "set-blocking", blocking: false }), {
      type: "blocking-unavailable",
      reason: "unreachable"
    }, JSON.stringify(host));
  }
  assert.deepEqual(dynamicRules, []);
});

test("a failed rules call is reported as an error, not a state", async () => {
  pageAt("www.youtube.com");
  dnr.updateDynamicRules = async () => {
    throw new Error("Rule with id 4 specifies an incorrect value");
  };

  assert.deepEqual(await askBlocking({ type: "set-blocking", blocking: false }), { type: "blocking-error" });
});

test("blocking messages from anything but the popup, or malformed, are ignored", () => {
  let asked = false;
  tabs.query = async () => {
    asked = true;
    return [{ id: 7 }];
  };

  for (const [message, sender] of [
    [{ type: "set-blocking", blocking: false }, CONTENT_SCRIPT_SENDER],
    [{ type: "blocking-state" }, { id: POPUP_SENDER.id, url: "chrome-extension://someotherextensionid/popup/popup.html" }],
    [{ type: "set-blocking", blocking: "false" }, POPUP_SENDER],
    [{ type: "set-blocking" }, POPUP_SENDER]
  ]) {
    assert.equal(onMessage(message, sender, () => assert.fail("should not respond")), undefined, JSON.stringify(message));
  }
  assert.equal(asked, false);
});

// Element hiding (decision 0006). Generic stylesheets are registered and
// skip switched-off and exception sites; site-specific rules are inserted
// when a page's content script asks.
const EXCEPTION_SITES = JSON.parse(readFileSync(`${EXTENSION_ROOT}/blocking/hiding/exception-sites.json`, "utf8"));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("on install, both generic stylesheets are registered, skipping the lists' exception sites", async () => {
  await installedListeners[0]();

  assert.deepEqual([...registeredScripts.keys()], ["hiding-generic-indexed", "hiding-generic-unindexed"]);
  const indexed = registeredScripts.get("hiding-generic-indexed");
  assert.deepEqual(indexed.css, ["blocking/hiding/generic-indexed.css"]);
  assert.deepEqual([indexed.matches, indexed.runAt, indexed.allFrames], [["<all_urls>"], "document_start", false]);
  for (const site of EXCEPTION_SITES.slice(0, 5)) {
    assert.ok(indexed.excludeMatches.includes(`*://${site}/*`), site);
    assert.ok(indexed.excludeMatches.includes(`*://*.${site}/*`), site);
  }
  assert.deepEqual(registeredScripts.get("hiding-generic-unindexed").excludeMatches, indexed.excludeMatches);

  assert.deepEqual(badgeOptions, [{ displayActionCountAsBadgeText: true }]);

  // On startup, an existing registration is updated, not registered twice.
  dynamicRules = [{ id: 1, priority: 100, action: { type: "allowAllRequests" }, condition: { requestDomains: ["news.example"], resourceTypes: ["main_frame"] } }];
  await startupListeners[0]();
  assert.equal(registeredScripts.size, 2);
  assert.ok(registeredScripts.get("hiding-generic-indexed").excludeMatches.includes("*://news.example/*"));
  assert.deepEqual(warnings, []);
});

// youtube.com is itself an exception site in EasyList, so the test uses a
// site that isn't.
test("switching a site off makes the generic stylesheets skip it; on removes it again", async () => {
  await installedListeners[0]();
  pageAt("www.theguardian.com");
  assert.ok(!EXCEPTION_SITES.includes("theguardian.com"));

  await askBlocking({ type: "set-blocking", blocking: false });
  assert.ok(registeredScripts.get("hiding-generic-indexed").excludeMatches.includes("*://*.www.theguardian.com/*"));
  assert.ok(registeredScripts.get("hiding-generic-unindexed").excludeMatches.includes("*://www.theguardian.com/*"));

  await askBlocking({ type: "set-blocking", blocking: true });
  assert.ok(!registeredScripts.get("hiding-generic-indexed").excludeMatches.some((pattern) => pattern.includes("guardian")));
});

const PAGE_SENDER = (origin, overrides = {}) => ({
  id: "abcdefghijklmnopabcdefghijklmnop",
  origin,
  tab: { id: 5 },
  frameId: 0,
  ...overrides
});

function requestHiding(sender) {
  assert.equal(onMessage({ type: "hiding-request" }, sender, () => assert.fail("no reply expected")), undefined);
  return settle();
}

test("a page's request inserts its site's rules, and its parent domain's, as the user origin", async () => {
  await requestHiding(PAGE_SENDER("https://www.theguardian.com"));

  assert.equal(insertedCss.length, 1);
  assert.deepEqual(insertedCss[0].target, { tabId: 5, frameIds: [0] });
  assert.equal(insertedCss[0].origin, "USER");
  assert.match(insertedCss[0].css, /^\.js-top-banner \{ display: none !important; \}$/m);
  assert.ok(!insertedCss[0].css.includes("cnn"), "only this site's rules");
});

test("no rules are inserted for a switched-off site, a frame, a site with none, or an odd sender", async () => {
  dynamicRules = [{ id: 1, priority: 100, action: { type: "allowAllRequests" }, condition: { requestDomains: ["theguardian.com"], resourceTypes: ["main_frame"] } }];
  await requestHiding(PAGE_SENDER("https://www.theguardian.com"));
  dynamicRules = [];

  await requestHiding(PAGE_SENDER("https://www.theguardian.com", { frameId: 2 }));
  await requestHiding(PAGE_SENDER("http://localhost:8000"));
  await requestHiding(PAGE_SENDER("null"));
  await requestHiding(PAGE_SENDER("https://www.theguardian.com", { tab: undefined }));
  await requestHiding(PAGE_SENDER("https://www.theguardian.com", { id: "someotherextension" }));

  assert.deepEqual(insertedCss, []);
});

// Phase 12: what the lists blocked on the page, counted from
// getMatchedRules() for this tab since this page started.
const ALLOW_RULES = JSON.parse(readFileSync(`${EXTENSION_ROOT}/blocking/allow-rules.json`, "utf8"));
const match = (rulesetId, ruleId) => ({ rule: { rulesetId, ruleId }, tabId: 7, timeStamp: PAGE_STARTED_AT + 50 });

test("the summary counts this page's block-rule matches by list, and nothing else", async () => {
  pageAt("www.theguardian.com");
  const allowedId = ALLOW_RULES.easylist[0];
  matchedRules = [
    match("easylist", 1),
    match("easylist", 2),
    match("easyprivacy", 3),
    match("easylist", allowedId),
    match("_dynamic", 1),
    match("_session", 1)
  ];

  const reply = await askBlocking({ type: "blocking-state" });

  assert.deepEqual(matchedRulesAsked, [{ tabId: 7, minTimeStamp: PAGE_STARTED_AT }]);
  assert.deepEqual(reply.blocked, { counted: true, total: 3, byList: { easylist: 2, easyprivacy: 1 } });
});

test("the summary counts the tabs closed as pop-ups since this page started", async () => {
  pageAt("localhost");
  stored["popups:7"] = [
    { at: PAGE_STARTED_AT - 10, list: "easylist" },
    { at: PAGE_STARTED_AT + 10, list: "easylist" },
    { at: PAGE_STARTED_AT + 20, list: "easylist" }
  ];

  assert.deepEqual((await askBlocking({ type: "blocking-state" })).closedTabs, { total: 2, byList: { easylist: 2 } });

  // Shown even when the request count is refused; not when the page's start
  // time is unusable, or while blocking is off here.
  dnr.getMatchedRules = async () => {
    throw new Error("The extension must have the activeTab permission for the tab.");
  };
  assert.deepEqual((await askBlocking({ type: "blocking-state" })).closedTabs, { total: 2, byList: { easylist: 2 } });
  pageAt("localhost", null);
  assert.equal((await askBlocking({ type: "blocking-state" })).closedTabs, null);
  pageAt("localhost");
  dynamicRules = [switchedOff("localhost")];
  assert.equal("closedTabs" in (await askBlocking({ type: "blocking-state" })), false);
});

test("a refused or impossible count says so; it never reads as zero", async () => {
  pageAt("www.theguardian.com");
  dnr.getMatchedRules = async () => {
    throw new Error("The extension must have the activeTab permission for the tab.");
  };
  assert.deepEqual((await askBlocking({ type: "blocking-state" })).blocked, { counted: false });

  // With a working count, an unusable start time still can't be counted.
  dnr.getMatchedRules = async () => ({ rulesMatchedInfo: [] });
  for (const startedAt of [undefined, null, "1760600000000", -1, Number.NaN]) {
    pageAt("www.theguardian.com", startedAt);
    assert.deepEqual((await askBlocking({ type: "blocking-state" })).blocked, { counted: false }, String(startedAt));
  }
});

test("no count is asked for while blocking is off here, or when switching", async () => {
  pageAt("www.theguardian.com");
  dynamicRules = [{ id: 1, priority: 100, action: { type: "allowAllRequests" }, condition: { requestDomains: ["www.theguardian.com"], resourceTypes: ["main_frame"] } }];

  assert.equal("blocked" in (await askBlocking({ type: "blocking-state" })), false);
  assert.equal("blocked" in (await askBlocking({ type: "set-blocking", blocking: true })), false);
  assert.deepEqual(matchedRulesAsked, []);
});

// Decided 2026-10-17: a switch reloads the tab, as Brave Shields does, once
// the rule and the hiding stylesheets are both in place.
test("a switch reloads the tab, after the rule and the hiding stylesheets change", async () => {
  await installedListeners[0]();
  pageAt("www.theguardian.com");
  events = [];

  const off = await askBlocking({ type: "set-blocking", blocking: false });
  assert.equal(off.reloaded, true);
  assert.deepEqual(events, [["rules"], ["hiding"], ["reload", 7]]);

  events = [];
  await askBlocking({ type: "set-blocking", blocking: true });
  assert.deepEqual(events, [["rules"], ["hiding"], ["reload", 7]]);
});

test("no reload when nothing changes, or on opening the popup", async () => {
  pageAt("www.theguardian.com");

  const same = await askBlocking({ type: "set-blocking", blocking: true });
  assert.equal("reloaded" in same, false);
  const state = await askBlocking({ type: "blocking-state" });
  assert.equal("reloaded" in state, false);
  assert.ok(!events.some(([name]) => name === "reload"));
});

test("a failed reload is reported, and the switch still holds", async () => {
  pageAt("www.theguardian.com");
  tabs.reload = async () => {
    throw new Error("No tab with id: 7.");
  };

  const reply = await askBlocking({ type: "set-blocking", blocking: false });
  assert.deepEqual([reply.blocking, reply.reloaded], [false, false]);
  assert.equal(dynamicRules.length, 1);
});

// Decision 0007: the popup switches Inspect Mode in the active tab's top frame.
test("inspect-toggle goes to the active tab's top frame and relays its state", async () => {
  const sent = [];
  tabs.sendMessage = async (...args) => {
    sent.push(args);
    return { type: "inspect-state", active: true };
  };

  assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-state", active: true });
  assert.deepEqual(sent, [[7, { type: "inspect-toggle" }, { frameId: 0 }]]);
});

test("inspect-toggle without a reachable page, or with an odd reply, is unavailable", async () => {
  tabs.query = async () => [];
  assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-unavailable" });

  tabs.query = async () => [{ id: 7 }];
  tabs.sendMessage = async () => {
    throw new Error("Could not establish connection. Receiving end does not exist.");
  };
  assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-unavailable" });

  for (const reply of [undefined, { type: "inspect-state", active: "yes" }, { type: "other", active: true }]) {
    tabs.sendMessage = async () => reply;
    assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-unavailable" }, JSON.stringify(reply));
  }
});

test("inspect-toggle from anything but the popup is ignored", () => {
  assert.equal(onMessage({ type: "inspect-toggle" }, CONTENT_SCRIPT_SENDER, () => assert.fail("should not respond")), undefined);
});

// Decision 0007 §4: the worker runs the page scan's rules on one selected
// element's observations, from a tab's top frame, and stores nothing.
const INSPECTING_TAB = { id: "abcdefghijklmnopabcdefghijklmnop", url: "https://site.example/", tab: { id: 3 }, frameId: 0 };
const overlayObservation = () => ({
  page: { host: "site.example", protocol: "https:" },
  viewport: { width: 1280, height: 720 },
  profile: { tagName: "div" },
  destination: null,
  links: [],
  forms: [],
  overlays: [{ tagName: "div", opacity: "0.02", pointerEvents: "auto", visibility: "visible", rect: { left: 0, top: 0, width: 1280, height: 720 } }],
  hitTests: [{ tagName: "button", coveredBy: [0] }]
});

function inspect(observation, sender = INSPECTING_TAB) {
  let reply;
  const keepsOpen = onMessage({ type: "inspect-element", observation }, sender, (response) => {
    reply = response;
  });
  return { keepsOpen, reply };
}

test("inspect-element runs the page scan's rules on the element and replies with full findings", () => {
  const { keepsOpen, reply } = inspect(overlayObservation());

  assert.equal(keepsOpen, undefined, "answered synchronously");
  assert.equal(reply.type, "inspect-result");
  assert.deepEqual(reply.findings.map(({ type, severity }) => ({ type, severity })), [{ type: "possible-click-interception", severity: "high" }]);
  assert.ok(reply.findings[0].reasons.length >= 3);
  assert.deepEqual(stored, {}, "nothing is stored");
});

test("inspect-element from the popup, a frame, or another extension gets no answer", () => {
  for (const sender of [POPUP_SENDER, { ...INSPECTING_TAB, frameId: 2 }, { ...INSPECTING_TAB, id: "other" }, { ...INSPECTING_TAB, tab: undefined }]) {
    assert.equal(inspect(overlayObservation(), sender).reply, undefined, JSON.stringify(sender));
  }
});

test("a malformed or oversized inspection report is refused", () => {
  const valid = overlayObservation();
  const malformed = [
    undefined,
    null,
    { ...valid, page: null },
    { ...valid, profile: "div" },
    { ...valid, destination: "x" },
    { ...valid, links: "x" },
    { ...valid, overlays: [valid.overlays[0], valid.overlays[0]] },
    { ...valid, forms: [{}, {}] },
    { ...valid, hitTests: [5] }
  ];

  for (const observation of malformed) {
    assert.deepEqual(inspect(observation).reply, { type: "inspect-error" }, JSON.stringify(observation)?.slice(0, 80));
  }
});

// Decision 0008 §5: the reply says what kind of file the destination's path
// names, so the panel can leave page addresses (.php, .html) unremarked.
test("inspect-element replies with the destination's file kind, or null for a page address", () => {
  const withPath = (pathExtension) => ({ ...overlayObservation(), destination: { kind: "link", pathExtension } });

  assert.equal(inspect(withPath("zip")).reply.fileKind, "an archive");
  assert.equal(inspect(withPath("php")).reply.fileKind, null);
  assert.equal(inspect(overlayObservation()).reply.fileKind, null);
});

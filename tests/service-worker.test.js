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
// Blocked sites (decision 0010): the list's storage, its change listener,
// and Web Locks, which run callbacks one at a time.
const local = {};
const storageListeners = [];
let localData = {};
local.get = async (keys) => {
  const wanted = Array.isArray(keys) ? keys : [keys];
  return Object.fromEntries(wanted.filter((key) => key in localData).map((key) => [key, structuredClone(localData[key])]));
};
local.set = async (items) => {
  Object.assign(localData, structuredClone(items));
};
local.setAccessLevel = async () => {};
let lockQueue = Promise.resolve();
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    locks: {
      request: (name, callback) => {
        const run = lockQueue.then(callback);
        lockQueue = run.catch(() => {});
        return run;
      }
    }
  }
});

const EXTENSION_ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

// The dynamic rules the per-site blocking switch reads and writes.
const dnr = { getDynamicRules: async () => [], updateDynamicRules: async () => {} };
// The element-hiding registrations and insertions (decision 0006).
const scripting = {};
const installedListeners = [];
const startupListeners = [];
// Inspect Mode's panel in the browser's side panel (decision 0026): the
// options set for each tab, in order, and the listener for its closing.
const sidePanel = {
  calls: [],
  setOptions: async (options) => {
    sidePanel.calls.push(structuredClone(options));
  },
  onClosed: { addListener: (listener) => sidePanelClosedListeners.push(listener) }
};
const sidePanelClosedListeners = [];

globalThis.chrome = {
  runtime: {
    id: "abcdefghijklmnopabcdefghijklmnop",
    onMessage: { addListener: (listener) => listeners.push(listener) },
    onInstalled: { addListener: (listener) => installedListeners.push(listener) },
    onStartup: { addListener: (listener) => startupListeners.push(listener) },
    getURL: (path) => `${EXTENSION_ORIGIN}/${path}`
  },
  tabs,
  storage: { session, local, onChanged: { addListener: (listener) => storageListeners.push(listener) } },
  declarativeNetRequest: dnr,
  scripting,
  sidePanel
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
  sidePanel.calls = [];
  sidePanel.setOptions = async (options) => {
    sidePanel.calls.push(structuredClone(options));
  };
  warnings = [];
  console.warn = (...args) => warnings.push(args.join(" "));
  stored = {};
  localData = {};
  local.setAccessLevel = async () => {};
  session.set = async (items) => Object.assign(stored, items);
  session.remove = async (key) => delete stored[key];
  session.get = async (key) => (key === null ? structuredClone(stored) : key in stored ? { [key]: structuredClone(stored[key]) } : {});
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
  tabs.goBack = async (tabId) => {
    events.push(["goBack", tabId]);
  };
  tabs.update = async (tabId, properties) => {
    events.push(["update", tabId, properties]);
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
    observations: { page: { host: "site.example", protocol: "https:" }, elementCount: 1, viewport: { width: 1280, height: 720 }, links: [], buttons: [], forms: [], iframes: [], overlays: [], hitTests: [], newTabs: [], notificationRequests: [] }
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
    newTabs: [],
    notificationRequests: []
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

// Decision 0011 §4-§5: a page that asked to show notifications, and the
// site's permission, reach the popup as one finding with the calls counted.
test("a scan that saw the page ask to show notifications reports it, with the site's permission", async () => {
  tabs.sendMessage = async () => ({
    type: "scan-response",
    observations: {
      ...observationsWithOneFinding(),
      links: [],
      notificationRequests: [
        { atMs: 2104, count: 2, press: null, ageMs: null, allowControl: null },
        { atMs: 9040, count: 1, press: { kind: "pointer", tagName: "button", control: "button" }, ageMs: 40, allowControl: { tagName: "button", pretextLabels: ["continue-gate"] } }
      ],
      notificationPermission: "granted"
    }
  });

  const response = await scan();

  assert.deepEqual(response.findings, [{ type: "notification-permission-request", severity: "medium", count: 3 }]);
  const kept = stored[`scan:${response.tabId}`];
  assert.ok(kept.findings[0].reasons.includes("This site already has permission to show you notifications."));
});

// Decision 0012 §4a: a download placed on this page joins its scan, and
// only on the same page in the same tab.
test("a scan includes the downloads placed on that page, and counts them in its score", async () => {
  const placed = (tabId, startedAt) => ({
    id: 4,
    at: 1,
    observation: { addressExtension: "mp4", fileExtension: "exe", innerExtension: null },
    placement: { tabId, startedAt, press: { ageMs: 120, kind: "pointer", tagName: "a" } }
  });
  stored["downloads:findings"] = [placed(7, PAGE_STARTED_AT), placed(7, PAGE_STARTED_AT - 1), placed(8, PAGE_STARTED_AT)];
  tabs.sendMessage = async () => ({
    type: "scan-response",
    observations: { ...observationsWithOneFinding(), links: [] },
    startedAt: PAGE_STARTED_AT
  });

  const response = await scan();

  assert.deepEqual(response.findings, [{ type: "download-type-mismatch", severity: "medium", count: 1 }]);
  assert.equal(response.score, 25);
  assert.equal(stored[`scan:${response.tabId}`].findings[0].reasons[0], "It started within 120 ms of a click on a link on this page.");

  // A scan reply without the page's start time gets no downloads.
  tabs.sendMessage = async () => ({ type: "scan-response", observations: { ...observationsWithOneFinding(), links: [] } });
  assert.deepEqual((await scan()).findings, []);
});

test("the full scan is kept under the tab's key for the report page", async () => {
  tabs.sendMessage = async () => ({ type: "scan-response", observations: observationsWithOneFinding() });

  await scan();

  const record = stored["scan:7"];
  // The report, and the tab's activity record (decision 0013 §4).
  assert.deepEqual(Object.keys(stored).sort(), ["activity:7", "scan:7"]);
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

// Decision 0036: the stored record keeps a finding's first 25 reasons and
// counts the rest; the popup's summary and the score are the finding's.
test("a finding with more than 25 reasons is kept with its first 25 and a count; the popup's line is unchanged", async () => {
  const observations = observationsWithOneFinding();
  const [link] = observations.links;
  observations.links = Array.from({ length: 30 }, (_, i) => ({
    ...link,
    url: { ...link.url, href: `https://evil-${i + 1}.example/`, hostname: `evil-${i + 1}.example` }
  }));
  tabs.sendMessage = async () => ({ type: "scan-response", observations });

  const response = await scan();

  assert.deepEqual(response.findings, [{ type: "text-destination-mismatch", severity: "medium", count: 30 }]);
  assert.equal(response.score, 25);
  assert.equal(response.report, "saved");
  const [finding] = stored["scan:7"].findings;
  assert.equal(finding.count, 30);
  assert.equal(finding.reasons.length, 25);
  assert.equal(finding.reasons[24], 'The link text says "paypal.com", but the link goes to evil-25.example.');
  assert.equal(finding.reasonsNotKept, 5);
});

// Decision 0038: a link to a listed link-shortening service, through the
// worker: Low in the popup, the reason in the stored record.
test("a link to a link-shortening service is a low finding in the popup and the record", async () => {
  const observations = observationsWithOneFinding();
  observations.links = [
    {
      text: "Read more",
      url: { href: "https://bit.ly/3AbCdEf", protocol: "https:", hostname: "bit.ly", pathname: "/3AbCdEf" },
      destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
      signals: []
    }
  ];
  tabs.sendMessage = async () => ({ type: "scan-response", observations });

  const response = await scan();

  assert.deepEqual(response.findings, [{ type: "shortened-link", severity: "low", count: 1 }]);
  assert.equal(response.score, 10);
  assert.deepEqual(stored["scan:7"].findings[0].reasons, [
    "The link goes to bit.ly, which is on a public list of link-shortening services. Its address doesn't name the page it leads to."
  ]);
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

// Decision 0027, F19: a page with no content script, such as the browser's
// own settings, is expected, and the popup says why. It's logged as info,
// not as an error or a warning, which Brave showed as "Errors".
test("an unreachable page is logged as info, not as an error or a warning", async () => {
  const logged = { error: [], info: [] };
  console.error = (...args) => logged.error.push(args);
  const originalInfo = console.info;
  console.info = (...args) => logged.info.push(args.map(String).join(" "));
  tabs.sendMessage = async () => {
    throw new Error("Could not establish connection. Receiving end does not exist.");
  };

  try {
    const response = await scan();
    assert.equal(response.type, "scan-error");
    assert.match(response.message, /browser's own pages/);
  } finally {
    console.info = originalInfo;
  }
  assert.deepEqual(logged.error, []);
  assert.deepEqual(warnings, []);
  assert.deepEqual(logged.info, ["WebSentinel couldn't reach this page's content script: Could not establish connection. Receiving end does not exist."]);
});

// The scan's other failures keep their logs.
test("a detection failure is still logged as an error", async () => {
  const errors = [];
  console.error = (...args) => errors.push(args[0]);
  tabs.sendMessage = async () => ({
    type: "scan-response",
    observations: {
      page: { host: "site.example", protocol: "https:" }, elementCount: 1, viewport: { width: 1280, height: 720 },
      links: [{ get url() { throw new Error("boom"); } }], buttons: [], forms: [], iframes: [], overlays: [], hitTests: [], newTabs: [], notificationRequests: []
    }
  });

  await scan();
  assert.deepEqual(errors, ["Detection or risk scoring failed:"]);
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
    observations: { page: { host: "site.example", protocol: "https:" }, elementCount: 1, viewport: { width: 1280, height: 720 }, links: [throwing], buttons: [], forms: [], iframes: [], overlays: [], hitTests: [], newTabs: [], notificationRequests: [] }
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
    newTabs: [],
    notificationRequests: []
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
    { observations: without("notificationRequests") },
    { observations: { ...valid, notificationRequests: [5] } },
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

// Decision 0007: the popup switches Inspect Mode in the active tab's top
// frame. Decision 0026: when it's on, the tab's side panel is set to the
// panel page, for the popup to open; when it's off, the panel is closed.
test("inspect-toggle goes to the active tab's top frame, sets the tab's panel, and relays its state with the tab", async () => {
  const sent = [];
  tabs.sendMessage = async (...args) => {
    sent.push(args);
    return { type: "inspect-state", active: true };
  };

  assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-state", active: true, tabId: 7 });
  assert.deepEqual(sent, [[7, { type: "inspect-toggle" }, { frameId: 0 }]]);
  assert.deepEqual(sidePanel.calls, [{ tabId: 7, path: "inspect/side-panel.html?tab=7", enabled: true }]);
});

test("inspect-toggle switching it off closes the tab's panel by switching it off", async () => {
  tabs.sendMessage = async () => ({ type: "inspect-state", active: false });

  assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-state", active: false });
  assert.deepEqual(sidePanel.calls, [{ tabId: 7, enabled: false }]);
});

test("when the tab's panel can't be set, Inspect Mode is stopped again and the popup is told", async () => {
  const sent = [];
  tabs.sendMessage = async (...args) => {
    sent.push(args);
    return { type: "inspect-state", active: true };
  };
  sidePanel.setOptions = async () => {
    throw new Error("No side panel");
  };

  assert.deepEqual(await askBlocking({ type: "inspect-toggle" }), { type: "inspect-panel-failed" });
  assert.deepEqual(sent, [
    [7, { type: "inspect-toggle" }, { frameId: 0 }],
    [7, { type: "inspect-stop" }, { frameId: 0 }]
  ]);
});

test("inspect-toggle without a reachable page, or with an odd reply, is unavailable, and sets no panel", async () => {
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
  assert.deepEqual(sidePanel.calls, []);
});

const settleWorker = () => new Promise((resolve) => setTimeout(resolve, 0));

test("Inspect Mode stopping in a tab's top frame closes that tab's panel; from a frame or another extension, nothing", async () => {
  assert.equal(onMessage({ type: "inspect-stopped" }, CONTENT_SCRIPT_SENDER, () => assert.fail("no answer")), undefined);
  await settleWorker();
  assert.deepEqual(sidePanel.calls, [{ tabId: 3, enabled: false }]);

  sidePanel.calls = [];
  for (const sender of [
    { ...CONTENT_SCRIPT_SENDER, frameId: 2 },
    { ...CONTENT_SCRIPT_SENDER, id: "ponmlkjihgfedcbaponmlkjihgfedcba" },
    POPUP_SENDER
  ]) {
    onMessage({ type: "inspect-stopped" }, sender, () => assert.fail("no answer"));
  }
  await settleWorker();
  assert.deepEqual(sidePanel.calls, []);
});

test("the panel page losing its page closes the panel of the tab its own address names; anyone else, nothing", async () => {
  const panelSender = { id: "abcdefghijklmnopabcdefghijklmnop", url: `${EXTENSION_ORIGIN}/inspect/side-panel.html?tab=12` };
  onMessage({ type: "inspect-panel-closed", tabId: 99 }, panelSender, () => assert.fail("no answer"));
  await settleWorker();
  assert.deepEqual(sidePanel.calls, [{ tabId: 12, enabled: false }], "the tab in the page's address, not the message's");

  sidePanel.calls = [];
  for (const sender of [
    POPUP_SENDER,
    CONTENT_SCRIPT_SENDER,
    { ...panelSender, url: `${EXTENSION_ORIGIN}/inspect/side-panel.html` },
    { ...panelSender, url: `${EXTENSION_ORIGIN}/inspect/side-panel.html?tab=` },
    { ...panelSender, url: `${EXTENSION_ORIGIN}/inspect/side-panel.html?tab=x1` },
    { ...panelSender, id: "ponmlkjihgfedcbaponmlkjihgfedcba" },
    { ...panelSender, url: "chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba/inspect/side-panel.html?tab=12" },
    { ...panelSender, tab: { id: 12 } }
  ]) {
    onMessage({ type: "inspect-panel-closed" }, sender, () => assert.fail("no answer"));
  }
  await settleWorker();
  assert.deepEqual(sidePanel.calls, []);
});

// Decision 0026 §4b.
test("the person closing the panel stops Inspect Mode in its tab and switches its panel off; another panel, nothing", async () => {
  const [onClosed] = sidePanelClosedListeners;
  const sent = [];
  tabs.sendMessage = async (...args) => {
    sent.push(args);
    return { type: "inspect-state", active: false };
  };

  onClosed({ tabId: 5, path: "/inspect/side-panel.html", windowId: 1 });
  await settleWorker();
  assert.deepEqual(sent, [[5, { type: "inspect-stop" }, { frameId: 0 }]]);
  assert.deepEqual(sidePanel.calls, [{ tabId: 5, enabled: false }]);

  sent.length = 0;
  sidePanel.calls = [];
  onClosed({ path: "/inspect/side-panel.html", windowId: 1 });
  onClosed({ tabId: 5, path: "/other.html", windowId: 1 });
  onClosed(undefined);
  await settleWorker();
  assert.deepEqual([sent, sidePanel.calls], [[], []]);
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
  destination: null,
  links: [],
  forms: [],
  overlays: [{ tagName: "div", opacity: "0.02", pointerEvents: "auto", visibility: "visible", rect: { left: 0, top: 0, width: 1280, height: 720 } }],
  hitTests: [{ tagName: "button", coveredBy: [0] }],
  iframes: [],
  allowControls: [],
  notificationPermission: null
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
    { ...valid, destination: "x" },
    { ...valid, links: "x" },
    { ...valid, overlays: [valid.overlays[0], valid.overlays[0]] },
    { ...valid, forms: [{}, {}] },
    { ...valid, hitTests: [5] },
    { ...valid, allowControls: undefined },
    { ...valid, allowControls: [{}, {}] },
    { ...valid, allowControls: ["button"] },
    { ...valid, iframes: undefined },
    { ...valid, iframes: [{}, {}] },
    { ...valid, iframes: ["iframe"] }
  ];

  for (const observation of malformed) {
    assert.deepEqual(inspect(observation).reply, { type: "inspect-error" }, JSON.stringify(observation)?.slice(0, 80));
  }
});

// Decision 0037 §3d: a selected frame gets the page scan's frame rule.
test("inspect-element runs the frame rule on a selected frame", () => {
  const observation = {
    ...overlayObservation(),
    overlays: [{ tagName: "iframe", opacity: "1", pointerEvents: "auto", visibility: "visible", rect: { left: 0, top: 0, width: 1280, height: 720 } }],
    iframes: [
      {
        src: "https://consent.example/dialog",
        hasSrcdoc: false,
        rect: { left: 0, top: 0, width: 1280, height: 720 },
        opacity: "1",
        visibility: "visible",
        pointerEvents: "auto",
        coveredControls: ["button"]
      }
    ]
  };

  const { reply } = inspect(observation);

  assert.deepEqual(reply.findings.map(({ type, severity, reasons }) => ({ type, severity, reasons })), [
    {
      type: "other-site-frame-over-page",
      severity: "medium",
      reasons: ["A frame from consent.example covers 100% of the window.", "Clicking the middle of 1 button on this page would hit the frame instead."]
    }
  ]);
  assert.deepEqual(stored, {}, "nothing is stored");
});

// Decision 0012 §5: the popup's Downloads section asks the worker. Without
// the optional permission (this fake has none), checks are off.
test("download-checks answers the popup, and nothing else", async () => {
  const reply = await new Promise((resolve) => {
    assert.equal(onMessage({ type: "download-checks" }, POPUP_SENDER, resolve), true);
  });
  assert.deepEqual(reply, { type: "download-checks", enabled: false });
  assert.equal(onMessage({ type: "download-checks" }, CONTENT_SCRIPT_SENDER, () => assert.fail("no answer")), undefined);
});

// Decision 0011 §6: an Allow-type control's labels, from Inspect only.
test("inspect-element runs the Allow-button rule on an Allow-type control", () => {
  const observation = {
    ...overlayObservation(),
    overlays: [],
    hitTests: [],
    allowControls: [{ tagName: "button", pretextLabels: ["verification"], requestAfterPressMs: 15 }],
    notificationPermission: "default"
  };

  const { reply } = inspect(observation);

  assert.deepEqual(reply.findings.map(({ type, severity }) => ({ type, severity })), [{ type: "notification-allow-pretext", severity: "medium" }]);
  assert.ok(reply.findings[0].reasons.includes("This site doesn't have permission to show you notifications."));
});

// Decision 0008 §5: the reply says what kind of file the destination's path
// names, so the panel can leave page addresses (.php, .html) unremarked.
test("inspect-element replies with the destination's file kind, or null for a page address", () => {
  const withPath = (pathExtension) => ({ ...overlayObservation(), destination: { kind: "link", pathExtension } });

  assert.equal(inspect(withPath("zip")).reply.fileKind, "an archive");
  assert.equal(inspect(withPath("php")).reply.fileKind, null);
  assert.equal(inspect(overlayObservation()).reply.fileKind, null);
});

// Blocked sites (decision 0010): the rules follow the list and its setting,
// and the warning page's buttons are answered only for its own top frame.
const WARNING_PAGE_URL = `${EXTENSION_ORIGIN}/warning/warning.html`;
const switchRule = { id: 4, priority: 100, action: { type: "allowAllRequests" }, condition: { requestDomains: ["other.example"], resourceTypes: ["main_frame"] } };
const ourRules = () => dynamicRules.filter((rule) => rule.id >= 900000 && rule.id <= 900999);
const changeList = (sites, action) => {
  localData = { blockedSites: sites, ...(action ? { blockedSiteAction: action } : {}) };
  for (const listener of storageListeners) listener({ blockedSites: { newValue: sites } }, "local");
};

test("the rules follow the list and its setting, and leave other rules alone", async () => {
  dynamicRules = [switchRule];

  changeList(["blocked.localhost"]);
  await settle();
  assert.deepEqual(ourRules().map((rule) => [rule.id, rule.action.type]), [
    [900001, "redirect"],
    [900004, "redirect"],
    [900002, "block"],
    [900003, "allow"]
  ]);
  assert.equal(ourRules()[0].action.redirect.regexSubstitution, `${WARNING_PAGE_URL}#\\0`);
  // Decision 0053: an address with a user name or password, without them.
  assert.equal(ourRules()[1].action.redirect.regexSubstitution, `${WARNING_PAGE_URL}?credentials#\\1\\2`);
  assert.equal(ourRules()[1].priority, 201);
  assert.deepEqual(ourRules()[3].condition.initiatorDomains, ["abcdefghijklmnopabcdefghijklmnop"]);

  changeList(["blocked.localhost"], "stop");
  await settle();
  assert.deepEqual(ourRules().map((rule) => rule.id), [900001, 900004, 900002]);

  changeList([]);
  await settle();
  assert.deepEqual(dynamicRules, [switchRule]);
});

test("a change elsewhere in storage, or to other keys, doesn't touch the rules", async () => {
  localData = { blockedSites: ["blocked.localhost"] };
  for (const listener of storageListeners) {
    listener({ blockedSites: { newValue: ["blocked.localhost"] } }, "session");
    listener({ somethingElse: { newValue: 1 } }, "local");
  }
  await settle();
  assert.deepEqual(events.filter(([kind]) => kind === "rules"), []);
});

test("the browser starting locks the storage and rewrites the rules even when they look right", async () => {
  const accessLevels = [];
  local.setAccessLevel = async (options) => accessLevels.push(options);
  changeList(["blocked.localhost"]);
  await settle();
  const writes = () => events.filter(([kind]) => kind === "rules").length;
  const before = writes();

  // Nothing changed: an ordinary sync doesn't write.
  changeList(["blocked.localhost"]);
  await settle();
  assert.equal(writes(), before);

  await startupListeners[0]();
  assert.deepEqual(accessLevels, [{ accessLevel: "TRUSTED_CONTEXTS" }]);
  assert.equal(writes(), before + 1);
  assert.equal(ourRules().length, 4);
});

function askWarning(request, url = `${WARNING_PAGE_URL}#http://sub.blocked.localhost:8000/landing?case=1`, overrides = {}) {
  return new Promise((resolve) => {
    const sender = { id: "abcdefghijklmnopabcdefghijklmnop", url, frameId: 0, tab: { id: 21 }, ...overrides };
    const keepsChannelOpen = onMessage({ type: "blocked-site-warning", request }, sender, resolve);
    if (keepsChannelOpen !== true) resolve("no answer");
  });
}

test("the warning page is told its state from its own address and the current list", async () => {
  localData = { blockedSites: ["blocked.localhost"] };
  assert.deepEqual(await askWarning("open"), { ok: true, state: "warn" });
  localData.blockedSiteAction = "stop";
  assert.deepEqual(await askWarning("open"), { ok: true, state: "stop" });
  assert.deepEqual(await askWarning("open", `${WARNING_PAGE_URL}#http://other.localhost/`), { ok: true, state: "not-listed" });
  assert.deepEqual(await askWarning("open", `${WARNING_PAGE_URL}#javascript:alert(1)`), { ok: true, state: "invalid" });
  assert.deepEqual(await askWarning("open", WARNING_PAGE_URL), { ok: true, state: "invalid" });
  // The mark the credentials rule adds (decision 0053) changes nothing here.
  localData.blockedSiteAction = "warn";
  assert.deepEqual(await askWarning("open", `${WARNING_PAGE_URL}?credentials#http://sub.blocked.localhost:8000/landing`), { ok: true, state: "warn" });
  assert.deepEqual(await askWarning("open-once", `${WARNING_PAGE_URL}?credentials#http://sub.blocked.localhost:8000/landing`), { ok: true });
});

test("only the warning page's own top frame is answered", async () => {
  localData = { blockedSites: ["blocked.localhost"] };
  const refusals = [
    [undefined, { frameId: 3 }],
    [undefined, { id: "anotherextensionid" }],
    [undefined, { tab: undefined }],
    [`${EXTENSION_ORIGIN}/popup/popup.html#http://blocked.localhost/`, {}],
    ["chrome-extension://otherextensionidotherextension/warning/warning.html#http://blocked.localhost/", {}],
    ["http://blocked.localhost/warning/warning.html#http://blocked.localhost/", {}],
    [undefined, { url: undefined }]
  ];
  for (const [url, overrides] of refusals) {
    assert.deepEqual(await askWarning("stop-blocking", url, overrides), { ok: false, reason: "sender" }, JSON.stringify([url, overrides]));
  }
  assert.deepEqual(localData.blockedSites, ["blocked.localhost"]);
  assert.equal(await askWarning("delete-everything"), "no answer");
});

test("Go back goes back one page, or to a new tab page when there's none", async () => {
  localData = { blockedSites: ["blocked.localhost"] };
  assert.deepEqual(await askWarning("go-back"), { ok: true });
  assert.deepEqual(events.at(-1), ["goBack", 21]);

  tabs.goBack = async () => {
    throw new Error("Cannot find a next page in history.");
  };
  assert.deepEqual(await askWarning("go-back"), { ok: true });
  assert.deepEqual(events.at(-1), ["update", 21, { url: "chrome://newtab/" }]);
});

test("Open it once and Stop blocking are answered only with a warning", async () => {
  localData = { blockedSites: ["blocked.localhost"], blockedSiteAction: "stop" };
  assert.deepEqual(await askWarning("open-once"), { ok: false, reason: "state" });
  assert.deepEqual(await askWarning("stop-blocking"), { ok: false, reason: "state" });
  assert.deepEqual(await askWarning("open-once", `${WARNING_PAGE_URL}#http://other.localhost/`), { ok: false, reason: "state" });
  assert.deepEqual(localData.blockedSites, ["blocked.localhost"]);

  localData.blockedSiteAction = "warn";
  assert.deepEqual(await askWarning("open-once"), { ok: true });
  assert.deepEqual(localData.blockedSites, ["blocked.localhost"]);
});

test("Stop blocking removes the listed site that matched, and answers after the rules change", async () => {
  localData = { blockedSites: ["blocked.localhost", "sub.blocked.localhost", "other.localhost"] };
  dynamicRules = [];

  const reply = await askWarning("stop-blocking", `${WARNING_PAGE_URL}#http://deep.sub.blocked.localhost/x`);

  assert.deepEqual(reply, { ok: true });
  assert.deepEqual(localData.blockedSites, ["blocked.localhost", "other.localhost"]);
  assert.deepEqual(ourRules()[0].condition.requestDomains, ["blocked.localhost", "other.localhost"]);
});

// Decision 0013 §4-§5: the activity record, kept by the worker from what it
// computed, and cleared only by the dashboard page's top frame.
const DASHBOARD_SENDER = {
  id: "abcdefghijklmnopabcdefghijklmnop",
  url: `${EXTENSION_ORIGIN}/dashboard/dashboard.html#/activity`,
  tab: { id: 40 },
  frameId: 0
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

test("a scan is recorded in its tab's activity, with its findings, and never for a private window", async () => {
  tabs.sendMessage = async () => ({ type: "scan-response", observations: observationsWithOneFinding() });
  await scan();
  assert.deepEqual(stored["activity:7"].map(({ type, level }) => [type, level]), [
    ["scan-completed", "routine"],
    ["finding-created", "notable"]
  ]);
  assert.deepEqual(stored["activity:7"][0].details, { elementCount: 3, linkCount: 1, buttonCount: 0, formCount: 0, iframeCount: 0, riskScore: 25 });
  assert.deepEqual(stored["activity:7"][1].details, { findingType: "text-destination-mismatch", findingSeverity: "medium", source: "scan" });
  assert.doesNotMatch(JSON.stringify(stored["activity:7"]), /bank\.example|evil\.example|paypal/);

  stored = {};
  tabs.query = async () => [{ id: 9, incognito: true }];
  await scan();
  assert.equal(stored["activity:9"], undefined);
});

test("an inspection is recorded in the inspecting tab, with the element's two labels", async () => {
  inspect({ ...overlayObservation(), element: { tagName: "div", destinationCategory: null } });
  await flush();
  assert.deepEqual(stored["activity:3"].map(({ type, details }) => [type, details]), [
    ["element-inspected", { tagName: "div", findingCount: 1 }],
    ["finding-created", { findingType: "possible-click-interception", findingSeverity: "high", source: "inspect" }]
  ]);
  assert.deepEqual(inspect({ ...overlayObservation(), element: "div" }).reply, { type: "inspect-error" }, "element must be an object");
});

test("a closed tab's activity goes with it", async () => {
  tabs.sendMessage = async () => ({ type: "scan-response", observations: observationsWithOneFinding() });
  await scan();
  onTabRemoved(7);
  await flush();
  assert.equal(stored["activity:7"], undefined);
});

test("only the dashboard page's top frame can clear the activity record", async () => {
  stored["activity:7"] = [{ type: "scan-completed" }];
  stored["activity:8"] = [{ type: "scan-completed" }];
  stored["scan:7"] = { kept: true };

  for (const sender of [
    CONTENT_SCRIPT_SENDER,
    POPUP_SENDER,
    { ...DASHBOARD_SENDER, frameId: 2 },
    { ...DASHBOARD_SENDER, frameId: undefined },
    { ...DASHBOARD_SENDER, id: "another-extension" },
    { ...DASHBOARD_SENDER, url: `${EXTENSION_ORIGIN}/settings/settings.html` },
    { ...DASHBOARD_SENDER, url: "https://evil.example/dashboard/dashboard.html" }
  ]) {
    assert.equal(onMessage({ type: "clear-activity" }, sender, () => assert.fail("no answer")), undefined, JSON.stringify(sender));
  }
  await flush();
  assert.ok(stored["activity:7"] && stored["activity:8"], "nothing cleared");

  const reply = await new Promise((resolve) => {
    assert.equal(onMessage({ type: "clear-activity" }, DASHBOARD_SENDER, resolve), true);
  });
  assert.deepEqual(reply, { type: "activity-cleared", cleared: 2 });
  assert.deepEqual(Object.keys(stored), ["scan:7"]);
});

test("the dashboard gets the download checks, as the popup does", async () => {
  const reply = await new Promise((resolve) => {
    assert.equal(onMessage({ type: "download-checks" }, DASHBOARD_SENDER, resolve), true);
  });
  assert.deepEqual(reply, { type: "download-checks", enabled: false });
});

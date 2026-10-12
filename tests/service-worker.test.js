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

const listeners = [];
const removedListeners = [];
const createdListeners = [];
const tabs = {
  onRemoved: { addListener: (listener) => removedListeners.push(listener) },
  onCreated: { addListener: (listener) => createdListeners.push(listener) }
};
const session = {};

const EXTENSION_ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

globalThis.chrome = {
  runtime: {
    onMessage: { addListener: (listener) => listeners.push(listener) },
    getURL: (path) => `${EXTENSION_ORIGIN}/${path}`
  },
  tabs,
  storage: { session }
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
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
let stored;

beforeEach(() => {
  // The worker logs failures; the tests assert on what the user is shown.
  console.error = () => {};
  console.warn = () => {};
  stored = {};
  session.set = async (items) => Object.assign(stored, items);
  session.remove = async (key) => delete stored[key];
  tabs.query = async () => [{ id: 7 }];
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

test("the worker registers exactly one message listener, one tab-removed and one tab-created listener", () => {
  assert.equal(listeners.length, 1);
  assert.equal(removedListeners.length, 1);
  assert.equal(createdListeners.length, 1);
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
    'The link text reads "paypal.com", but the destination host is "evil.example".'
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
    [7, { type: "tab-opened-from-here" }, { frameId: 0 }]
  ]);
});

test("a tab with no opener, or in a private window, tells no one", () => {
  for (const tab of [
    { id: 12, incognito: false },
    { id: 12, openerTabId: -1, incognito: false },
    { id: 12, openerTabId: "7", incognito: false },
    { id: 12, openerTabId: 7, incognito: true },
    { id: 12, openerTabId: 7 }
  ]) {
    assert.deepEqual(relaySends(tab), [], JSON.stringify(tab));
  }
});

// With host permissions the Tab may carry the new tab's url and pendingUrl
// (Chrome's tabs reference). The relay must not touch them, or anything
// else it doesn't need.
test("the relay reads only openerTabId and incognito from the tab", () => {
  const read = new Set();
  const tab = new Proxy(
    { id: 12, openerTabId: 7, incognito: false, url: "https://ads.example/x", pendingUrl: "https://ads.example/x", title: "Ad" },
    {
      get(target, key) {
        read.add(key);
        return target[key];
      }
    }
  );

  assert.equal(relaySends(tab).length, 1);
  assert.deepEqual([...read].sort(), ["incognito", "openerTabId"]);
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

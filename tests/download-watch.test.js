// Tests for extension/downloads/download-watch.js (decision 0012), with a
// fake chrome.downloads, chrome.tabs, chrome.permissions and
// chrome.storage.session, and for scanner/download-press-reply.js, the
// page's answer, in the content-script sandbox.
//
// What Brave really reports for a download, and whether a granted optional
// permission reaches a running worker, are the Brave check's (decision 0012
// §8).
//
// Run with: node --test "tests/**/*.test.js"

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScannerScripts, fakeDocument, FakeElement, FakeEvent, FAKE_EXTENSION_ID } from "./helpers/content-script-sandbox.js";

const MODULE = new URL("../extension/downloads/download-watch.js", import.meta.url).href;
let imports = 0;
const freshModule = () => import(`${MODULE}?fresh=${++imports}`);

// --- A fake chrome --------------------------------------------------------------

let stored;
let items;
let tabList;
let tabReplies;
let granted;
let listeners;
let logged;

function fakeChrome() {
  listeners = { created: [], changed: [], added: [], removed: [] };
  globalThis.chrome = {
    runtime: { id: FAKE_EXTENSION_ID },
    storage: {
      session: {
        get: async (key) => (key in stored ? { [key]: structuredClone(stored[key]) } : {}),
        set: async (values) => Object.assign(stored, structuredClone(values)),
        remove: async (key) => {
          delete stored[key];
        }
      }
    },
    tabs: {
      query: async () => structuredClone(tabList),
      sendMessage: (tabId, message, options) => {
        logged.push(["message", tabId, message, options]);
        const reply = tabReplies[tabId];
        return typeof reply === "function" ? reply() : Promise.resolve(reply);
      }
    },
    downloads: {
      onCreated: { addListener: (listener) => listeners.created.push(listener) },
      onChanged: { addListener: (listener) => listeners.changed.push(listener) },
      search: async ({ id }) => items.filter((item) => item.id === id).map((item) => structuredClone(item))
    },
    permissions: {
      contains: async () => granted,
      onAdded: { addListener: (listener) => listeners.added.push(listener) },
      onRemoved: { addListener: (listener) => listeners.removed.push(listener) }
    }
  };
}

beforeEach(() => {
  stored = {};
  items = [];
  tabList = [{ id: 7, active: true }];
  tabReplies = { 7: { type: "download-press", press: null } };
  granted = true;
  logged = [];
  fakeChrome();
});

const PAGE_STARTED_AT = 1760600000123.4;
const pressed = (ageMs, tagName = "a", kind = "pointer") => ({
  type: "download-press",
  press: { ageMs, kind, tagName, startedAt: PAGE_STARTED_AT }
});
const item = (fields) => ({
  id: 1,
  state: "complete",
  incognito: false,
  exists: true,
  url: "http://localhost:8000/files/sample.mp4",
  filename: "/home/alice/Downloads/player.exe",
  ...fields
});

// Runs one download through both events, as Chrome sends them.
async function download(watch, fields) {
  const finished = item(fields);
  items.push(finished);
  await watch.inDownloadQueue(() => watch.handleDownloadCreated({ ...finished, state: "in_progress", filename: "" }));
  await watch.inDownloadQueue(() => watch.handleDownloadChanged({ id: finished.id, state: { previous: "in_progress", current: "complete" } }));
}

// --- Reading one download -------------------------------------------------------

test("a download is reduced to three table extensions, and nothing else", async () => {
  const watch = await freshModule();
  const cases = [
    [{ url: "https://cdn.example/files/video.mp4?token=abc", filename: "/home/alice/Downloads/player.exe" }, ["mp4", "exe", null]],
    [{ url: "https://cdn.example/get?id=7", filename: "C:\\Users\\alice\\Downloads\\report.pdf.exe" }, [null, "exe", "pdf"]],
    // Chrome's second copy (Lesson 10.13.2 §4).
    [{ url: "https://x.example/a", filename: "/d/report.pdf (1).exe" }, [null, "exe", "pdf"]],
    [{ url: "data:text/plain,hello", filename: "/d/note.txt" }, [null, "txt", null]],
    [{ url: "blob:https://x.example/0b1c", filename: "/d/a.zip" }, [null, "zip", null]],
    [{ url: "https://x.example/%E0%A4%A.pdf", filename: "/d/x.constructor" }, ["pdf", null, null]],
    [{ url: "not a url", filename: "/d/setup" }, [null, null, null]],
    [{ url: undefined, filename: undefined }, [null, null, null]],
    [{ url: "https://x.example/mp3.com", filename: "/d/out.app" }, [null, null, null]]
  ];
  for (const [fields, [addressExtension, fileExtension, innerExtension]] of cases) {
    assert.deepEqual(watch.observeDownload(fields), { addressExtension, fileExtension, innerExtension }, JSON.stringify(fields));
  }
});

// --- Which page started it -------------------------------------------------------

test("a tab's answer is checked and rebuilt", async () => {
  const watch = await freshModule();
  assert.deepEqual(watch.pressFromReply(pressed(120)), { ageMs: 120, kind: "pointer", tagName: "a", startedAt: PAGE_STARTED_AT });
  assert.deepEqual(watch.pressFromReply(pressed(40, null, "key")), { ageMs: 40, kind: "key", tagName: null, startedAt: PAGE_STARTED_AT });

  const bad = [
    undefined,
    { type: "other", press: pressed(1).press },
    { type: "download-press", press: null },
    { ...pressed(5001) },
    { ...pressed(-1) },
    { ...pressed(1.5) },
    { type: "download-press", press: { ...pressed(1).press, kind: "touch" } },
    { type: "download-press", press: { ...pressed(1).press, tagName: "<img src=x>" } },
    { type: "download-press", press: { ...pressed(1).press, startedAt: "today" } }
  ];
  for (const reply of bad) {
    assert.equal(watch.pressFromReply(reply), null, JSON.stringify(reply));
  }
  const extra = watch.pressFromReply({ type: "download-press", press: { ...pressed(1).press, filename: "/home/alice/x.exe" } });
  assert.deepEqual(Object.keys(extra).sort(), ["ageMs", "kind", "startedAt", "tagName"]);
});

test("exactly one tab with a recent press places the download; none, or two, don't", async () => {
  const watch = await freshModule();
  const one = { tabId: 3, press: watch.pressFromReply(pressed(120)) };
  const quiet = { tabId: 4, press: null };

  assert.deepEqual(watch.choosePlacement([quiet, one]), {
    tabId: 3,
    startedAt: PAGE_STARTED_AT,
    press: { ageMs: 120, kind: "pointer", tagName: "a" }
  });
  assert.equal(watch.choosePlacement([quiet]), null);
  assert.equal(watch.choosePlacement([one, { ...one, tabId: 5 }]), null);
});

test("tabs are asked active first, top frame only, at most 50, never in a private window", async () => {
  const watch = await freshModule();
  tabList = [
    ...Array.from({ length: 60 }, (_, i) => ({ id: 100 + i, active: false })),
    { id: 7, active: true },
    { id: 8, active: true, incognito: true }
  ];
  await watch.askTabs();

  const asked = logged.map(([, tabId]) => tabId);
  assert.equal(asked.length, 50);
  assert.equal(asked[0], 7, "the active tab first");
  assert.ok(!asked.includes(8), "not a private window");
  for (const [, , message, options] of logged) {
    assert.deepEqual(message, { type: "download-press-query" });
    assert.deepEqual(options, { frameId: 0 });
  }
});

// The answers' wait (decision 0024: 2,000 ms, from 500) runs on Node's mock
// timers, so these tests don't wait in real time. setImmediate stays real,
// to let the worker's promises settle between ticks.
const settle = () => new Promise((resolve) => setImmediate(resolve));
const answerAfter = (ms, reply) => () => new Promise((resolve) => setTimeout(() => resolve(reply), ms));

test("a tab that can't be reached is no answer, at once", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const watch = await freshModule();
  tabList = [{ id: 7, active: true }, { id: 9 }];
  tabReplies = {
    7: () => Promise.reject(new Error("Could not establish connection. Receiving end does not exist.")),
    9: pressed(30)
  };
  const answers = await watch.askTabs();
  assert.deepEqual(watch.choosePlacement(answers)?.tabId, 9);
});

test("an answer that takes 1,900 ms still counts (headed Brave took 550 to 561 ms)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const watch = await freshModule();
  tabReplies = { 7: answerAfter(1900, pressed(25)) };
  const asking = watch.askTabs();
  await settle();
  t.mock.timers.tick(1900);
  await settle();

  assert.deepEqual(watch.choosePlacement(await asking)?.tabId, 7);
});

test("the question ends at 2,000 ms, for every tab at once, and a later answer is no answer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const watch = await freshModule();
  tabList = [{ id: 7, active: true }, { id: 8 }, { id: 9 }];
  tabReplies = {
    7: () => new Promise(() => {}),
    8: answerAfter(2100, pressed(40)),
    9: pressed(30)
  };
  let done = false;
  const asking = watch.askTabs().then((answers) => {
    done = true;
    return answers;
  });
  await settle();
  t.mock.timers.tick(1999);
  await settle();
  assert.equal(done, false, "still waiting at 1,999 ms");

  t.mock.timers.tick(1);
  await settle();
  assert.equal(done, true, "done at 2,000 ms");
  const answers = await asking;
  assert.deepEqual(answers.map(({ tabId, press }) => [tabId, press !== null]), [[7, false], [8, false], [9, true]]);
  assert.deepEqual(watch.choosePlacement(answers)?.tabId, 9);
});

// --- The events -------------------------------------------------------------------

test("a finished download is checked: counted, and a finding kept with where it started", async () => {
  const watch = await freshModule();
  tabReplies = { 7: pressed(120) };
  await download(watch, {});

  assert.equal(stored["downloads:checked"], 1);
  assert.equal(stored["downloads:findings"].length, 1);
  const [record] = stored["downloads:findings"];
  assert.equal(record.id, 1);
  assert.deepEqual(record.observation, { addressExtension: "mp4", fileExtension: "exe", innerExtension: null });
  assert.deepEqual(record.placement, { tabId: 7, startedAt: PAGE_STARTED_AT, press: { ageMs: 120, kind: "pointer", tagName: "a" } });
  assert.deepEqual(stored["downloads:pending"], [], "dropped when it finished");
});

test("a download with nothing to report is counted and not kept", async () => {
  const watch = await freshModule();
  await download(watch, { url: "https://x.example/get?id=7", filename: "/d/setup.exe" });
  assert.equal(stored["downloads:checked"], 1);
  assert.equal(stored["downloads:findings"], undefined);
});

test("a completed download is checked once: later changes to it don't count it again", async () => {
  const watch = await freshModule();
  await download(watch, { id: 5 });
  for (const delta of [{ id: 5, exists: { previous: true, current: false } }, { id: 5, filename: { current: "/d/x.exe" } }]) {
    await watch.inDownloadQueue(() => watch.handleDownloadChanged(delta));
  }
  assert.equal(stored["downloads:checked"], 1);
  assert.equal(stored["downloads:findings"].length, 1);
});

test("only a completed download is checked, and never one in a private window", async () => {
  const watch = await freshModule();
  items.push(item({ id: 2, state: "interrupted" }), item({ id: 3, incognito: true }));
  for (const delta of [
    { id: 1, filename: { current: "/d/a.exe" } },
    { id: 2, state: { current: "interrupted" } },
    { id: 2, state: { current: "complete" } }, // search() says it isn't
    { id: 3, state: { current: "complete" } },
    { id: 99, state: { current: "complete" } }
  ]) {
    await watch.inDownloadQueue(() => watch.handleDownloadChanged(delta));
  }
  assert.equal(stored["downloads:checked"], undefined);

  await watch.inDownloadQueue(() => watch.handleDownloadCreated(item({ id: 4, incognito: true })));
  assert.deepEqual(logged, [], "a private download doesn't ask the tabs");
});

// Decision 0014 §5: saving a report must not change the next report. A
// blob: address carries its creator's origin, and only this extension's
// pages have ours.
test("a report saved from the dashboard or the report page isn't checked or counted, and no tab is asked about it", async () => {
  const watch = await freshModule();
  const ours = `blob:chrome-extension://${FAKE_EXTENSION_ID}/0b1c2d3e-0000-4000-8000-000000000001`;
  await download(watch, { id: 11, url: ours, filename: "/d/websentinel-session-activity.pdf" });
  assert.equal(stored["downloads:checked"], undefined);
  assert.equal(stored["downloads:pending"], undefined);
  assert.deepEqual(logged, [], "no tab asked");

  for (const [id, url] of [
    [12, "blob:chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba/0b1c2d3e-0000-4000-8000-000000000002"],
    [13, "blob:http://localhost:8000/0b1c2d3e-0000-4000-8000-000000000003"],
    [14, `https://example.org/blob:chrome-extension://${FAKE_EXTENSION_ID}/x`],
    [15, `blob:chrome-extension://${FAKE_EXTENSION_ID}x/0b1c2d3e`]
  ]) {
    await download(watch, { id, url, filename: "/d/report.txt" });
  }
  assert.equal(stored["downloads:checked"], 4, "another extension's, a page's, and look-alikes are checked");
  assert.equal(watch.isOwnReport({ url: ours }), true);
  assert.equal(watch.isOwnReport({}), false);
});

test("where it started survives a worker restart between the two events", async () => {
  tabReplies = { 7: pressed(80) };
  const before = await freshModule();
  items.push(item({}));
  await before.inDownloadQueue(() => before.handleDownloadCreated(item({ state: "in_progress", filename: "" })));

  const after = await freshModule(); // a new worker: memory empty, storage kept
  await after.inDownloadQueue(() => after.handleDownloadChanged({ id: 1, state: { current: "complete" } }));
  assert.equal(stored["downloads:findings"][0].placement.tabId, 7);
});

test("at most 20 findings are kept, newest last", async () => {
  const watch = await freshModule();
  for (let id = 1; id <= 25; id++) {
    await download(watch, { id });
  }
  assert.equal(stored["downloads:checked"], 25);
  assert.deepEqual(stored["downloads:findings"].map((record) => record.id), Array.from({ length: 20 }, (_, i) => i + 6));
});

// --- Starting, and the permission ----------------------------------------------------

test("listeners are registered once, at start if the API is there, or when the permission arrives", async () => {
  const watch = await freshModule();
  watch.startDownloadChecks();
  assert.equal(listeners.created.length, 1);
  assert.equal(listeners.changed.length, 1);
  for (const listener of listeners.added) listener({ permissions: ["downloads"] });
  assert.equal(listeners.created.length, 1, "not twice");

  fakeChrome();
  const downloadsApi = globalThis.chrome.downloads;
  delete globalThis.chrome.downloads;
  const later = await freshModule();
  later.startDownloadChecks();
  assert.equal(listeners.created.length, 0, "no API yet");
  globalThis.chrome.downloads = downloadsApi;
  for (const listener of listeners.added) listener({ permissions: ["tabs"] });
  assert.equal(listeners.created.length, 0, "another permission");
  for (const listener of listeners.added) listener({ permissions: ["downloads"] });
  assert.equal(listeners.created.length, 1);
});

test("giving the permission back clears what was kept", async () => {
  const watch = await freshModule();
  watch.startDownloadChecks();
  await download(watch, {});
  for (const listener of listeners.removed) listener({ permissions: ["downloads"] });
  await watch.inDownloadQueue(() => {});
  assert.deepEqual(stored, {});
});

// --- What the popup and the page scan read ------------------------------------------------

test("the popup gets the findings newest first, without the press, and whether each file is still there", async () => {
  const watch = await freshModule();
  tabReplies = { 7: pressed(120) };
  await download(watch, { id: 1 });
  await download(watch, { id: 2, url: "https://x.example/r", filename: "/d/report.pdf.exe", exists: false });
  await download(watch, { id: 3, url: "https://x.example/get", filename: "/d/setup.exe" });

  const reply = await watch.answerDownloadChecks();
  assert.equal(reply.enabled, true);
  assert.equal(reply.checked, 3);
  assert.deepEqual(reply.findings.map(({ id, exists }) => [id, exists]), [[2, false], [1, true]]);
  assert.match(reply.findings[1].finding.reasons[0], /^The download's address ends in "\.mp4"/, "no press line in the Downloads section");

  granted = false;
  assert.deepEqual(await watch.answerDownloadChecks(), { type: "download-checks", enabled: false });
});

test("the page scan gets only the downloads placed on that tab's current page", async () => {
  const watch = await freshModule();
  tabReplies = { 7: pressed(120) };
  await download(watch, { id: 1 });
  tabReplies = { 7: { type: "download-press", press: null } };
  await download(watch, { id: 2 });

  assert.deepEqual(await watch.placedOnPage(7, PAGE_STARTED_AT), [
    { addressExtension: "mp4", fileExtension: "exe", innerExtension: null, press: { ageMs: 120, kind: "pointer", tagName: "a" } }
  ]);
  assert.deepEqual(await watch.placedOnPage(7, PAGE_STARTED_AT + 1), [], "a later page in the same tab");
  assert.deepEqual(await watch.placedOnPage(8, PAGE_STARTED_AT), []);
});

// Decision 0012 §6: nothing a server, a page or the file system chose is kept.
test("a hostile download leaves none of its strings in storage, messages or the console", async () => {
  const watch = await freshModule();
  const warn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    tabReplies = { 7: { type: "download-press", press: { ...pressed(10).press, note: "MARKUP<script>" } } };
    await download(watch, {
      url: "https://alice:pw@evil.example/secret-report.pdf?token=abc#x",
      filename: "C:\\Users\\alice\\Downloads\\secret-report.pdf.exe",
      mime: "application/x-msdownload",
      referrer: "https://evil.example/page?session=1",
      danger: "../../x",
      byExtensionName: "<b>MARKUP</b>"
    });
    await watch.answerDownloadChecks();
  } finally {
    console.warn = warn;
  }
  const everything = JSON.stringify([stored, logged, warnings]);
  for (const text of ["alice", "secret-report", "evil.example", "token", "pw@", "msdownload", "Users", "Downloads", "MARKUP", "session=", "../"]) {
    assert.ok(!everything.includes(text), text);
  }
  assert.equal(stored["downloads:findings"].length, 1, "the finding is still kept");
});

// --- The page's answer (scanner/download-press-reply.js) ---------------------------

function page({ now = 0 } = {}) {
  const clock = { now };
  const messageListeners = [];
  const windowListeners = {};
  const sandbox = loadScannerScripts({
    location: new URL("https://site.example/"),
    performance: { now: () => clock.now, timeOrigin: PAGE_STARTED_AT },
    document: fakeDocument({ url: "https://site.example/" }),
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener: (listener) => messageListeners.push(listener) } } },
    window: { addEventListener: (type, listener) => (windowListeners[type] ??= []).push(listener) }
  });
  const element = (tag) => Object.assign(new FakeElement(), { __tagName: tag, __attributes: tag === "A" ? { href: "/x" } : {} });
  return {
    clock,
    press(type, path) {
      const event = Object.assign(new FakeEvent(), { type, isTrusted: true, button: 0, __path: path.map(element) });
      for (const listener of windowListeners[type] ?? []) listener(event);
    },
    ask(sender = { id: FAKE_EXTENSION_ID }, message = { type: "download-press-query" }) {
      let reply;
      for (const listener of messageListeners) listener(message, sender, (value) => (reply = JSON.parse(JSON.stringify(value))));
      return reply;
    }
  };
}

test("the page answers with its last press only within 5 seconds, and names a link for a click inside one", () => {
  const tab = page();
  assert.deepEqual(tab.ask(), { type: "download-press", press: null }, "no press yet");

  tab.clock.now = 1000;
  tab.press("pointerdown", ["SPAN", "A"]);
  tab.clock.now = 1120.4;
  assert.deepEqual(tab.ask(), { type: "download-press", press: { ageMs: 120, kind: "pointer", tagName: "a", startedAt: PAGE_STARTED_AT } });

  tab.clock.now = 6001;
  assert.deepEqual(tab.ask(), { type: "download-press", press: null }, "older than 5 s");
});

test("only this extension can ask, and only the download question is answered", () => {
  const tab = page();
  tab.press("pointerdown", ["A"]);
  assert.equal(tab.ask({ id: "another-extension" }), undefined);
  assert.equal(tab.ask(undefined, { type: "scan-page" }), undefined);
});

test("the page's window and the rule's are the same number", async () => {
  const { DOWNLOAD_PRESS_WINDOW_MS } = await import("../extension/detection/download-type-mismatch-rule.js");
  const source = readFileSync(new URL("../extension/scanner/download-press-reply.js", import.meta.url), "utf8");
  assert.ok(source.includes(`const WINDOW_MS = ${DOWNLOAD_PRESS_WINDOW_MS};`));
});

// Tests for the dashboard page (decision 0013 §5; Lessons 10.16.1-10.16.3):
// extension/dashboard/dashboard.js and its sections on the fake page, with
// the real popup/presentation.js and a fake chrome; a static scan of what
// the dashboard's files may call; and open-dashboard.js's lock and wait.
// The real page, its policy and its layout are the Brave check's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { resolveObjectURL } from "node:buffer";
import { fakePage, loadPage } from "./helpers/fake-page.js";
import { createActivityEvent } from "../extension/models/activity-event.js";
import { askWorkerGlobals, limitClock } from "./helpers/ask-worker.js";

const ROOT = new URL("../extension/", import.meta.url);
const DASHBOARD = new URL("dashboard/dashboard.js", ROOT).href;
const PRESENTATION = readFileSync(new URL("popup/presentation.js", ROOT), "utf8");
const ev = (type, details, timestamp) => ({ ...createActivityEvent(type, details, timestamp) });
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

// One window for every load: the section module is loaded once and keeps
// the listener it registered on the first window.
const sharedWindow = {
  listeners: {},
  addEventListener(type, listener) {
    (this.listeners[type] ??= []).push(listener);
  },
  fire(type) {
    for (const listener of this.listeners[type] ?? []) listener({ type });
  }
};

async function openDashboard({ session = {}, local = {}, downloads = { type: "download-checks", enabled: false }, granted = false, hash = "", failingRead = false, clipboard = { writes: [], fail: false }, clock } = {}) {
  const page = fakePage({ nav: "nav", main: "main", view: "div", status: "p", "load-error": "p", announce: "p", "skip-link": "button" });
  Object.assign(page.document, { addEventListener() {}, hidden: false, title: "" });
  const presentation = vm.createContext({ document: page.document });
  vm.runInContext(PRESENTATION, presentation);

  const sent = [];
  const storageListeners = [];
  const calls = { opened: 0, shown: [], tabs: [] };
  const location = { hash };
  const chrome = {
    storage: {
      session: {
        get: async (key) => {
          if (failingRead) throw new Error("MARKER-ERROR");
          return key === null ? structuredClone(session) : {};
        }
      },
      local: {
        get: async (keys) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter((key) => key in local).map((key) => [key, structuredClone(local[key])]))
      },
      onChanged: { addListener: (listener) => storageListeners.push(listener) }
    },
    permissions: { contains: async () => granted, onAdded: { addListener() {} }, onRemoved: { addListener() {} } },
    runtime: {
      sendMessage: async (message) => {
        sent.push(message);
        if (message.type === "download-checks") return downloads;
        if (message.type === "clear-activity") {
          const cleared = Object.keys(session).filter((key) => key.startsWith("activity:")).length;
          for (const key of Object.keys(session)) if (key.startsWith("activity:")) delete session[key];
          return { type: "activity-cleared", cleared };
        }
        return undefined;
      },
      openOptionsPage: async () => {
        calls.opened += 1;
      },
      getURL: (path) => `chrome-extension://websentinel-id/${path}`
    },
    tabs: { create: async (options) => calls.tabs.push(options) },
    downloads: { show: (id) => calls.shown.push(id) }
  };

  const module = await loadPage(DASHBOARD, {
    document: page.document,
    window: sharedWindow,
    location,
    chrome,
    // ask-worker.js, which dashboard.html loads first (decision 0035).
    ...askWorkerGlobals(chrome, clock),
    FINDING_TYPE_LABELS: vm.runInContext("FINDING_TYPE_LABELS", presentation),
    describeFindingType: presentation.describeFindingType,
    describeFindingContext: presentation.describeFindingContext,
    createSeverityBadge: presentation.createSeverityBadge,
    describeDownloadChecks: presentation.describeDownloadChecks,
    navigator: {
      clipboard: {
        writeText: async (text) => {
          if (clipboard.fail) throw new DOMException("MARKER Document is not focused.", "NotAllowedError");
          clipboard.writes.push(text);
        }
      }
    }
  });
  if (clock?.onStart) clock.onStart(page);
  await module.dashboardShown;

  const view = page.byId.view;
  const find = (predicate) => view.descendants().find(predicate);
  return {
    page,
    module,
    session,
    sent,
    calls,
    view: () => view.text,
    heading: () => view.children[0]?.textContent,
    navLinks: () => page.byId.nav.descendants().filter((node) => node.tagName === "A"),
    button: (text) => find((node) => node.tagName === "BUTTON" && node.textContent === text),
    checkbox: () => find((node) => node.tagName === "INPUT"),
    radio: (name, value) => find((node) => node.tagName === "INPUT" && node.name === name && node.value === value),
    select: () => find((node) => node.tagName === "SELECT"),
    reportText: () => find((node) => node.tagName === "PRE")?.textContent ?? null,
    focused: () => page.focused,
    announced: () => page.byId.announce.textContent,
    route: (next) => {
      location.hash = next;
      sharedWindow.fire("hashchange");
    },
    storageChange: (changes, area) => storageListeners.forEach((listener) => listener(changes, area))
  };
}

const ACTIVITY = {
  "activity:12": [
    ev("scan-completed", { elementCount: 30, linkCount: 4, buttonCount: 2, formCount: 1, iframeCount: 0, riskScore: 25 }, 1000),
    ev("finding-created", { findingType: "text-destination-mismatch", findingSeverity: "medium", source: "scan" }, 1000),
    ev("element-inspected", { tagName: "a", destinationCategory: "cross-origin", urlSignalCount: 1, findingCount: 0 }, 2000)
  ],
  "scan:12": { kept: true }
};

test("the page: its own policy, no inline script, and the section scripts it needs", () => {
  const html = readFileSync(new URL("dashboard/dashboard.html", ROOT), "utf8");
  assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'"/);
  assert.equal((html.match(/<script(?![^>]*\bsrc=)/g) ?? []).length, 0, "no inline script");
  assert.doesNotMatch(html, /\son[a-z]+=/i, "no inline handler");
  assert.doesNotMatch(html, /(src|href)="https?:/, "no outside reference");
  assert.ok(html.indexOf("../popup/presentation.js") < html.indexOf('type="module" src="dashboard.js"'));
});

test("it opens on Overview, with eight sections in the navigation", async () => {
  const dashboard = await openDashboard();
  assert.deepEqual(dashboard.navLinks().map((link) => link.textContent), ["Overview", "Scans", "Findings", "Inspections", "Activity", "Downloads", "Reports", "Settings"]);
  assert.equal(dashboard.heading(), "Overview");
  assert.equal(dashboard.navLinks()[0].attributes["aria-current"], "page");
  assert.match(dashboard.view(), /The activity record is empty\. Scan a page or inspect an element/);
  assert.match(dashboard.view(), /no finding doesn't mean a page is safe/);
});

test("Overview counts what was recorded, and what's kept", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY) });
  const text = dashboard.view();
  for (const fragment of ["Tabs with recorded activity 1", "Scans 1", "Elements inspected 1", "Finding events 1", "Finding events: medium 1", "3 events in 1 tab", "Scan reports 1 tab"]) {
    assert.ok(text.includes(fragment), fragment);
  }
  assert.doesNotMatch(text, /risk word|Risky|Safe\b/);
  // They count events, as the reports say (decision 0017 A).
  assert.doesNotMatch(text, /Findings 1|Findings: medium/);
});

test("each section draws from the same record", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/scans" });
  assert.match(dashboard.view(), /Tab 12 1 30 4 2 1 0 25\/100/);

  dashboard.route("#/findings");
  assert.match(dashboard.view(), /Link text names a different site Medium 1 0 1/);
  assert.match(dashboard.view(), /Finding events in the activity record, by name and level\./);
  assert.match(dashboard.view(), /Finding events by name and level/);
  assert.match(dashboard.view(), /Links that show one site and go to another/);

  dashboard.route("#/inspections");
  assert.match(dashboard.view(), /Elements inspected: 1\./);
  assert.match(dashboard.view(), /A different site 1/);

  dashboard.route("#/activity");
  assert.match(dashboard.view(), /An element was inspected \(Link\)\. Destination: A different site\. 0 findings\./);
  assert.match(dashboard.view(), /A scan found: Link text names a different site \(Medium\)\./);
  assert.match(dashboard.view(), /A scan checked 30 parts of the page, including 4 links, 2 buttons, 1 form and 0 embedded frames\. Risk score: 25\/100\./);
});

test("hostile stored data shows as \"Other …\", never as itself", async () => {
  const session = {
    "activity:5": [
      { type: "element-inspected", details: { tagName: "<img src=x onerror=window.__pwn=1>", destinationCategory: "constructor" } },
      { type: "finding-created", level: "notable", details: { findingType: "__proto__", findingSeverity: "<b>critical</b>", source: "scan" } }
    ]
  };
  const dashboard = await openDashboard({ session, hash: "#/activity" });
  const text = dashboard.view();
  for (const needle of ["<", "onerror", "__pwn", "constructor", "__proto__", "critical"]) {
    assert.ok(!text.includes(needle), needle);
  }
  assert.match(text, /Other element/);
  assert.match(text, /Other finding type \(Other level\)/);
});

test("an unknown or hostile route shows Overview", async () => {
  const dashboard = await openDashboard({ hash: "#/constructor" });
  for (const hash of ["#/constructor", "#/__proto__", "#/toString", "#/<img src=x>", "#/", `#/${"a".repeat(5000)}`, "#nope", ""]) {
    dashboard.route(hash);
    assert.equal(dashboard.heading(), "Overview", hash);
  }
});

test("a route change moves focus to the new heading", async () => {
  const dashboard = await openDashboard();
  dashboard.route("#/settings");
  assert.equal(dashboard.focused()?.tagName, "H1");
  assert.equal(dashboard.focused()?.textContent, "Settings");
});

test("clearing takes two steps, starts on Cancel, and goes through the worker", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/activity" });

  await dashboard.button("Clear activity").dispatch("click");
  assert.match(dashboard.view(), /Clear 3 events from 1 tab\? This can't be undone\./);
  assert.equal(dashboard.focused()?.textContent, "Cancel", "the safe choice has focus");
  await dashboard.button("Cancel").dispatch("click");
  assert.equal(dashboard.focused()?.textContent, "Clear activity");
  assert.equal(dashboard.sent.filter((m) => m.type === "clear-activity").length, 0);

  await dashboard.button("Clear activity").dispatch("click");
  await dashboard.button("Yes, clear activity").dispatch("click");
  assert.deepEqual(dashboard.sent.filter((m) => m.type === "clear-activity"), [{ type: "clear-activity" }]);
  assert.equal(dashboard.announced(), "Cleared the activity record for 1 tab.");
});

// After a clear (or a closed tab) the session did record things, so every
// section describes what the record holds now (Brave check, 2026-10-26).
test("after a clear, each section says the record holds nothing, not that nothing happened", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/activity" });
  await dashboard.button("Clear activity").dispatch("click");
  await dashboard.button("Yes, clear activity").dispatch("click");
  dashboard.storageChange({ "activity:12": {} }, "session");
  await settle(300);

  const expected = {
    "#/activity": "The activity record is empty.",
    "#/overview": "The activity record is empty.",
    "#/scans": "The activity record holds no scan.",
    "#/findings": "The activity record holds no finding.",
    "#/inspections": "The activity record holds no inspection."
  };
  for (const [hash, sentence] of Object.entries(expected)) {
    dashboard.route(hash);
    assert.ok(dashboard.view().includes(sentence), hash);
    assert.doesNotMatch(dashboard.view(), /has been recorded|has been inspected|in this (browser )?session/, hash);
  }

  dashboard.route("#/activity");
  dashboard.checkbox().checked = true;
  await dashboard.checkbox().dispatch("change");
  assert.ok(dashboard.view().includes("The activity record holds no finding."));
  dashboard.checkbox().checked = false;
  await dashboard.checkbox().dispatch("change");
});

test("leaving the section cancels a clear waiting for its second step", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/activity" });
  await dashboard.button("Clear activity").dispatch("click");
  dashboard.route("#/overview");
  dashboard.route("#/activity");
  assert.ok(dashboard.button("Clear activity"), "the question is gone");
  assert.equal(dashboard.button("Yes, clear activity"), undefined);
});

test("a refresh keeps focus on the same control", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/activity" });
  dashboard.checkbox().focus();
  dashboard.session["activity:13"] = [ev("scan-completed", {}, 3000)];
  dashboard.storageChange({ "activity:13": {} }, "session");
  await settle(300);
  assert.match(dashboard.view(), /Tab 13/, "it redrew");
  assert.equal(dashboard.focused()?.dataset.focusKey, "notable-only");
  assert.equal(dashboard.focused(), dashboard.checkbox(), "the new checkbox, not the old one");
});

test("the findings-only filter", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/activity" });
  const box = dashboard.checkbox();
  box.checked = true;
  await box.dispatch("change");
  assert.doesNotMatch(dashboard.view(), /A scan checked/);
  assert.match(dashboard.view(), /A scan found/);
  dashboard.checkbox().checked = false;
  await dashboard.checkbox().dispatch("change");
});

test("Downloads: off, with Open settings; on, with each finding and Show in folder", async () => {
  const off = await openDashboard({ hash: "#/downloads" });
  assert.match(off.view(), /Download checks are off\./);
  await off.button("Open settings").dispatch("click");
  assert.equal(off.calls.opened, 1);

  const finding = {
    type: "download-type-mismatch",
    severity: "medium",
    score: 25,
    reasons: ['The download\'s address ends in ".mp4", which is an audio or video file, but the file that arrived ends in ".exe", which is a program or installer.'],
    count: 1
  };
  const on = await openDashboard({
    hash: "#/downloads",
    downloads: { type: "download-checks", enabled: true, checked: 3, findings: [{ id: 9, at: 1000, exists: true, finding }, { id: 8, at: 900, exists: false, finding }] }
  });
  assert.ok(on.view().includes("Checked 3 downloads since the browser or WebSentinel last started, or the checks were turned on."));
  assert.doesNotMatch(on.view(), /None was/, "not with findings listed");
  assert.match(on.view(), /Severity: Medium/);
  assert.match(on.view(), /Downloaded file doesn't match its name or address/);
  const buttons = on.view().match(/Show in folder/g) ?? [];
  assert.equal(buttons.length, 1, "only where the file is still there");
  await on.button("Show in folder").dispatch("click");
  assert.deepEqual(on.calls.shown, [9]);
});

// Brave check, 2026-10-26: with nothing checked it said "Checked 0
// downloads" and then "None was a different kind of file", about nothing.
// Decision 0047 §4.1: Check a file is there whether the checks are on, off
// or unread, and opens the file check in a new tab.
test("Downloads offers Check a file in every state", async () => {
  for (const downloads of [
    { type: "download-checks", enabled: false },
    { type: "download-checks", enabled: true, checked: 0, findings: [] },
    undefined
  ]) {
    const dashboard = await openDashboard({ hash: "#/downloads", downloads });
    const button = dashboard.button("Check a file");
    assert.ok(button, JSON.stringify(downloads));
    assert.ok(dashboard.view().includes("Choose a file on this computer to check what it is. It isn't sent anywhere."));
    await button.dispatch("click");
    assert.deepEqual(dashboard.calls.tabs, [{ url: "chrome-extension://websentinel-id/file-check/file-check.html" }]);
    assert.equal(dashboard.announced(), "The file check was opened in a new tab.");
  }
});

test("Downloads: none checked is one sentence, in the popup's words", async () => {
  const dashboard = await openDashboard({ hash: "#/downloads", downloads: { type: "download-checks", enabled: true, checked: 0, findings: [] } });
  assert.ok(dashboard.view().includes("No download has been checked since the browser or WebSentinel last started, or the checks were turned on."));
  assert.doesNotMatch(dashboard.view(), /Checked 0|None was/);

  const three = await openDashboard({ hash: "#/downloads", downloads: { type: "download-checks", enabled: true, checked: 3, findings: [] } });
  assert.ok(three.view().includes("Checked 3 downloads since the browser or WebSentinel last started, or the checks were turned on. None was a different kind of file"));
});

test("Downloads says a saved report isn't counted there", async () => {
  const dashboard = await openDashboard({ hash: "#/downloads", downloads: { type: "download-checks", enabled: true, checked: 0, findings: [] } });
  assert.match(dashboard.view(), /A report saved from WebSentinel isn't counted here\./);
});

// --- Reports (decision 0014 §5) ------------------------------------------------
// The section keeps its choice between draws, and the module is loaded once
// for the whole file, so each test sets the choice it needs first.

async function chooseReport(dashboard, kind, format) {
  for (const [name, value] of [["report-kind", kind], ["report-format", format]]) {
    const input = dashboard.radio(name, value);
    if (!input.checked) {
      input.checked = true;
      await input.dispatch("change");
    }
  }
}

test("Reports: the chosen report as text in its own region, with Copy, Save and the notice", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/reports" });
  await chooseReport(dashboard, "session-activity", "text");

  const text = dashboard.reportText();
  assert.ok(text.startsWith("Session Activity Report\n=======================\n\nData read: "));
  assert.match(text, /\n  - Events held: 3\n/);
  assert.match(text, /\n  - Link text names a different site, Medium: 1\n/);
  assert.ok(dashboard.button("Copy report text") && dashboard.button("Save report file"));
  assert.match(dashboard.view(), /A report holds counts and fixed labels, never a page address, a page title, a file name or anything you typed\. WebSentinel sends nothing anywhere\./);

  const region = dashboard.page.byId.view.descendants().find((node) => node.dataset?.focusKey === "report-text");
  assert.equal(region.attributes.role, "region");
  assert.equal(region.attributes["aria-label"], "Report text, plain text");
  assert.equal(region.children[0].tagName, "PRE");
  assert.equal(region.children[0].children.length, 0, "text only, never parsed");
});

test("Copy writes the string the preview was drawn from and says so; a failure says a fixed sentence", async () => {
  const clipboard = { writes: [], fail: false };
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/reports", clipboard });
  await chooseReport(dashboard, "session-activity", "markdown");

  const drawn = dashboard.reportText();
  dashboard.page.byId.view.descendants().find((node) => node.tagName === "PRE").textContent = "X";
  await dashboard.button("Copy report text").dispatch("click");
  assert.deepEqual(clipboard.writes, [drawn], "the drawn string, not the page");
  assert.equal(dashboard.announced(), "Report text copied to the clipboard.");
  assert.match(dashboard.view(), /Report text copied to the clipboard\./);

  clipboard.fail = true;
  await dashboard.button("Copy report text").dispatch("click");
  assert.equal(dashboard.announced(), "The report text couldn't be copied. Click in this page and try again, or save it as a file.");
  assert.doesNotMatch(dashboard.view(), /MARKER|NotAllowed/);
});

// The only test in this file that saves through the page (see above).
test("Save hands the browser the file through a link, once a second, and says the browser was asked", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/reports" });
  await chooseReport(dashboard, "tab-activity", "pdf");

  assert.match(dashboard.view(), /The PDF holds this same report, laid out on A4 pages\. Copy copies the text shown here\./);
  assert.ok(dashboard.reportText().startsWith("Tab Activity Report\n"), "a PDF shows its plain text");
  await dashboard.button("Save report file").dispatch("click");
  await dashboard.button("Save report file").dispatch("click");

  const clicks = dashboard.page.clicks ?? [];
  assert.equal(clicks.length, 1, "a double press saves once");
  assert.deepEqual([clicks[0].tagName, clicks[0].download], ["A", "websentinel-tab-activity.pdf"]);
  assert.ok(clicks[0].href.startsWith("blob:"));
  const saved = await resolveObjectURL(clicks[0].href).text();
  assert.ok(saved.startsWith("%PDF-1.4\n") && saved.includes("(Tab Activity Report) Tj"));
  assert.equal(dashboard.announced(), "The browser was asked to save the report. It saves it as it saves other downloads, so it may ask you where.");
});

test("a new choice clears the sentence and says what's shown; the choice and focus survive a refresh", async () => {
  const dashboard = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/reports" });
  await chooseReport(dashboard, "session-activity", "text");
  await dashboard.button("Copy report text").dispatch("click");
  assert.match(dashboard.view(), /Report text copied to the clipboard\./);
  dashboard.storageChange({ "activity:12": {} }, "session");
  await settle(300);
  assert.match(dashboard.view(), /Report text copied to the clipboard\./, "kept across a refresh");

  await chooseReport(dashboard, "session-activity", "markdown");
  assert.doesNotMatch(dashboard.view(), /copied to the clipboard/);
  assert.equal(dashboard.announced(), "Showing the Session Activity Report as Markdown.");
  assert.equal(dashboard.focused()?.dataset.focusKey, "report-format:markdown");

  dashboard.storageChange({ "activity:12": {} }, "session");
  await settle(300);
  assert.equal(dashboard.radio("report-format", "markdown").checked, true);
  assert.equal(dashboard.focused()?.dataset.focusKey, "report-format:markdown");
  assert.ok(dashboard.reportText().startsWith("# Session Activity Report\n"));
});

test("Tab report: the picker lists tabs with events; with none, a sentence and no buttons", async () => {
  // Tab 12 has a stored scan, so it's named by its site (decision 0017 B).
  const session = {
    ...structuredClone(ACTIVITY),
    "activity:30": [ev("scan-completed", {}, 4000)],
    "scan:12": { scannedAt: 1, page: { host: "shop.example", protocol: "https:" }, counts: {}, findings: [], risk: { score: 0, contributions: [] } }
  };
  const dashboard = await openDashboard({ session, hash: "#/reports" });
  await chooseReport(dashboard, "tab-activity", "text");
  const select = dashboard.select();
  assert.deepEqual(select.children.map((option) => option.textContent), [
    "shop.example (newest scan), 3 events, tab 12",
    "A tab with no scan, 1 event, tab 30"
  ]);
  assert.doesNotMatch(dashboard.reportText(), /shop/, "the report itself holds no site (decision 0014)");
  assert.match(dashboard.reportText(), /Tab number: 12/);

  select.value = "30";
  await select.dispatch("change");
  assert.match(dashboard.reportText(), /Tab number: 30/);
  assert.equal(dashboard.announced(), "Showing the Tab Activity Report for tab 30 as plain text.");
  assert.equal(dashboard.focused()?.dataset.focusKey, "report-tab");

  const empty = await openDashboard({ hash: "#/reports" });
  assert.match(empty.view(), /No tab has anything in the activity record yet\./);
  assert.equal(empty.button("Copy report text"), undefined);
  assert.equal(empty.button("Save report file"), undefined);
  assert.equal(empty.reportText(), null);
  await chooseReport(empty, "session-activity", "text");
});

// Decision 0015 §5: the third kind, from each tab's stored scan.
test("Reports: the Page Scan Report, for tabs with a stored scan, with its own notice", async () => {
  const scan = {
    scannedAt: 1,
    page: { host: "shop.example", protocol: "https:" },
    counts: { elements: 40, links: 5, buttons: 2, forms: 1, iframes: 0 },
    findings: [{ type: "text-destination-mismatch", severity: "medium", count: 1, reasons: ['The link text says "paypal.com", but the link goes to www.evil.example.'] }],
    risk: { score: 25, contributions: [{ type: "text-destination-mismatch", severity: "medium", points: 25 }] }
  };
  const dashboard = await openDashboard({ session: { ...structuredClone(ACTIVITY), "scan:12": scan }, hash: "#/reports" });
  await chooseReport(dashboard, "page-scan", "text");
  assert.deepEqual(dashboard.select().children.map((option) => option.textContent), ["shop.example, tab 12"]);
  assert.ok(dashboard.reportText().startsWith("Page Scan Report\n"));
  assert.ok(dashboard.reportText().includes("  - Site: shop[.]example\n"));
  assert.match(dashboard.view(), /This report holds the site's name, and the names and file names its findings quote from the page/);

  const none = await openDashboard({ hash: "#/reports" });
  assert.match(none.view(), /No tab has a scan yet\. Scan a page from the popup, and its report appears here\./);
  assert.equal(none.button("Save report file"), undefined);
  await chooseReport(none, "session-activity", "text");
});

// Found in decision 0017's Brave check: a tab chosen for the Tab Activity
// Report, with no stored scan, isn't in the Page Scan Report's list.
test("Reports: a chosen tab that isn't listed is named for what it lacks", async () => {
  const session = {
    ...structuredClone(ACTIVITY),
    "activity:30": [ev("scan-completed", {}, 4000)],
    "scan:12": { scannedAt: 1, page: { host: "shop.example", protocol: "https:" }, counts: {}, findings: [], risk: { score: 0, contributions: [] } }
  };
  const dashboard = await openDashboard({ session, hash: "#/reports" });
  await chooseReport(dashboard, "tab-activity", "text");
  const select = dashboard.select();
  select.value = "30";
  await select.dispatch("change");
  await chooseReport(dashboard, "page-scan", "text");
  assert.match(dashboard.view(), /The tab you chose has no stored scan, so another tab's scan is shown\./);
  assert.doesNotMatch(dashboard.view(), /nothing in the activity record now/);
  assert.deepEqual(dashboard.select().children.map((option) => option.textContent), ["shop.example, tab 12"]);

  // A tab chosen and then gone from the activity record: the activity sentence.
  const gone = await openDashboard({ session: structuredClone(ACTIVITY), hash: "#/reports" });
  await chooseReport(gone, "tab-activity", "text");
  gone.select().value = "99";
  await gone.select().dispatch("change");
  assert.match(gone.view(), /The tab you chose has nothing in the activity record now, so another tab is shown\./);
});

test("Settings: counts and states, never a site name", async () => {
  const dashboard = await openDashboard({ hash: "#/settings", local: { blockedSites: ["secret-site.example", "other.example"], blockedSiteAction: "stop" }, granted: true });
  const text = dashboard.view();
  assert.match(text, /Blocked sites 2 sites/);
  assert.match(text, /When you open a blocked site Stop it/);
  assert.match(text, /Download checks On/);
  assert.doesNotMatch(text, /secret-site|other\.example/);
});

test("a failed read says so in a fixed sentence, not the error", async () => {
  const warn = console.warn;
  console.warn = () => {};
  const dashboard = await openDashboard({ failingRead: true }).finally(() => (console.warn = warn));
  assert.equal(dashboard.page.byId["load-error"].textContent, "WebSentinel couldn't read what it has kept.");
  assert.doesNotMatch(dashboard.page.byId["load-error"].textContent, /MARKER/);
});

// --- What the dashboard's files may call (Lesson 10.16.1 §4, "What the
// dashboard never does"). A pattern scan, not a proof. -------------------

const DASHBOARD_DIR = new URL("dashboard/", ROOT);
const SOURCES = Object.fromEntries(
  readdirSync(DASHBOARD_DIR)
    .filter((name) => name.endsWith(".js"))
    .map((name) => [name, readFileSync(new URL(name, DASHBOARD_DIR), "utf8").replace(/\/\/.*$/gm, "")])
);

const FORBIDDEN = [
  ["an HTML sink", /\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write|srcdoc/],
  ["code from strings", /\beval\(|new Function\(|setTimeout\(\s*["'`]/],
  ["a network call", /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/],
  ["web storage", /localStorage|sessionStorage|indexedDB/],
  ["a storage write", /storage\.(session|local|sync)\.(set|remove|clear)\b/],
  ["a message listener", /onMessage|onConnect|runtime\.connect/]
];

test("no dashboard file has an HTML sink, a network call, web storage, a storage write or a listener", () => {
  for (const [name, source] of Object.entries(SOURCES)) {
    for (const [what, pattern] of FORBIDDEN) {
      assert.doesNotMatch(source, pattern, `${name}: ${what}`);
    }
  }
});

test("only dashboard-actions.js sends messages or opens anything, and open-dashboard.js only opens tabs", () => {
  for (const [name, source] of Object.entries(SOURCES)) {
    const calls = new Set(source.match(/chrome\.[a-zA-Z]+\.[a-zA-Z]+/g) ?? []);
    const allowed = {
      "dashboard-actions.js": ["chrome.runtime.sendMessage", "chrome.runtime.openOptionsPage", "chrome.downloads.show"],
      "dashboard-data.js": ["chrome.storage.session", "chrome.permissions.contains"],
      "dashboard.js": ["chrome.storage.onChanged", "chrome.permissions.onAdded", "chrome.permissions.onRemoved"],
      "open-dashboard.js": ["chrome.runtime.getContexts", "chrome.runtime.id", "chrome.runtime.getURL", "chrome.tabs.update", "chrome.windows.update", "chrome.tabs.create"]
    }[name] ?? [];
    for (const call of calls) {
      assert.ok(allowed.includes(call), `${name} calls ${call}`);
    }
  }
});

// Decision 0014 §7: the clipboard, a blob and a download link only in the
// actions file, and nothing anywhere reads the clipboard.
test("only dashboard-actions.js touches the clipboard, makes a blob or starts a download, and nothing reads the clipboard", () => {
  for (const [name, source] of Object.entries(SOURCES)) {
    assert.doesNotMatch(source, /readText|execCommand|clipboard\.read\b/, name);
    if (name === "dashboard-actions.js") continue;
    assert.doesNotMatch(source, /navigator\.clipboard|createObjectURL|new Blob|\.download\s*=|\.click\(\)/, name);
  }
  assert.match(SOURCES["dashboard-actions.js"], /navigator\.clipboard\.writeText\(text\)/);
});

test("Copy and Save on their own: refusals, the pause, and revoking the last blob at the next save", async () => {
  const page = fakePage({});
  const writes = [];
  const actions = await loadPage(new URL("dashboard/dashboard-actions.js", ROOT).href, {
    document: page.document,
    navigator: { clipboard: { writeText: async (text) => writes.push(text) } }
  });
  for (const text of ["", null, 5, {}]) assert.equal(await actions.copyReportText(text), false);
  assert.deepEqual(writes, [], "nothing written for those");
  assert.equal(await actions.copyReportText("Report\n"), true);

  const file = (content) => ({ content, fileName: "websentinel-session-activity.txt", mediaType: "text/plain;charset=utf-8" });
  for (const bad of [null, "x", { content: 1, fileName: "a", mediaType: "b" }, { content: "x", fileName: null, mediaType: "b" }]) {
    assert.equal(actions.saveReportFile(bad, 1_000_000), "failed");
  }
  assert.equal(page.clicks, undefined, "no link clicked for those");

  assert.equal(actions.saveReportFile(file("First\n"), 1_000_000), "started");
  const first = page.clicks[0].href;
  assert.equal(await resolveObjectURL(first).text(), "First\n");
  assert.equal(actions.saveReportFile(file("Second\n"), 1_000_000 + actions.SAVE_PAUSE_MS - 1), "busy");
  assert.ok(resolveObjectURL(first), "not revoked by a refused save");
  assert.equal(actions.saveReportFile(file("Second\n"), 1_000_000 + actions.SAVE_PAUSE_MS), "started");
  assert.equal(resolveObjectURL(first), undefined, "the last one revoked at the next save");
  assert.equal(await resolveObjectURL(page.clicks[1].href).text(), "Second\n");

  // A link that fails to click: its own blob is revoked, and the pause isn't taken.
  const failing = fakePage({});
  failing.document.createElement = () => ({ click() { throw new Error("MARKER"); } });
  const created = [];
  const realCreate = URL.createObjectURL;
  URL.createObjectURL = (blob) => {
    const url = realCreate(blob);
    created.push(url);
    return url;
  };
  try {
    const again = await loadPage(new URL("dashboard/dashboard-actions.js", ROOT).href, { document: failing.document });
    assert.equal(again.saveReportFile(file("Third\n"), 5_000_000), "failed");
    assert.equal(resolveObjectURL(created[0]), undefined);
    failing.document.createElement = (tag) => fakePage({}).document.createElement(tag);
    assert.equal(again.saveReportFile(file("Third\n"), 5_000_001), "started", "a failure doesn't start the pause");
  } finally {
    URL.createObjectURL = realCreate;
  }
});

test("only dashboard-summaries.js reads a stored event's fields", () => {
  for (const [name, source] of Object.entries(SOURCES)) {
    if (name === "dashboard-summaries.js") continue;
    assert.doesNotMatch(source, /\.(details|tagName|destinationCategory|findingSeverity|timestamp)\b/, name);
  }
});

// --- Opening it (Lesson 10.16.1 §3) ----------------------------------------------

test("two quick opens leave one dashboard tab: the lock, and the wait for it to appear", async () => {
  const { openDashboard: open } = await import(new URL("dashboard/open-dashboard.js", ROOT).href);
  const contexts = [];
  const created = [];
  const updated = [];
  let queue = Promise.resolve();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      locks: {
        request: (name, task) => {
          const run = queue.then(task);
          queue = run.catch(() => {});
          return run;
        }
      }
    }
  });
  globalThis.chrome = {
    runtime: {
      id: "abcdefghijklmnopabcdefghijklmnop",
      getURL: (path) => `chrome-extension://abcdefghijklmnopabcdefghijklmnop/${path}`,
      getContexts: async () => structuredClone(contexts)
    },
    tabs: {
      // The new tab is listed only a moment after create() resolves.
      create: async ({ url }) => {
        created.push(url);
        setTimeout(() => contexts.push({ documentUrl: `${url}#/overview`, tabId: 5, windowId: 1 }), 30);
        return { id: 5 };
      },
      update: async (tabId) => updated.push(tabId)
    },
    windows: { update: async () => {} }
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  assert.deepEqual(await Promise.all([open(sleep), open(sleep)]), ["created", "focused"]);
  assert.equal(created.length, 1);
  assert.deepEqual(updated, [5]);

  // Listed before ours, so a looser match would pick one of them.
  contexts.unshift(
    { documentUrl: "chrome-extension://another/dashboard/dashboard.html", tabId: 6 },
    { documentUrl: "chrome-extension://abcdefghijklmnopabcdefghijklmnop/settings/settings.html", tabId: 7 }
  );
  assert.equal(await open(sleep), "focused");
  assert.deepEqual(updated, [5, 5], "matched by host and path, not another extension's page or another of ours");
});

test("the popup has the Open dashboard button and loads its script", () => {
  const popup = readFileSync(new URL("popup/popup.html", ROOT), "utf8");
  assert.ok(popup.includes('<button id="dashboard-button" type="button">Open dashboard</button>'));
  assert.ok(popup.includes('<script type="module" src="dashboard-button.js"></script>'));
  assert.match(readFileSync(new URL("popup/dashboard-button.js", ROOT), "utf8"), /import \{ openDashboard \} from "\.\.\/dashboard\/open-dashboard\.js";/);
});

// Decision 0035: a worker that never answers. The dashboard shows its
// record after the limit, instead of staying blank.
test("with no answer to download checks, after 15 seconds and not before, the dashboard shows its record", async () => {
  const clock = limitClock((page) => page.byId.status.textContent);
  const dashboard = await openDashboard({ downloads: new Promise(() => {}), clock });
  await clock.done;
  assert.deepEqual(clock.seen, { ms: [15000], before: "" });
  assert.match(dashboard.page.byId.status.textContent, /^Loaded at /);
  assert.equal(dashboard.heading(), "Overview");
});

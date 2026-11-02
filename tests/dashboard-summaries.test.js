// Tests for extension/dashboard/dashboard-summaries.js and
// dashboard-data.js (decision 0013 §5; Lessons 10.16.1 §4-§5 and 10.16.2
// §3-§5): the reader that is the dashboard's only way to the stored
// fields, the shape gates, and the refresh scheduler. Pure: no browser.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readActivityEvent,
  readAllActivity,
  summarizeOverview,
  summarizeScans,
  summarizeFindings,
  summarizeInspections,
  orderedTimeline,
  newestTimeline,
  describeEvent,
  readTime,
  scanSitesByTab,
  describeReportTab
} from "../extension/dashboard/dashboard-summaries.js";
import { partitionSessionData, isDashboardChange, createRefreshScheduler } from "../extension/dashboard/dashboard-data.js";
import { createActivityEvent } from "../extension/models/activity-event.js";

const LABELS = { "possible-click-interception": "Invisible layer may catch your clicks", "download-type-mismatch": "Downloaded file doesn't match its name or address" };
const ev = (type, details, timestamp) => ({ ...createActivityEvent(type, details, timestamp) });

test("a stored event becomes table labels, counts and the table's level", () => {
  const event = readActivityEvent(ev("element-inspected", { tagName: "a", destinationCategory: "cross-origin", findingCount: 2 }, 10), LABELS);
  assert.deepEqual(event, {
    type: "element-inspected",
    level: "routine",
    time: 10,
    counts: { urlSignalCount: null, findingCount: 2 },
    element: "Link",
    destination: "A different site"
  });
  const finding = readActivityEvent(ev("finding-created", { findingType: "possible-click-interception", findingSeverity: "high", source: "inspect" }, 11), LABELS);
  assert.equal(finding.findingName, "Invisible layer may catch your clicks");
  assert.equal(finding.severityWord, "High");
  assert.equal(describeEvent(finding), "An inspection found: Invisible layer may catch your clicks (High).");
});

test("hostile stored entries give only table labels, \"Other …\" or \"Not recorded\"", () => {
  const hostile = [
    { type: "element-inspected", level: "notable", timestamp: 1e21, details: { tagName: "<img src=x onerror=1>", destinationCategory: "constructor", findingCount: 1e21 } },
    { type: "finding-created", details: { findingType: "__proto__", findingSeverity: "<b>critical</b>", source: "evil" } },
    { type: "finding-created", details: { findingType: "constructor" } },
    { type: "constructor" },
    { type: "page-loaded" },
    "a string",
    null,
    [1]
  ];
  const tabs = readAllActivity({ activity: [{ tabId: 5, items: hostile }] }, LABELS);
  assert.equal(tabs[0].events.length, 3);
  assert.equal(tabs[0].unreadable, 5);

  const [inspected, first, second] = tabs[0].events;
  assert.equal(inspected.level, "routine", "the stored level is ignored");
  assert.equal(inspected.time, null, "a time past the Date range");
  assert.equal(inspected.element, "Other element");
  assert.equal(inspected.destination, "Other destination");
  assert.equal(inspected.counts.findingCount, null);
  assert.equal(first.findingName, "Other finding type");
  assert.equal(first.severityWord, "Other level");
  assert.equal(first.source, null);
  assert.equal(second.findingName, "Other finding type");
  assert.equal(second.severityWord, "Not recorded");

  const text = JSON.stringify(tabs.flatMap((tab) => tab.events.map(describeEvent)));
  for (const needle of ["<", "onerror", "constructor", "__proto__", "critical", "evil"]) {
    assert.ok(!text.includes(needle), needle);
  }
});

test("times outside a Date's range read as not recorded", () => {
  for (const value of [1e21, 8.64e15 + 1, -1, 0, NaN, Infinity, "5", null]) {
    assert.equal(readTime(value), null, String(value));
  }
  assert.equal(readTime(8.64e15), 8.64e15);
});

test("the summaries count what was recorded, and nothing else", () => {
  const tabs = readAllActivity(
    {
      activity: [
        {
          tabId: 3,
          items: [
            ev("scan-completed", { elementCount: 10, linkCount: 2, riskScore: 25 }, 1),
            ev("finding-created", { findingType: "possible-click-interception", findingSeverity: "high", source: "scan" }, 1),
            ev("scan-completed", { elementCount: 12, linkCount: 3, riskScore: 0 }, 2),
            ev("element-inspected", { tagName: "button", findingCount: 1 }, 3),
            ev("finding-created", { findingType: "possible-click-interception", findingSeverity: "high", source: "inspect" }, 3)
          ]
        },
        { tabId: 4, items: [ev("element-inspected", { tagName: "a", destinationCategory: "same-origin", findingCount: 0 }, 4)] }
      ]
    },
    LABELS
  );

  assert.deepEqual(summarizeOverview(tabs), { tabs: 2, events: 6, unreadable: 0, scans: 2, inspections: 2, findings: 2, high: 2, medium: 0, low: 0, otherLevel: 0 });
  assert.deepEqual(summarizeScans(tabs), [{ tabId: 3, scans: 2, latest: { elementCount: 12, linkCount: 3, buttonCount: null, formCount: null, iframeCount: null, riskScore: 0 } }]);
  const [group] = summarizeFindings(tabs);
  assert.deepEqual([group.name, group.severityWord, group.fromScans, group.fromInspections, group.tabs], ["Invisible layer may catch your clicks", "High", 1, 1, 1]);
  const inspections = summarizeInspections(tabs);
  assert.equal(inspections.total, 2);
  assert.deepEqual(inspections.byDestination.map((row) => row.label).sort(), ["No destination", "This same site"]);
});

// Lesson 10.16.2 §5's fixture, with its hand-written order.
test("the timeline keeps each tab's own order, even when a time goes backwards or is missing", () => {
  const scanAt = (n, t) => ({ ...ev("scan-completed", { elementCount: n }, t ?? 0), timestamp: t });
  const tabs = readAllActivity(
    {
      activity: [
        { tabId: 5, items: [scanAt(51, 1000), scanAt(52, 1005), scanAt(53, 990), scanAt(54, undefined), scanAt(55, 1010)] },
        { tabId: 6, items: [scanAt(61, 1002), scanAt(62, 1003), scanAt(63, 1004)] },
        { tabId: 7, items: [scanAt(71, 1005)] }
      ]
    },
    LABELS
  );
  assert.deepEqual(
    orderedTimeline(tabs).map(({ event }) => event.counts.elementCount),
    [51, 61, 62, 63, 52, 53, 54, 71, 55]
  );
  const newest = newestTimeline(tabs, false, 3);
  assert.deepEqual(newest.rows.map(({ event }) => event.counts.elementCount), [55, 71, 54]);
  assert.equal(newest.total, 9);
  assert.equal(newestTimeline(tabs, true).total, 0, "no finding events");
});

test("the shape gates: only per-tab lists of plain objects, the newest 200", () => {
  const snapshot = partitionSessionData({
    "activity:7": [ev("scan-completed", {}, 1), "string", null, [], 5],
    "activity:abc": [],
    "activity:7x": [],
    "activity:": [],
    "activity:-1": [],
    "activity:12345678901": [],
    "activity:8": "not a list",
    "activity:9": Array.from({ length: 250 }, (_, n) => ({ n })),
    "scan:7": {},
    "scan:8": {},
    "scan:x": {},
    "scan:9": "not a record",
    "downloads:checked": 3,
    blockedSites: ["x.example"]
  });
  assert.deepEqual(snapshot.activity.map(({ tabId, items }) => [tabId, items.length]), [[7, 1], [9, 200]]);
  assert.equal(snapshot.activity[1].items[0].n, 50, "the newest kept");
  assert.equal(snapshot.skipped, 4 + 6);
  assert.equal(snapshot.reports, 4);
  assert.deepEqual(snapshot.scans.map(({ tabId }) => tabId), [7, 8], "kept for the Page Scan Report: a tab id and a plain record");
  assert.deepEqual(partitionSessionData(null), { activity: [], scans: [], skipped: 0, reports: 0 });
});

test("the dashboard redraws for its own keys only", () => {
  assert.ok(isDashboardChange({ "activity:7": {} }, "session"));
  assert.ok(isDashboardChange({ "downloads:findings": {} }, "session"));
  assert.ok(isDashboardChange({ "scan:7": {} }, "session"));
  assert.ok(isDashboardChange({ blockedSites: {} }, "local"));
  assert.ok(!isDashboardChange({ "downloads:pending": {} }, "local"));
  assert.ok(!isDashboardChange({ "popups:7": {} }, "session"));
  assert.ok(!isDashboardChange({ blockedSites: {} }, "sync"));
});

test("the refresh coalesces: one run per window, and a request during a run gets one more", async () => {
  const timers = [];
  let runs = 0;
  let release;
  const scheduler = createRefreshScheduler(
    () => {
      runs += 1;
      return new Promise((resolve) => (release = resolve));
    },
    250,
    { set: (fn) => timers.push(fn) }
  );

  scheduler.request();
  scheduler.request();
  scheduler.request();
  assert.equal(timers.length, 1, "one timer for three requests");

  const running = timers.shift()();
  scheduler.request(); // during the run
  release();
  await running;
  assert.equal(runs, 1);
  assert.equal(timers.length, 1, "one more scheduled");
});

// Decision 0017 B: a tab is named by the site of its newest stored scan.
const scanOn = (host) => ({ page: { host, protocol: "https:" } });

test("a tab's site comes from its stored scan, only as the address parser writes a host", () => {
  const kept = ["localhost:8000", "shop.example", "127.0.0.1:8000", "[::1]:8000", "xn--pypal-4ve.com", "a-b.c-d.example:65535"];
  const refused = ["Shop.Example", "Shop.example", "shop.Example", "a b", "evil.example/path", "javascript:alert(1)", "<img src=x>", "", "user@host.example", "foo..bar", "-bad.example", "bad-.example", "a".repeat(300), "shop.example:123456", 5, null, undefined, {}];
  const scans = [...kept, ...refused].map((host, tabId) => ({ tabId, record: scanOn(host) }));
  const sites = scanSitesByTab({ scans });
  assert.deepEqual([...sites.values()], kept);
  for (const [tabId, host] of sites) assert.equal(host, kept[tabId]);
});

test("a tab claimed by two scans, or no scans at all, names no site", () => {
  const sites = scanSitesByTab({ scans: [{ tabId: 7, record: scanOn("a.example") }, { tabId: 7, record: scanOn("b.example") }, { tabId: 8, record: scanOn("c.example") }] });
  assert.deepEqual([...sites], [[8, "c.example"]]);
  for (const snapshot of [{}, { scans: null }, null, { scans: [null, { tabId: "9", record: scanOn("d.example") }] }]) {
    assert.equal(scanSitesByTab(snapshot).size, 0, JSON.stringify(snapshot));
  }
});

test("the pickers' labels: the site first when there is one, and the tab number last", () => {
  assert.equal(describeReportTab({ tabId: 12, events: 40 }, "localhost:8000"), "localhost:8000 (newest scan), 40 events, tab 12");
  assert.equal(describeReportTab({ tabId: 13, events: 1 }, undefined), "A tab with no scan, 1 event, tab 13");
  assert.equal(describeReportTab({ tabId: 12 }, "localhost:8000"), "localhost:8000, tab 12");
  assert.equal(describeReportTab({ tabId: 14 }, undefined), "Tab 14");
  // A site that isn't a plain host is never shown, whoever passes it.
  assert.equal(describeReportTab({ tabId: 15, events: 2 }, "<b>x</b>"), "A tab with no scan, 2 events, tab 15");
  assert.equal(describeReportTab({ tabId: 15 }, "evil.example/x"), "Tab 15");
});

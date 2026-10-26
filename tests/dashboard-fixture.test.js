// Regression test over tests/fixtures/dashboard-page.html (decision 0013
// §7). Runs the real scanner files, collectFindings() and the risk engine
// over the page, builds what the worker records for the steps the page
// lists (one scan, then inspections of the link and the button), and checks
// the dashboard's reader gives what the page's checklist says. If one
// changes, change both.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadScannerScripts, evaluate, parseElements, fakeDocument } from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";
import { buildScanRecord } from "../extension/storage/scan-store.js";
import { eventsForScan, eventsForInspection } from "../extension/activity/activity-record.js";
import { readAllActivity, summarizeOverview, summarizeFindings, summarizeInspections, describeEvent, newestTimeline } from "../extension/dashboard/dashboard-summaries.js";

const PAGE_URL = "http://localhost:8000/dashboard-page.html";
const html = readFileSync(new URL("./fixtures/dashboard-page.html", import.meta.url), "utf8");
const anchors = parseElements(html, "a");
const controls = parseElements(html, "button").map((button) => ({ ...button, tag: "button", type: "button" }));

const sandbox = loadScannerScripts({ location: new URL(PAGE_URL), document: fakeDocument({ url: PAGE_URL, anchors, controls }) });
const observations = evaluate(sandbox, "scanPage()");
const findings = collectFindings(observations);
const record = buildScanRecord({ observations, findings, risk: calculateRisk(findings), scannedAt: 1 });

// What Inspect Mode sends for the link and the button.
const linkObservation = { links: observations.links };
const linkFindings = collectFindings({ page: observations.page, links: observations.links });
const events = [
  ...eventsForScan(record, 1000),
  ...eventsForInspection({ tagName: "a", destinationCategory: observations.links[0].destination.category }, linkObservation, linkFindings, 2000),
  ...eventsForInspection({ tagName: "button", destinationCategory: null }, { links: [] }, [], 3000)
];
const LABELS = { "text-destination-mismatch": "Link text names a different site" };
const tabs = readAllActivity({ activity: [{ tabId: 12, items: events.map((event) => ({ ...event })) }] }, LABELS);

test("the scan: one medium finding, 1 link, 1 button, 25/100", () => {
  assert.deepEqual(findings.map(({ type, severity }) => [type, severity]), [["text-destination-mismatch", "medium"]]);
  assert.equal(record.risk.score, 25);
  assert.deepEqual([record.counts.links, record.counts.buttons], [1, 1]);
  assert.match(html, /1 scan, 1 link, 1 button, 25\/100/);
  assert.match(html, /popup shows "Link text names a different\s+site", Medium, risk score 25\/100/);
});

test("Overview: 1 tab, 1 scan, 2 inspections, 2 medium findings, 5 events", () => {
  assert.deepEqual(summarizeOverview(tabs), { tabs: 1, events: 5, unreadable: 0, scans: 1, inspections: 2, findings: 2, high: 0, medium: 2, low: 0, otherLevel: 0 });
  assert.match(html, /1 tab, 1 scan, 2 elements inspected, 2 findings \(both medium\)/);
  assert.match(html, /5 events in 1 tab/);
});

test("Findings: one from the scan and one from the inspection", () => {
  const [group] = summarizeFindings(tabs);
  assert.deepEqual([group.name, group.severityWord, group.fromScans, group.fromInspections], ["Link text names a different site", "Medium", 1, 1]);
});

test("Inspections: a Link to a different site, and a Button with no destination", () => {
  assert.deepEqual(summarizeInspections(tabs).byDestination.map((row) => row.label).sort(), ["A different site", "No destination"]);
  assert.match(html, /one Link \(A different site\) and one Button \(No destination\)/);
});

test("Activity: five rows, the last the scan", () => {
  const { rows } = newestTimeline(tabs, false);
  assert.equal(rows.length, 5);
  assert.match(html, /five rows, newest first/);
  assert.match(describeEvent(rows.at(-1).event), /^A scan checked .* Risk score: 25\/100\.$/);
});

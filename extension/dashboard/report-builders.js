// The two reports of decision 0014 §4, built from the dashboard's snapshot
// (Lesson 10.17.1 §4-§7). Every number and label comes through
// dashboard-summaries.js, the only dashboard file that reads a stored field.
// This one reads none and holds no table of stored labels; its own words are
// the sentences in REPORT_SENTENCES, each saying what was recorded or what a
// report can't say, never why anything happened. Each builder returns what
// createReport() returns: a report, or null.
//
// `words` is { findingLabels, describeDownloadChecks }, presentation.js's
// FINDING_TYPE_LABELS and describeDownloadChecks(), passed in so the reports
// use the popup's words and this file stays pure: no browser call, no page,
// no clock.

import { createReport } from "../models/report.js";
import { MAX_EVENTS_PER_TAB } from "../storage/activity-store.js";
import {
  NOT_RECORDED,
  readTime,
  readAllActivity,
  summarizeOverview,
  summarizeScans,
  summarizeFindings,
  summarizeInspections,
  summarizeDownloadChecks
} from "./dashboard-summaries.js";

export const REPORT_SENTENCES = Object.freeze({
  sessionScope:
    "This report covers the activity record: what WebSentinel did when it was asked to, since the browser or WebSentinel last started. Clear activity and a closed tab remove events from it.",
  tabScope: "A tab's events can come from more than one page, and no page address is kept.",
  tabFull: "This tab's list is full, so older events were dropped.",
  riskScore:
    "The risk score is the one the popup showed for the newest scan, from that scan's findings. Their reasons are in that scan's full report, which opens from the popup.",
  noInspection: "The activity record holds no inspection for this tab.",
  findingsAre:
    "A finding event is one rule result: scanning or inspecting the same thing twice records it twice. These counts aren't a count of problems, and no finding doesn't mean a page is safe.",
  noFindingSession: "The activity record holds no finding. That doesn't mean a page is safe.",
  noFindingTab: "The activity record holds no finding for this tab. That doesn't mean a page is safe.",
  downloadsUnread: "WebSentinel couldn't read its download checks.",
  exportNotCounted: "A report saved from the dashboard isn't counted.",
  notKept: "WebSentinel keeps no page address, page title, element text, file name or anything typed, so this report has none.",
  byTab: "WebSentinel records by tab, not by page, and doesn't record page loads, so this report can't say which pages these came from.",
  noAdvice: "This report gives no advice: nothing it holds says what a page was for."
});

const COULD_NOT_READ = "Couldn't be read";

const isPlainRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function fact(label, value) {
  return { label, value };
}

// A count the reader couldn't give is "Not recorded", never 0.
function shown(value) {
  return value === null ? NOT_RECORDED : value;
}

function isReportSnapshot(snapshot) {
  return isPlainRecord(snapshot) && Array.isArray(snapshot.activity);
}

function isWords(words) {
  return isPlainRecord(words) && isPlainRecord(words.findingLabels) && typeof words.describeDownloadChecks === "function";
}

// The one tab with this id, or null when there's none or when two stored
// lists claim it: the loader's gate reads "activity:7" and "activity:007"
// as tab 7 twice, and merging them would invent an order (Lesson 10.17.1
// §4).
function pickTab(tabs, tabId) {
  const matches = tabs.filter((tab) => tab.tabId === tabId);
  return matches.length === 1 ? matches[0] : null;
}

function findingsSection(groups, emptyNote) {
  const sum = (field) => groups.reduce((total, group) => total + group[field], 0);
  const events = sum("events");
  return {
    id: "findings",
    heading: "Findings",
    facts: [
      fact("Finding events", events),
      fact("From scans", sum("fromScans")),
      fact("From inspections", sum("fromInspections")),
      ...groups.map((group) => fact(`${group.name}, ${group.severityWord}`, group.events))
    ],
    notes: [events === 0 ? emptyNote : REPORT_SENTENCES.findingsAre]
  };
}

function downloadsSection(checks, words) {
  const section = { id: "downloads", heading: "Downloads" };
  if (checks === null) return { ...section, facts: [fact("Download checks", COULD_NOT_READ)], notes: [REPORT_SENTENCES.downloadsUnread] };
  if (!checks.enabled) return { ...section, facts: [fact("Download checks", "Off")], notes: [] };
  return {
    ...section,
    facts: [fact("Download checks", "On"), ...checks.rows.map((row) => fact(`${row.name}, ${row.severityWord}`, row.count))],
    notes: [words.describeDownloadChecks(checks.checked, checks.findings), REPORT_SENTENCES.exportNotCounted]
  };
}

function limitsSection() {
  return {
    id: "limits",
    heading: "What this report can't say",
    facts: [],
    notes: [REPORT_SENTENCES.notKept, REPORT_SENTENCES.byTab, REPORT_SENTENCES.noAdvice]
  };
}

// ---- Session Activity Report ------------------------------------------------

export function buildSessionActivityReport(snapshot, words) {
  if (!isReportSnapshot(snapshot) || !isWords(words)) return null;

  const tabs = readAllActivity(snapshot, words.findingLabels);
  const totals = summarizeOverview(tabs);
  const notRecognised = totals.unreadable + (isCount(snapshot.skipped) ? snapshot.skipped : 0);

  const scope = [fact("Tabs with recorded activity", totals.tabs), fact("Events held", totals.events)];
  if (notRecognised > 0) scope.push(fact("Stored entries not recognised", notRecognised));

  return createReport("session-activity", readTime(snapshot.loadedAt), [
    { id: "scope", heading: "Scope", facts: scope, notes: [REPORT_SENTENCES.sessionScope] },
    { id: "scans", heading: "Scans and inspections", facts: [fact("Scans", totals.scans), fact("Elements inspected", totals.inspections)], notes: [] },
    findingsSection(summarizeFindings(tabs), REPORT_SENTENCES.noFindingSession),
    downloadsSection(summarizeDownloadChecks(snapshot.downloads, words.findingLabels), words),
    limitsSection()
  ]);
}

// ---- Tab Activity Report --------------------------------------------------------

function scanSection(row) {
  const section = { id: "scan", heading: "Scan" };
  if (row === undefined) return { ...section, facts: [fact("Scans", 0), fact("Newest scan", "No scan recorded")], notes: [] };
  const latest = row.latest;
  return {
    ...section,
    facts: [
      fact("Scans", row.scans),
      fact("Parts of the page in the newest scan", shown(latest.elementCount)),
      fact("Links in the newest scan", shown(latest.linkCount)),
      fact("Buttons in the newest scan", shown(latest.buttonCount)),
      fact("Forms in the newest scan", shown(latest.formCount)),
      fact("Embedded frames in the newest scan", shown(latest.iframeCount)),
      fact("Risk score of the newest scan, out of 100", shown(latest.riskScore))
    ],
    notes: [REPORT_SENTENCES.riskScore]
  };
}

export function buildTabActivityReport(snapshot, tabId, words) {
  if (!isReportSnapshot(snapshot) || !isWords(words) || !isCount(tabId)) return null;

  const tab = pickTab(readAllActivity(snapshot, words.findingLabels), tabId);
  if (tab === null) return null;
  const scoped = [tab];

  const scope = [fact("Tab number", tab.tabId), fact("Events in this report", tab.events.length)];
  if (tab.unreadable > 0) scope.push(fact("Stored entries not recognised in this tab", tab.unreadable));
  const scopeNotes = [REPORT_SENTENCES.tabScope];
  if (tab.events.length + tab.unreadable >= MAX_EVENTS_PER_TAB) scopeNotes.push(REPORT_SENTENCES.tabFull);

  const inspections = summarizeInspections(scoped);

  return createReport("tab-activity", readTime(snapshot.loadedAt), [
    { id: "scope", heading: "Scope", facts: scope, notes: scopeNotes },
    scanSection(summarizeScans(scoped)[0]),
    {
      id: "inspections",
      heading: "Inspections",
      facts: [
        fact("Elements inspected", inspections.total),
        ...inspections.byElement.map((row) => fact(`Inspected as: ${row.label}`, row.count)),
        ...inspections.byDestination.map((row) => fact(`Destination: ${row.label}`, row.count))
      ],
      notes: inspections.total === 0 ? [REPORT_SENTENCES.noInspection] : []
    },
    findingsSection(summarizeFindings(scoped), REPORT_SENTENCES.noFindingTab),
    limitsSection()
  ]);
}

// The tabs a Tab Activity Report can be made for, for the picker: each with
// its event count. A tab id two lists claim isn't offered, since its report
// would be null.
export function listReportTabs(snapshot, words) {
  if (!isReportSnapshot(snapshot) || !isWords(words)) return [];
  const tabs = readAllActivity(snapshot, words.findingLabels);
  const lists = new Map();
  for (const tab of tabs) lists.set(tab.tabId, (lists.get(tab.tabId) ?? 0) + 1);
  return tabs.filter((tab) => lists.get(tab.tabId) === 1 && tab.events.length > 0).map((tab) => ({ tabId: tab.tabId, events: tab.events.length }));
}

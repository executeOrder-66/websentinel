// The two reports of decision 0014 §4, built from the dashboard's snapshot
// (Lesson 10.17.1 §4-§7), with the plain-language summaries of §4a. Every
// number and label comes through dashboard-summaries.js, the only dashboard
// file that reads a stored field. This one reads none and holds no table of
// stored values; its own words are the sentences below, each saying what
// was recorded or what a report can't say, never why anything happened.
// Each builder returns what createReport() returns: a report, or null.
//
// A section is { id, heading, summary, facts, notes }. The summary is the
// plain-language part: an "In short" section first, then a sentence at the
// top of each section, built from the same counts as its facts. No summary
// starts with a digit (the model refuses one).
//
// `words` is { findingLabels, describeFindingContext, describeDownloadChecks }
// from presentation.js, passed in so the reports use the popup's words and
// this file stays pure: no browser call, no page, no clock.

import { createReport, MAX_EVIDENCE_PER_SECTION } from "../models/report.js";
import { MAX_EVENTS_PER_TAB } from "../storage/activity-store.js";
import {
  NOT_RECORDED,
  readTime,
  readAllActivity,
  summarizeOverview,
  summarizeScans,
  summarizeFindings,
  summarizeInspections,
  summarizeDownloadChecks,
  readScanRecord
} from "./dashboard-summaries.js";

export const REPORT_SENTENCES = Object.freeze({
  sessionScope:
    "This report covers the activity record: what WebSentinel did when it was asked to, since the browser or WebSentinel last started. Clear activity and a closed tab remove events from it.",
  tabScope: "A tab's events can come from more than one page, and no page address is kept.",
  tabFull: "This tab's list is full, so older events were dropped.",
  riskScore:
    "The risk score is the one the popup showed for the newest scan, from that scan's findings. Their reasons are in that scan's full report, which opens from the popup.",
  findingsAre:
    "A finding event is one rule result: scanning or inspecting the same thing twice records it twice. These counts aren't a count of problems, and no finding doesn't mean a page is safe.",
  exportNotCounted: "A report saved from WebSentinel isn't counted.",
  notKept: "WebSentinel keeps no page address, page title, element text, file name or anything typed, so this report has none.",
  byTab: "WebSentinel records by tab, not by page, and doesn't record page loads, so this report can't say which pages these came from.",
  noAdvice: "This report gives no advice: nothing it holds says what a page was for.",
  // The summaries' fixed sentences.
  emptyRecord: "The activity record is empty. Scan a page or inspect an element, and it appears here.",
  noFinding: "The activity record holds no finding. That doesn't mean a page is safe.",
  noFindingTab: "The activity record holds no finding for this tab. That doesn't mean a page is safe.",
  noScan: "No scan of this tab is recorded.",
  scanCountsMissing: "Some of the newest scan's counts weren't recorded.",
  noInspection: "The activity record holds no inspection for this tab.",
  downloadsUnread: "WebSentinel couldn't read its download checks.",
  downloadsOff: "Download checks are off, so no download was checked.",
  downloadsOn: "Download checks are on.",
  closerLook: "These are things worth a closer look, not proof of harm."
});

const COULD_NOT_READ = "Couldn't be read";

// The nouns for the reader's element labels, for "You inspected 1 button
// and 1 link". [label, one, many].
const ELEMENT_NOUNS = Object.freeze([
  ["Link", "link", "links"],
  ["Button", "button", "buttons"],
  ["Form field", "form field", "form fields"],
  ["Form", "form", "forms"],
  ["Embedded frame", "embedded frame", "embedded frames"],
  ["Image", "image", "images"],
  ["Video or audio player", "video or audio player", "video or audio players"],
  ["Part of the page", "part of the page", "parts of the page"],
  ["Text", "piece of text", "pieces of text"],
  ["Other element", "other element", "other elements"],
  [NOT_RECORDED, "element of a kind not recorded", "elements of a kind not recorded"]
]);
const SEVERITY_SHOWN = Object.freeze(["High", "Medium", "Low"]);

const isPlainRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const times = (count) => (count === 1 ? "once" : `${count} times`);

// "a, b and c".
function listed(items) {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function fact(label, value) {
  return { label, value };
}

function section(id, heading, { summary = [], facts = [], evidence = [], notes = [] }) {
  return { id, heading, summary, facts, evidence, notes };
}

// A count the reader couldn't give is "Not recorded", never 0.
function shown(value) {
  return value === null ? NOT_RECORDED : value;
}

function isReportSnapshot(snapshot) {
  return isPlainRecord(snapshot) && Array.isArray(snapshot.activity);
}

function isWords(words) {
  return (
    isPlainRecord(words) &&
    isPlainRecord(words.findingLabels) &&
    typeof words.describeFindingContext === "function" &&
    typeof words.describeDownloadChecks === "function"
  );
}

// The one tab with this id, or null when there's none or when two stored
// lists claim it: the loader's gate reads "activity:7" and "activity:007"
// as tab 7 twice, and merging them would invent an order (Lesson 10.17.1
// §4).
function pickTab(tabs, tabId) {
  const matches = tabs.filter((tab) => tab.tabId === tabId);
  return matches.length === 1 ? matches[0] : null;
}

// What the finding groups add up to: events, by source, how many kinds
// (names), and the highest level when it's a known one.
function findingTotals(groups) {
  const sum = (field) => groups.reduce((total, group) => total + group[field], 0);
  const top = groups[0]?.severityWord;
  return {
    events: sum("events"),
    fromScans: sum("fromScans"),
    fromInspections: sum("fromInspections"),
    kinds: new Set(groups.map((group) => group.name)).size,
    highest: SEVERITY_SHOWN.includes(top) ? top : null
  };
}

// "It found 1 kind of pattern worth a closer look, 3 times in all. The
// highest level was Medium."
function foundSentence(subject, totals) {
  const level = totals.highest === null ? "" : ` The highest level was ${totals.highest}.`;
  return `${subject} found ${plural(totals.kinds, "kind")} of pattern worth a closer look, ${times(totals.events)} in all.${level}`;
}

function findingsSection(groups, words, emptySentence) {
  const totals = findingTotals(groups);
  let summary = emptySentence;
  if (totals.events > 0) {
    const by = [];
    if (totals.fromScans > 0) by.push(`${totals.fromScans} by ${totals.fromScans === 1 ? "a scan" : "scans"}`);
    if (totals.fromInspections > 0) by.push(`${totals.fromInspections} by ${totals.fromInspections === 1 ? "an inspection" : "inspections"}`);
    summary = `WebSentinel found ${plural(totals.kinds, "kind")} of pattern ${times(totals.events)}${by.length > 0 ? `: ${listed(by)}` : ""}.`;
  }

  // The popup's own plain explanation for each kind it knows, once each.
  const explained = [];
  for (const group of groups) {
    if (group.findingType === null || explained.some((line) => line.type === group.findingType)) continue;
    const context = words.describeFindingContext(group.findingType);
    if (typeof context === "string" && context !== "") explained.push({ type: group.findingType, line: `${group.name}: ${context}` });
  }

  return section("findings", "Findings", {
    summary: [summary],
    facts: [
      fact("Finding events", totals.events),
      fact("From scans", totals.fromScans),
      fact("From inspections", totals.fromInspections),
      ...groups.map((group) => fact(`${group.name}, ${group.severityWord}`, group.events))
    ],
    notes: totals.events === 0 ? [] : [...explained.map((entry) => entry.line), REPORT_SENTENCES.findingsAre]
  });
}

function downloadsSection(checks, words) {
  if (checks === null) {
    return section("downloads", "Downloads", { summary: [REPORT_SENTENCES.downloadsUnread], facts: [fact("Download checks", COULD_NOT_READ)] });
  }
  if (!checks.enabled) {
    return section("downloads", "Downloads", { summary: [REPORT_SENTENCES.downloadsOff], facts: [fact("Download checks", "Off")] });
  }
  const flagged = checks.findings > 0 ? ` ${flaggedSentence(checks.findings)}` : "";
  return section("downloads", "Downloads", {
    summary: [`${REPORT_SENTENCES.downloadsOn}${flagged}`],
    facts: [fact("Download checks", "On"), ...checks.rows.map((row) => fact(`${row.name}, ${row.severityWord}`, row.count))],
    notes: [words.describeDownloadChecks(checks.checked, checks.findings), REPORT_SENTENCES.exportNotCounted]
  });
}

function flaggedSentence(count) {
  return `Download checks flagged ${plural(count, "file")} that didn't match ${count === 1 ? "its" : "their"} name or address.`;
}

function limitsSection() {
  return section("limits", "What this report can't say", { notes: [REPORT_SENTENCES.notKept, REPORT_SENTENCES.byTab, REPORT_SENTENCES.noAdvice] });
}

// ---- Session Activity Report ------------------------------------------------

export function buildSessionActivityReport(snapshot, words) {
  if (!isReportSnapshot(snapshot) || !isWords(words)) return null;

  const tabs = readAllActivity(snapshot, words.findingLabels);
  const overview = summarizeOverview(tabs);
  const groups = summarizeFindings(tabs);
  const totals = findingTotals(groups);
  const checks = summarizeDownloadChecks(snapshot.downloads, words.findingLabels);
  const notRecognised = overview.unreadable + (isCount(snapshot.skipped) ? snapshot.skipped : 0);

  const inShort = [
    overview.events === 0
      ? REPORT_SENTENCES.emptyRecord
      : `WebSentinel holds ${plural(overview.scans, "scan")} and ${plural(overview.inspections, "inspection")} you asked for, in ${plural(overview.tabs, "tab")}.`,
    totals.events === 0 ? REPORT_SENTENCES.noFinding : foundSentence("It", totals)
  ];
  const flagged = checks?.enabled === true && checks.findings > 0;
  if (flagged) inShort.push(flaggedSentence(checks.findings));
  if (totals.events > 0 || flagged) inShort.push(REPORT_SENTENCES.closerLook);

  const scope = [fact("Tabs with recorded activity", overview.tabs), fact("Events held", overview.events)];
  if (notRecognised > 0) scope.push(fact("Stored entries not recognised", notRecognised));

  return createReport("session-activity", readTime(snapshot.loadedAt), [
    section("in-short", "In short", { summary: inShort }),
    section("scope", "Scope", {
      summary: [overview.events === 0 ? REPORT_SENTENCES.emptyRecord : `WebSentinel holds ${plural(overview.events, "event")} from ${plural(overview.tabs, "tab")}.`],
      facts: scope,
      notes: [REPORT_SENTENCES.sessionScope]
    }),
    section("scans", "Scans and inspections", {
      summary: [`You ran ${plural(overview.scans, "scan")} and inspected ${plural(overview.inspections, "element")}.`],
      facts: [fact("Scans", overview.scans), fact("Elements inspected", overview.inspections)]
    }),
    findingsSection(groups, words, REPORT_SENTENCES.noFinding),
    downloadsSection(checks, words),
    limitsSection()
  ]);
}

// ---- Tab Activity Report --------------------------------------------------------

function scanSummary(latest) {
  const counts = [latest.elementCount, latest.linkCount, latest.buttonCount, latest.formCount, latest.iframeCount];
  if (counts.some((value) => value === null)) return REPORT_SENTENCES.scanCountsMissing;
  const [elements, links, buttons, forms, frames] = counts;
  return `The newest scan checked ${plural(elements, "part")} of the page, including ${listed([
    plural(links, "link"),
    plural(buttons, "button"),
    plural(forms, "form"),
    plural(frames, "embedded frame")
  ])}.`;
}

function scanSection(row) {
  if (row === undefined) return section("scan", "Scan", { summary: [REPORT_SENTENCES.noScan], facts: [fact("Scans", 0)] });
  const latest = row.latest;
  return section("scan", "Scan", {
    summary: [scanSummary(latest)],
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
  });
}

function inspectionsSummary(inspections) {
  if (inspections.total === 0) return REPORT_SENTENCES.noInspection;
  const kinds = inspections.byElement.map((row) => {
    const nouns = ELEMENT_NOUNS.find(([label]) => label === row.label) ?? ELEMENT_NOUNS[9];
    return plural(row.count, nouns[1], nouns[2]);
  });
  // Only a count of those that go to a different site: a destination
  // WebSentinel couldn't read may be one too, so "none" isn't said.
  const site = inspections.differentSite;
  let away = "";
  if (site > 0) {
    if (inspections.total === 1) away = " It goes to a different site.";
    else if (site === inspections.total) away = " All of them go to a different site.";
    else away = ` ${site === 1 ? "One" : site} of them ${site === 1 ? "goes" : "go"} to a different site.`;
  }
  return `You inspected ${plural(inspections.total, "element")}: ${listed(kinds)}.${away}`;
}

export function buildTabActivityReport(snapshot, tabId, words) {
  if (!isReportSnapshot(snapshot) || !isWords(words) || !isCount(tabId)) return null;

  const tab = pickTab(readAllActivity(snapshot, words.findingLabels), tabId);
  if (tab === null) return null;
  const scoped = [tab];
  const overview = summarizeOverview(scoped);
  const groups = summarizeFindings(scoped);
  const totals = findingTotals(groups);
  const scanRow = summarizeScans(scoped)[0];
  const inspections = summarizeInspections(scoped);

  const inShort = [`In this tab you ran ${plural(overview.scans, "scan")} and inspected ${plural(overview.inspections, "element")}.`];
  if (scanRow !== undefined && scanRow.latest.riskScore !== null) inShort.push(`The newest scan's risk score was ${scanRow.latest.riskScore} out of 100.`);
  inShort.push(totals.events === 0 ? REPORT_SENTENCES.noFindingTab : foundSentence("WebSentinel", totals));
  if (totals.events > 0) inShort.push(REPORT_SENTENCES.closerLook);

  const scope = [fact("Tab number", tab.tabId), fact("Events in this report", tab.events.length)];
  if (tab.unreadable > 0) scope.push(fact("Stored entries not recognised in this tab", tab.unreadable));
  const scopeNotes = [REPORT_SENTENCES.tabScope];
  if (tab.events.length + tab.unreadable >= MAX_EVENTS_PER_TAB) scopeNotes.push(REPORT_SENTENCES.tabFull);

  return createReport("tab-activity", readTime(snapshot.loadedAt), [
    section("in-short", "In short", { summary: inShort }),
    section("scope", "Scope", {
      summary: [`This report covers ${plural(tab.events.length, "event")} from tab ${tab.tabId}.`],
      facts: scope,
      notes: scopeNotes
    }),
    scanSection(scanRow),
    section("inspections", "Inspections", {
      summary: [inspectionsSummary(inspections)],
      facts: [
        fact("Elements inspected", inspections.total),
        ...inspections.byElement.map((row) => fact(`Inspected as: ${row.label}`, row.count)),
        ...inspections.byDestination.map((row) => fact(`Destination: ${row.label}`, row.count))
      ]
    }),
    findingsSection(groups, words, REPORT_SENTENCES.noFindingTab),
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

// ---- Page Scan Report (decision 0015) ---------------------------------------
//
// One tab's newest scan, as the full report page shows it. Its site name
// and reasons are page text, prepared by readScanRecord(); everything else
// is counts, table labels and the sentences here.

export const SCAN_SENTENCES = Object.freeze({
  noFindingScan: "The newest scan of this tab found none of the patterns WebSentinel checks for. That doesn't mean the page is safe.",
  scoreRule: "Each kind of finding adds points once, by level: Low 10, Medium 25, High 40. The score is the total, capped at 100.",
  noPoints: "No finding added points.",
  capped: "The total is more than 100, so the score is capped at 100.",
  newestOnly: "This report is of the newest scan of this tab only. WebSentinel keeps no older scans.",
  notProof: "A finding is a reason to look more closely, not proof of harm. No findings doesn't mean the page is safe.",
  // preparePageText()'s four steps, in two notes (each note is at most 300
  // characters).
  pageText:
    'Text from the page is shown as WebSentinel found it, with four changes. Dots in site names, file names and numeric addresses go in square brackets, as do at signs, and "http" is written "hxxp", so readers and chat apps are unlikely to turn them into links.',
  pageTextCodes:
    "Characters outside plain ASCII are written as their Unicode code point, so hidden and lookalike characters show. Runs of spaces and line breaks become one space, and anything longer than 300 characters is shortened in the middle, keeping its start and its end, with three dots between.",
  noAddress: "WebSentinel keeps no full page address, query or page title, so this report has none."
});

const SEVERITY_RANK = Object.freeze(["High", "Medium", "Low"]);
const rankOf = (word) => (SEVERITY_RANK.includes(word) ? SEVERITY_RANK.indexOf(word) : SEVERITY_RANK.length);

function isScanSnapshot(snapshot) {
  return isPlainRecord(snapshot) && Array.isArray(snapshot.scans);
}

// The one stored scan for this tab, read, or null (none, or two keys that
// read as this tab).
function pickScan(snapshot, tabId, words) {
  const matches = snapshot.scans.filter((entry) => isPlainRecord(entry) && entry.tabId === tabId);
  return matches.length === 1 ? readScanRecord(matches[0].record, words.findingLabels) : null;
}

function pageSection(scan) {
  const counts = scan.counts;
  const all = [counts.elements, counts.links, counts.buttons, counts.forms, counts.iframes];
  const summary = all.some((value) => value === null)
    ? REPORT_SENTENCES.scanCountsMissing
    : `The scan checked ${plural(counts.elements, "part")} of the page, including ${listed([
        plural(counts.links, "link"),
        plural(counts.buttons, "button"),
        plural(counts.forms, "form"),
        plural(counts.iframes, "embedded frame")
      ])}.`;
  let connection = NOT_RECORDED;
  if (scan.connection !== null) connection = scan.connection;
  else if (scan.otherProtocol !== null) connection = { page: scan.otherProtocol };
  return section("page", "Page", {
    summary: [summary],
    facts: [
      fact("Site", scan.site === null ? NOT_RECORDED : { page: scan.site }),
      fact("Connection", connection),
      fact("Parts of the page", shown(counts.elements)),
      fact("Links", shown(counts.links)),
      fact("Buttons", shown(counts.buttons)),
      fact("Forms", shown(counts.forms)),
      fact("Embedded frames", shown(counts.iframes))
    ]
  });
}

// The full report page's sentence (report/report.js), for a finding whose
// reasons the scan record didn't all keep (decision 0036); a test checks the
// two agree. It follows the note on the reasons the record kept and this
// report doesn't show, since those left out aren't on the full report page
// either.
const groupDigits = (value) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function describeReasonsNotKept(kept, notKept) {
  return `WebSentinel kept the first ${plural(kept, "reason")}. ${groupDigits(notKept)} more like these ${notKept === 1 ? "wasn't" : "weren't"} kept.`;
}

function findingSection(finding, index, words) {
  const where = finding.parts === null ? "" : `, on ${plural(finding.parts, "part")} of the page`;
  const notes = [];
  const context = finding.findingType === null ? null : words.describeFindingContext(finding.findingType);
  if (typeof context === "string" && context !== "") notes.push(context);
  const more = finding.reasons.length - MAX_EVIDENCE_PER_SECTION;
  if (more > 0) notes.push(`${plural(more, "more reason")} ${more === 1 ? "is" : "are"} shown on the full report page.`);
  if (finding.reasonsNotKept > 0) notes.push(describeReasonsNotKept(finding.reasons.length, finding.reasonsNotKept));
  return section(`finding-${index + 1}`, finding.findingName, {
    summary: [`Level ${finding.severityWord}${where}.`],
    facts: [fact("Level", finding.severityWord), fact("Parts of the page", shown(finding.parts))],
    evidence: finding.reasons.slice(0, MAX_EVIDENCE_PER_SECTION),
    notes
  });
}

function scoreSection(scan) {
  const known = scan.contributions.every((contribution) => contribution.points !== null);
  const total = known ? scan.contributions.reduce((sum, contribution) => sum + contribution.points, 0) : null;
  const facts = scan.contributions.map((contribution) => fact(`${contribution.findingName}, ${contribution.severityWord}`, shown(contribution.points)));
  if (total !== null && scan.contributions.length > 0) facts.push(fact("Total", total));
  facts.push(fact("Risk score", shown(scan.score)));
  const notes = [];
  if (scan.contributions.length === 0) notes.push(SCAN_SENTENCES.noPoints);
  if (total !== null && scan.score !== null && total > scan.score) notes.push(SCAN_SENTENCES.capped);
  return section("score", "How the score adds up", { summary: [SCAN_SENTENCES.scoreRule], facts, notes });
}

export function buildPageScanReport(snapshot, tabId, words) {
  if (!isScanSnapshot(snapshot) || !isWords(words) || !isCount(tabId)) return null;
  const scan = pickScan(snapshot, tabId, words);
  if (scan === null) return null;

  const findings = scan.findings.slice().sort((a, b) => rankOf(a.severityWord) - rankOf(b.severityWord));
  const kinds = new Set(findings.map((finding) => finding.findingName)).size;
  const highest = SEVERITY_SHOWN.includes(findings[0]?.severityWord) ? findings[0].severityWord : null;

  const inShort = [];
  if (findings.length === 0) inShort.push(SCAN_SENTENCES.noFindingScan);
  else inShort.push(`The newest scan of this tab found ${plural(kinds, "kind")} of pattern worth a closer look.${highest === null ? "" : ` The highest level was ${highest}.`}`);
  if (scan.score !== null) inShort.push(`Its risk score was ${scan.score} out of 100.`);
  if (findings.length > 0) inShort.push(REPORT_SENTENCES.closerLook);

  return createReport("page-scan", readTime(snapshot.loadedAt), [
    section("in-short", "In short", { summary: inShort }),
    pageSection(scan),
    ...findings.map((finding, index) => findingSection(finding, index, words)),
    scoreSection(scan),
    section("limits", "What this report can't say", {
      notes: [SCAN_SENTENCES.newestOnly, SCAN_SENTENCES.notProof, SCAN_SENTENCES.pageText, SCAN_SENTENCES.pageTextCodes, SCAN_SENTENCES.noAddress]
    })
  ]);
}

// The tabs a Page Scan Report can be made for: one stored scan each.
export function listScanTabs(snapshot) {
  if (!isScanSnapshot(snapshot)) return [];
  const ids = snapshot.scans.filter(isPlainRecord).map((entry) => entry.tabId).filter(isCount);
  return [...new Set(ids)].filter((id) => ids.indexOf(id) === ids.lastIndexOf(id)).map((tabId) => ({ tabId }));
}

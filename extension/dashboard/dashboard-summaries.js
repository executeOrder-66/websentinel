// Turns the stored activity record into counts, rows and sentences for the
// dashboard's sections (decision 0013 §5; Lesson 10.16.2 §3, "The Label
// Boundary"). It is the only dashboard file that reads the fields of a
// stored event or a stored scan. Everything that leaves it is a number, a
// sentence written here, or a label from a fixed table here: a stored value
// on no table reads "Other …", and one never stored reads "Not recorded",
// so nothing a page influenced (a tag name, say) reaches the screen. The
// one exception is a scan's site name and reasons, for the Page Scan Report,
// and they leave only as prepared page text (decision 0015 §3). Pure: no
// browser call and no page.
//
// Tables are arrays searched with find(), and the finding names an object
// read with Object.hasOwn(): a plain lookup would answer for "constructor"
// (Lesson 10.16.1 §5). A stored event's level is ignored; the type table
// decides it (Lesson 10.10.1 §4).

import { ACTIVITY_EVENT_TYPES } from "../models/activity-event.js";
import { preparePageText } from "../models/page-text.js";

export const MAX_TIMELINE_ROWS = 100;
export const MAX_RECENT_INSPECTIONS = 25;
export const NOT_RECORDED = "Not recorded";

// The panel's own words for each (inspect/panel.js).
const ELEMENT_LABELS = Object.freeze([
  ["a", "Link"],
  ["area", "Link"],
  ["button", "Button"],
  ["input", "Form field"],
  ["select", "Form field"],
  ["textarea", "Form field"],
  ["form", "Form"],
  ["iframe", "Embedded frame"],
  ["img", "Image"],
  ["svg", "Image"],
  ["video", "Video or audio player"],
  ["audio", "Video or audio player"],
  ["div", "Part of the page"],
  ["span", "Part of the page"],
  ["p", "Text"],
  ["label", "Text"]
]);
const OTHER_ELEMENT = "Other element";

const DESTINATION_LABELS = Object.freeze([
  ["same-origin", "This same site"],
  ["cross-origin", "A different site"],
  ["special-scheme", "Not an ordinary web address"],
  ["invalid", "The address couldn't be read"]
]);
const NO_DESTINATION = "No destination";
const OTHER_DESTINATION = "Other destination";

// Listed from most to least severe, so a position is a sort rank.
export const SEVERITY_ORDER = Object.freeze(["high", "medium", "low"]);
const SEVERITY_WORDS = Object.freeze([
  ["high", "High"],
  ["medium", "Medium"],
  ["low", "Low"]
]);
const OTHER_SEVERITY = "Other level";

const SOURCE_LABELS = Object.freeze([
  ["scan", "A scan"],
  ["inspect", "An inspection"]
]);

const OTHER_FINDING = "Other finding type";

// The latest time a Date can hold; a later number draws as "Invalid Date"
// (Lesson 10.16.3 §3).
const MAX_DATE_MS = 8.64e15;

const isPlainRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function pick(table, value, fallback) {
  if (typeof value !== "string") return fallback;
  const found = table.find(([stored]) => stored === value);
  return found ? found[1] : fallback;
}

export function readTime(value) {
  return Number.isFinite(value) && value > 0 && value <= MAX_DATE_MS ? value : null;
}

// `findingLabels`: finding type -> plain name (presentation.js's
// FINDING_TYPE_LABELS), passed in so this file stays pure.
function readFinding(stored, findingLabels) {
  const type = stored.findingType;
  const known = typeof type === "string" && Object.hasOwn(findingLabels, type);
  return {
    findingType: known ? type : null,
    findingName: Object.hasOwn(stored, "findingType") ? (known ? findingLabels[type] : OTHER_FINDING) : NOT_RECORDED,
    severity: SEVERITY_ORDER.includes(stored.findingSeverity) ? stored.findingSeverity : null,
    severityWord: Object.hasOwn(stored, "findingSeverity") ? pick(SEVERITY_WORDS, stored.findingSeverity, OTHER_SEVERITY) : NOT_RECORDED,
    source: pick(SOURCE_LABELS, stored.source, null) === null ? null : stored.source
  };
}

// One stored entry to one safe event, or null when it isn't a known kind.
export function readActivityEvent(raw, findingLabels) {
  if (!isPlainRecord(raw) || typeof raw.type !== "string" || !Object.hasOwn(ACTIVITY_EVENT_TYPES, raw.type)) {
    return null;
  }

  const definition = ACTIVITY_EVENT_TYPES[raw.type];
  const stored = isPlainRecord(raw.details) ? raw.details : {};
  const counts = {};
  for (const [key, kind] of Object.entries(definition.details)) {
    if (kind === "count") counts[key] = isCount(stored[key]) ? stored[key] : null;
  }

  const event = { type: raw.type, level: definition.level, time: readTime(raw.timestamp), counts };
  if (raw.type === "element-inspected") {
    event.element = Object.hasOwn(stored, "tagName") ? pick(ELEMENT_LABELS, stored.tagName, OTHER_ELEMENT) : NOT_RECORDED;
    event.destination = Object.hasOwn(stored, "destinationCategory")
      ? pick(DESTINATION_LABELS, stored.destinationCategory, OTHER_DESTINATION)
      : NO_DESTINATION;
  }
  if (raw.type === "finding-created") {
    Object.assign(event, readFinding(stored, findingLabels));
  }
  return event;
}

// Every tab's events, read once per draw, in the order the worker stored
// them. `unreadable` counts entries that were no known kind of event.
export function readAllActivity(snapshot, findingLabels) {
  return (snapshot?.activity ?? []).map(({ tabId, items }) => {
    const events = items.map((raw) => readActivityEvent(raw, findingLabels)).filter(Boolean);
    return { tabId, events, unreadable: items.length - events.length };
  });
}

export function summarizeOverview(tabs) {
  const totals = { tabs: tabs.length, events: 0, unreadable: 0, scans: 0, inspections: 0, findings: 0, high: 0, medium: 0, low: 0, otherLevel: 0 };
  for (const tab of tabs) {
    totals.unreadable += tab.unreadable;
    for (const event of tab.events) {
      totals.events += 1;
      if (event.type === "scan-completed") totals.scans += 1;
      if (event.type === "element-inspected") totals.inspections += 1;
      if (event.type === "finding-created") {
        totals.findings += 1;
        totals[event.severity ?? "otherLevel"] += 1;
      }
    }
  }
  return totals;
}

// Each tab's scan count and its newest scan's counts.
export function summarizeScans(tabs) {
  return tabs
    .map((tab) => {
      const scans = tab.events.filter((event) => event.type === "scan-completed");
      return { tabId: tab.tabId, scans: scans.length, latest: scans.at(-1)?.counts ?? null };
    })
    .filter((row) => row.scans > 0);
}

// Finding events by name and severity, most severe first, then most often.
export function summarizeFindings(tabs) {
  const groups = new Map();
  for (const tab of tabs) {
    for (const event of tab.events) {
      if (event.type !== "finding-created") continue;
      const key = `${event.findingName}\u0000${event.severityWord}`;
      const group = groups.get(key) ?? { name: event.findingName, findingType: event.findingType, severity: event.severity, severityWord: event.severityWord, events: 0, fromScans: 0, fromInspections: 0, tabs: new Set() };
      group.events += 1;
      if (event.source === "scan") group.fromScans += 1;
      if (event.source === "inspect") group.fromInspections += 1;
      group.tabs.add(tab.tabId);
      groups.set(key, group);
    }
  }
  const rank = (severity) => (severity === null ? SEVERITY_ORDER.length : SEVERITY_ORDER.indexOf(severity));
  return [...groups.values()]
    .map((group) => ({ ...group, total: group.fromScans + group.fromInspections, tabs: group.tabs.size }))
    .sort((a, b) => rank(a.severity) - rank(b.severity) || b.total - a.total || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// The worker's download-checks reply (decision 0012 §5) as the reports
// need it (decision 0014 §4): { enabled, checked, findings, rows }, with
// the findings by name and severity, most severe first. null when there's
// no reply to read. Only names from `findingLabels` and words from the
// severity table leave here, as for the activity record.
export function summarizeDownloadChecks(reply, findingLabels) {
  if (!isPlainRecord(reply) || reply.type !== "download-checks") return null;
  if (reply.enabled !== true) return { enabled: false, checked: 0, findings: 0, rows: [] };

  const entries = Array.isArray(reply.findings) ? reply.findings : [];
  const groups = new Map();
  for (const entry of entries) {
    const finding = isPlainRecord(entry) && isPlainRecord(entry.finding) ? entry.finding : {};
    const read = readFinding({ findingType: finding.type, findingSeverity: finding.severity }, findingLabels);
    const key = `${read.findingName}\u0000${read.severityWord}`;
    const group = groups.get(key) ?? { name: read.findingName, severity: read.severity, severityWord: read.severityWord, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  const rank = (severity) => (severity === null ? SEVERITY_ORDER.length : SEVERITY_ORDER.indexOf(severity));
  const rows = [...groups.values()].sort((a, b) => rank(a.severity) - rank(b.severity) || b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { enabled: true, checked: isCount(reply.checked) ? reply.checked : 0, findings: entries.length, rows };
}

// ---- A stored scan, for the Page Scan Report (decision 0015 §5) ----------
//
// One tab's newest scan (storage/scan-store.js), read through the same gates
// as the activity record: a count is a safe integer or null, a finding's
// name and level come from the tables. The reasons and the site's name are
// text the page chose, so they leave here only as page text, prepared by
// preparePageText() (decision 0015 §3); nothing raw does.

const CONNECTIONS = Object.freeze([
  ["https:", "Encrypted (https)"],
  ["http:", "Not encrypted (http)"]
]);

const countOrNull = (value) => (isCount(value) ? value : null);

export function readScanRecord(raw, findingLabels) {
  if (!isPlainRecord(raw)) return null;
  const page = isPlainRecord(raw.page) ? raw.page : {};
  const counts = isPlainRecord(raw.counts) ? raw.counts : {};
  const risk = isPlainRecord(raw.risk) ? raw.risk : {};
  const label = (stored) => readFinding({ findingType: stored.type, findingSeverity: stored.severity }, findingLabels);

  return {
    site: preparePageText(page.host),
    // A fixed label for https: and http:, or the protocol as page text.
    connection: pick(CONNECTIONS, page.protocol, null),
    otherProtocol: pick(CONNECTIONS, page.protocol, null) === null ? preparePageText(page.protocol) : null,
    counts: {
      elements: countOrNull(counts.elements),
      links: countOrNull(counts.links),
      buttons: countOrNull(counts.buttons),
      forms: countOrNull(counts.forms),
      iframes: countOrNull(counts.iframes)
    },
    findings: (Array.isArray(raw.findings) ? raw.findings : []).filter(isPlainRecord).map((finding) => {
      const reasons = (Array.isArray(finding.reasons) ? finding.reasons : []).map(preparePageText).filter((reason) => reason !== null);
      // How many reasons the record left out (decision 0036): a count, else 0.
      return { ...label(finding), parts: countOrNull(finding.count), reasons, reasonsNotKept: isCount(finding.reasonsNotKept) ? finding.reasonsNotKept : 0 };
    }),
    score: countOrNull(risk.score),
    contributions: (Array.isArray(risk.contributions) ? risk.contributions : [])
      .filter(isPlainRecord)
      .map((contribution) => ({ ...label(contribution), points: countOrNull(contribution.points) }))
  };
}

function tallyRows(map) {
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || (a.label < b.label ? -1 : 1));
}

// `differentSite`: how many went to a different site, for the reports'
// summary (decision 0014 §4a).
export function summarizeInspections(tabs) {
  const byElement = new Map();
  const byDestination = new Map();
  const differentSite = pick(DESTINATION_LABELS, "cross-origin", null);
  let total = 0;
  for (const tab of tabs) {
    for (const event of tab.events) {
      if (event.type !== "element-inspected") continue;
      total += 1;
      byElement.set(event.element, (byElement.get(event.element) ?? 0) + 1);
      byDestination.set(event.destination, (byDestination.get(event.destination) ?? 0) + 1);
    }
  }
  return { total, differentSite: byDestination.get(differentSite) ?? 0, byElement: tallyRows(byElement), byDestination: tallyRows(byDestination) };
}

// All tabs' events, oldest first, without breaking any tab's own order: a
// time that is missing or goes backwards takes the time of the event before
// it in that tab, and ties fall back to tab id and position (Lesson 10.16.2
// §5, "Ordering Events Across Tabs").
export function orderedTimeline(tabs) {
  const all = [];
  for (const tab of tabs) {
    let floor = -Infinity;
    tab.events.forEach((event, index) => {
      if (event.time !== null && event.time > floor) floor = event.time;
      all.push({ tabId: tab.tabId, event, index, effective: floor });
    });
  }
  return all.sort((a, b) => (a.effective > b.effective) - (a.effective < b.effective) || a.tabId - b.tabId || a.index - b.index);
}

// The newest `limit` entries first, and how many there were.
export function newestTimeline(tabs, notableOnly, limit = MAX_TIMELINE_ROWS) {
  const kept = orderedTimeline(tabs).filter((entry) => !notableOnly || entry.event.level === "notable");
  return { rows: kept.slice().reverse().slice(0, limit), total: kept.length };
}

function count(value, one, many) {
  return value === null ? `${many} not recorded` : `${value} ${value === 1 ? one : many}`;
}

// One fixed sentence per kind of event, built from counts and table labels.
export function describeEvent(event) {
  const c = event.counts;
  switch (event.type) {
    case "scan-completed":
      return `A scan checked ${count(c.elementCount, "part", "parts")} of the page, including ${count(c.linkCount, "link", "links")}, ${count(c.buttonCount, "button", "buttons")}, ${count(c.formCount, "form", "forms")} and ${count(c.iframeCount, "embedded frame", "embedded frames")}. Risk score: ${c.riskScore === null ? "not recorded" : `${c.riskScore}/100`}.`;
    case "element-inspected":
      return `An element was inspected (${event.element}). Destination: ${event.destination}. ${count(c.findingCount, "finding", "findings")}.`;
    case "finding-created":
      return `${pick(SOURCE_LABELS, event.source, "WebSentinel")} found: ${event.findingName} (${event.severityWord}).`;
    default:
      return "An event was recorded.";
  }
}

export function formatTime(time) {
  return time === null ? "No time recorded" : new Date(time).toLocaleTimeString();
}

export function plural(value, one, many) {
  return `${value} ${value === 1 ? one : many}`;
}

// ---- Tab names for the Reports pickers (decision 0017 B) -----------------

// A site as the browser's address parser writes a host: lowercase ASCII
// labels, an IPv4 or bracketed IPv6 address, and an optional port. Shown on
// the screen as the popup shows it, so it's checked rather than prepared:
// anything else isn't shown at all.
const SITE_NAME = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?|\[[0-9a-f:.]{2,45}\])(?::[0-9]{1,5})?$/;
const MAX_SITE_NAME = 260;

const isSiteName = (value) => typeof value === "string" && value.length <= MAX_SITE_NAME && SITE_NAME.test(value);

// tabId -> the site of that tab's stored scan. A tab claimed by two
// records names no site, as listScanTabs() lists it nowhere.
export function scanSitesByTab(snapshot) {
  const counts = new Map();
  const sites = new Map();
  for (const entry of Array.isArray(snapshot?.scans) ? snapshot.scans : []) {
    if (!Number.isSafeInteger(entry?.tabId)) continue;
    counts.set(entry.tabId, (counts.get(entry.tabId) ?? 0) + 1);
    const host = entry.record?.page?.host;
    if (isSiteName(host)) sites.set(entry.tabId, host);
  }
  for (const [tabId, count] of counts) if (count > 1) sites.delete(tabId);
  return sites;
}

// A picker's label: { tabId, events } for the Tab Activity Report, { tabId }
// for the Page Scan Report. "(newest scan)" says where the name comes from,
// since a tab's events can come from more than one page, and the number
// stays last, as the report's text names the tab by it.
export function describeReportTab(tab, site) {
  const named = isSiteName(site) ? site : null;
  if (tab.events === undefined) return named === null ? `Tab ${tab.tabId}` : `${named}, tab ${tab.tabId}`;
  const events = plural(tab.events, "event", "events");
  return named === null ? `A tab with no scan, ${events}, tab ${tab.tabId}` : `${named} (newest scan), ${events}, tab ${tab.tabId}`;
}

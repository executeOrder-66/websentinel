// The dashboard's sections (decision 0013 §5; Lessons 10.16.2 and 10.16.3):
// these seven, and Reports from reports-section.js before Settings
// (decision 0014 §5). A section is { id, title, render(container, snapshot,
// page) }.
// Each draws from the snapshot through dashboard-summaries.js, the only
// file that reads stored fields, and puts on the page only numbers, fixed
// sentences and table labels. Each says what it can't say: which page or
// element, and that a count of findings isn't a count of problems.
//
// `page` is the shell's: { redraw(focusKey) }, to draw again after a
// control changes, keeping focus on the named element.
//
// Uses popup/presentation.js's FINDING_TYPE_LABELS, describeFindingContext(),
// createSeverityBadge() and describeDownloadChecks(), loaded before the
// module as a classic script, so finding names and the download count read
// the same as in the popup and the report.
//
// The sections describe what the activity record holds, never what
// happened in the session: Clear activity and a closed tab remove events,
// so "nothing has been recorded" would be false after either.

import {
  NOT_RECORDED,
  MAX_RECENT_INSPECTIONS,
  readAllActivity,
  summarizeOverview,
  summarizeScans,
  summarizeFindings,
  summarizeInspections,
  orderedTimeline,
  newestTimeline,
  describeEvent,
  formatTime,
  plural
} from "./dashboard-summaries.js";
import { MAX_EVENTS_PER_TAB } from "../storage/activity-store.js";
import { MAX_DOWNLOAD_FINDINGS } from "../downloads/download-watch.js";
import { appendElement, appendDataTable, appendNote, appendSectionLink, appendActionButton, announce } from "./dashboard-view.js";
import { requestClearActivity, openSettingsPage, showDownload, openFileCheck } from "./dashboard-actions.js";
import { REPORTS_SECTION } from "./reports-section.js";

const NOT_A_VERDICT =
  "A finding event is one rule result: scanning or inspecting the same thing twice records it twice. These counts aren't a count of problems, and no finding doesn't mean a page is safe.";
const SESSION_NOTE =
  "The activity record is kept in memory only. It's emptied when the browser closes or WebSentinel is reloaded, updated or turned off, and a tab's events go when the tab closes. Nothing here is sent anywhere.";

const tabsOf = (snapshot) => readAllActivity(snapshot, FINDING_TYPE_LABELS);
const count = (value) => (value === null ? NOT_RECORDED : String(value));

// ---- Overview ----------------------------------------------------------------

function renderOverview(container, snapshot) {
  const totals = summarizeOverview(tabsOf(snapshot));

  appendElement(container, "p", "What WebSentinel did when you asked it to, as counts from its activity record. A count isn't a verdict about any page.");
  if (totals.events === 0) {
    appendElement(container, "p", "The activity record is empty. Scan a page or inspect an element, and it appears here.");
  }

  const rows = [
    ["Tabs with recorded activity", String(totals.tabs)],
    ["Scans", String(totals.scans)],
    ["Elements inspected", String(totals.inspections)],
    ["Finding events", String(totals.findings)],
    ["Finding events: high", String(totals.high)],
    ["Finding events: medium", String(totals.medium)],
    ["Finding events: low", String(totals.low)]
  ];
  if (totals.otherLevel > 0) rows.push(["Finding events: other level", String(totals.otherLevel)]);
  appendDataTable(container, "The activity record at a glance", ["Measure", "Count"], rows);
  appendNote(container, NOT_A_VERDICT);

  appendElement(container, "h2", "What's kept");
  appendDataTable(container, "What WebSentinel keeps, and its limits", ["Record", "Held", "Limit"], [
    ["Activity record", `${plural(totals.events, "event", "events")} in ${plural(totals.tabs, "tab", "tabs")}`, `${MAX_EVENTS_PER_TAB} per tab`],
    ["Scan reports", plural(snapshot.reports, "tab", "tabs"), "The latest scan per tab"],
    ["Download findings", snapshot.downloads?.enabled ? String(snapshot.downloads.findings.length) : "Download checks are off", `${MAX_DOWNLOAD_FINDINGS} in all`]
  ]);
  appendNote(container, SESSION_NOTE);
  if (totals.unreadable + snapshot.skipped > 0) {
    appendNote(container, `Stored entries not recognised: ${totals.unreadable + snapshot.skipped}.`);
  }

  appendElement(container, "h2", "Details");
  const list = appendElement(container, "ul");
  list.className = "link-list";
  for (const [id, text] of [
    ["scans", "Scans: each tab's newest scan"],
    ["findings", "Findings: by name and level"],
    ["inspections", "Inspections: the elements you inspected"],
    ["activity", "Activity: everything, newest first"]
  ]) {
    appendSectionLink(appendElement(list, "li"), id, text);
  }
}

// ---- Scans ------------------------------------------------------------------------

function renderScans(container, snapshot) {
  const rows = summarizeScans(tabsOf(snapshot));

  appendElement(container, "p", "Each tab's newest scan, as counts. A scan records how many things it checked, not which ones, and no page address.");
  if (rows.length === 0) {
    appendElement(container, "p", "The activity record holds no scan.");
    return;
  }
  appendDataTable(
    container,
    "Scans by tab",
    ["Tab", "Scans", "Parts of the page", "Links", "Buttons", "Forms", "Embedded frames", "Risk score"],
    rows.map(({ tabId, scans, latest }) => [
      `Tab ${tabId}`,
      String(scans),
      count(latest.elementCount),
      count(latest.linkCount),
      count(latest.buttonCount),
      count(latest.formCount),
      count(latest.iframeCount),
      latest.riskScore === null ? NOT_RECORDED : `${latest.riskScore}/100`
    ])
  );
  appendNote(container, "\"Tab 12\" is the browser's number for the tab. The full report for a tab's latest scan opens from the popup on that tab.");
}

// ---- Findings -----------------------------------------------------------------

function renderFindings(container, snapshot) {
  const groups = summarizeFindings(tabsOf(snapshot));

  appendElement(container, "p", "Finding events in the activity record, by name and level. A finding names a pattern a rule matched. It doesn't say what the page does.");
  if (groups.length === 0) {
    appendElement(container, "p", "The activity record holds no finding. That doesn't mean a page is safe.");
  } else {
    appendDataTable(
      container,
      "Finding events by name and level",
      ["Finding", "Level", "From scans", "From inspections", "Tabs"],
      groups.map((group) => [group.name, group.severityWord, String(group.fromScans), String(group.fromInspections), String(group.tabs)])
    );
    const contexts = groups.map((group) => group.findingType).filter(Boolean);
    for (const type of [...new Set(contexts)]) {
      const line = describeFindingContext(type);
      if (line) appendNote(container, `${FINDING_TYPE_LABELS[type]}: ${line}`);
    }
  }
  appendNote(container, NOT_A_VERDICT);
}

// ---- Inspections ----------------------------------------------------------------

function renderInspections(container, snapshot) {
  const tabs = tabsOf(snapshot);
  const summary = summarizeInspections(tabs);

  appendElement(container, "p", "Elements you inspected, from the activity record: what kind of element, and what kind of destination. No text, address or file name is kept.");
  if (summary.total === 0) {
    appendElement(container, "p", "The activity record holds no inspection.");
    return;
  }
  appendElement(container, "p", `Elements inspected: ${summary.total}.`);
  appendDataTable(container, "Inspections by kind of element", ["Element", "Inspections"], summary.byElement.map((row) => [row.label, String(row.count)]));
  appendDataTable(container, "Inspections by destination", ["Destination", "Inspections"], summary.byDestination.map((row) => [row.label, String(row.count)]));

  const recent = orderedTimeline(tabs)
    .filter((entry) => entry.event.type === "element-inspected")
    .reverse()
    .slice(0, MAX_RECENT_INSPECTIONS);
  appendDataTable(
    container,
    `Newest inspections (up to ${MAX_RECENT_INSPECTIONS})`,
    ["Element", "Tab", "Time", "Destination", "Findings"],
    recent.map(({ tabId, event }) => [event.element, `Tab ${tabId}`, formatTime(event.time), event.destination, count(event.counts.findingCount)])
  );
}

// ---- Activity -----------------------------------------------------------------------

// Outside the elements, because a refresh replaces them (Lesson 10.16.2 §7).
const activityView = { notableOnly: false, confirming: false };

// Leaving the section cancels a clear waiting for its second step.
window.addEventListener("hashchange", () => {
  activityView.confirming = false;
});

function clearMessage(result) {
  if (!result.ok) return "The activity record couldn't be cleared.";
  if (result.cleared === 0) return "There was no activity to clear.";
  return `Cleared the activity record for ${plural(result.cleared, "tab", "tabs")}.`;
}

function appendActivityControls(container, totals, page) {
  const controls = appendElement(container, "div");
  controls.className = "actions";

  const label = appendElement(controls, "label");
  label.className = "check";
  const box = appendElement(label, "input");
  box.type = "checkbox";
  box.checked = activityView.notableOnly;
  box.dataset.focusKey = "notable-only";
  box.addEventListener("change", () => {
    activityView.notableOnly = box.checked;
    page.redraw("notable-only");
  });
  appendElement(label, "span", "Show findings only");

  if (!activityView.confirming) {
    appendActionButton(controls, "Clear activity", "clear", () => {
      activityView.confirming = true;
      page.redraw("clear-cancel");
    });
    return;
  }

  appendElement(controls, "span", `Clear ${plural(totals.events, "event", "events")} from ${plural(totals.tabs, "tab", "tabs")}? This can't be undone.`);
  // Cancel first, and focused: pressing Enter twice must not clear anything
  // (Lesson 10.16.2 §7 found the first build clearing on a double Enter).
  appendActionButton(controls, "Cancel", "clear-cancel", () => {
    activityView.confirming = false;
    page.redraw("clear");
  });
  appendActionButton(controls, "Yes, clear activity", "clear-confirm", async () => {
    activityView.confirming = false;
    page.redraw("clear");
    announce(clearMessage(await requestClearActivity()));
  }).classList.add("confirm");
}

function renderActivity(container, snapshot, page) {
  const tabs = tabsOf(snapshot);
  const totals = summarizeOverview(tabs);
  const timeline = newestTimeline(tabs, activityView.notableOnly);

  appendElement(container, "p", "What WebSentinel did and found, from its activity record, newest first. \"Finding\" marks a finding; it's a display hint, not a verdict.");
  appendActivityControls(container, totals, page);

  if (timeline.total === 0) {
    appendElement(container, "p", activityView.notableOnly ? "The activity record holds no finding." : "The activity record is empty.");
  } else {
    appendDataTable(
      container,
      "Activity, newest first",
      ["Event", "Tab", "Time", "Kind"],
      timeline.rows.map(({ tabId, event }) => [describeEvent(event), `Tab ${tabId}`, formatTime(event.time), event.level === "notable" ? "Finding" : "Action"])
    );
    if (timeline.total > timeline.rows.length) {
      appendNote(container, `Showing the newest ${timeline.rows.length} of ${timeline.total}.`);
    }
  }
  appendNote(container, "Within a tab, events are in the order WebSentinel recorded them. Across tabs they're interleaved by time, and events in the same millisecond have no known order.");
  appendNote(container, SESSION_NOTE);
}

// ---- Downloads ------------------------------------------------------------------------

function appendOpenSettings(container, text) {
  const actions = appendElement(container, "div");
  actions.className = "actions";
  appendActionButton(actions, "Open settings", "open-settings", async () => {
    announce((await openSettingsPage()) ? "The settings page was opened or brought forward." : "The settings page couldn't be opened.");
  });
  if (text) appendElement(actions, "span", text);
}

// The file check (decision 0047 §4.1): offered whatever the download checks'
// state, since it needs no permission.
function appendCheckFile(container) {
  const actions = appendElement(container, "div");
  actions.className = "actions";
  appendActionButton(actions, "Check a file", "check-file", async () => {
    announce((await openFileCheck()) ? "The file check was opened in a new tab." : "The file check couldn't be opened.");
  });
  appendElement(actions, "span", "Choose a file on this computer to check what it is. It isn't sent anywhere.");
}

function renderDownloads(container, snapshot) {
  const checks = snapshot.downloads;

  appendCheckFile(container);
  appendElement(container, "p", "Finished downloads WebSentinel checked: whether the file that arrived was a different kind of file than its address or name suggested. No file name or address is kept.");
  if (checks === null || checks === undefined) {
    appendElement(container, "p", "WebSentinel couldn't read its download checks.");
    return;
  }
  if (!checks.enabled) {
    appendElement(container, "p", "Download checks are off.");
    appendOpenSettings(container, "They're turned on in settings.");
    return;
  }

  const findings = Array.isArray(checks.findings) ? checks.findings : [];
  appendElement(container, "p", describeDownloadChecks(Number.isSafeInteger(checks.checked) ? checks.checked : 0, findings.length));
  appendNote(container, "A report saved from WebSentinel isn't counted here.");
  if (findings.length === 0) return;

  const list = appendElement(container, "ul");
  list.className = "finding-list";
  for (const { id, at, exists, finding } of findings) {
    const item = appendElement(list, "li");
    item.append(createSeverityBadge(finding.severity));
    appendElement(item, "strong", describeFindingType(finding.type));
    const reasons = appendElement(item, "ul");
    for (const reason of finding.reasons) appendElement(reasons, "li", reason);
    appendNote(item, Number.isFinite(at) ? `Finished at ${formatTime(at)}` : "No time recorded");
    if (exists) appendActionButton(item, "Show in folder", `show-${id}`, () => showDownload(id));
  }
}

// ---- Settings ----------------------------------------------------------------------------

function renderSettings(container, snapshot) {
  const settings = snapshot.settings ?? {};

  appendElement(container, "p", "How WebSentinel is set up. Nothing on this page changes a setting, and it shows no site names.");
  appendDataTable(container, "Settings", ["Setting", "Now"], [
    ["Blocked sites", settings.blockedSites === null || settings.blockedSites === undefined ? "Couldn't be read" : plural(settings.blockedSites, "site", "sites")],
    [
      "When you open a blocked site",
      settings.action === "warn" ? "Show a warning" : settings.action === "stop" ? "Stop it" : "Couldn't be read"
    ],
    ["Download checks", settings.downloadChecks === true ? "On" : settings.downloadChecks === false ? "Off" : "Couldn't be read"]
  ]);
  appendOpenSettings(container, "Blocked sites and download checks are changed there.");
}

export const DASHBOARD_SECTIONS = Object.freeze([
  Object.freeze({ id: "overview", title: "Overview", render: renderOverview }),
  Object.freeze({ id: "scans", title: "Scans", render: renderScans }),
  Object.freeze({ id: "findings", title: "Findings", render: renderFindings }),
  Object.freeze({ id: "inspections", title: "Inspections", render: renderInspections }),
  Object.freeze({ id: "activity", title: "Activity", render: renderActivity }),
  Object.freeze({ id: "downloads", title: "Downloads", render: renderDownloads }),
  REPORTS_SECTION,
  Object.freeze({ id: "settings", title: "Settings", render: renderSettings })
]);

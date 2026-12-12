// Tests for extension/popup/downloads-line.js, the popup's Downloads
// section (decision 0012 §5), on the fake page with the real
// presentation.js. The worker's answer is tests/download-watch.test.js's.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fakePage, loadPage } from "./helpers/fake-page.js";
import { askWorkerGlobals, limitClock } from "./helpers/ask-worker.js";

const POPUP_HTML = readFileSync(new URL("../extension/popup/popup.html", import.meta.url), "utf8");
const PRESENTATION = readFileSync(new URL("../extension/popup/presentation.js", import.meta.url), "utf8");

const FINDING = {
  type: "download-type-mismatch",
  severity: "medium",
  score: 25,
  reasons: [
    'The download\'s address ends in ".mp4", which is an audio or video file, but the file that arrived ends in ".exe", which is a program or installer.',
    "WebSentinel didn't open the file or check what it does."
  ],
  count: 1
};

const PERMISSIONS = { permissions: ["downloads"] };

// `reply` is the worker's answer, or a function of whether the permission is
// granted, so a switch changes what the worker says next. `grants` is what
// the browser answers a request with; `failing` makes the call throw.
async function openSection(reply, clock, { granted = false, grants = true, failing = false } = {}) {
  const page = fakePage({
    "downloads-status": "p",
    "downloads-list": "ul",
    "downloads-toggle": "button",
    "downloads-check-file": "button",
    "downloads-note": "p"
  });
  // As popup.html has them.
  page.byId["downloads-toggle"].hidden = true;
  page.byId["downloads-note"].hidden = true;
  const presentation = vm.createContext({ document: page.document });
  vm.runInContext(PRESENTATION, presentation);
  const shown = [];
  const opened = [];
  const calls = [];
  const asked = [];
  const chrome = {
    runtime: {
      sendMessage: async (message) => {
        assert.deepEqual(message, { type: "download-checks" });
        asked.push(granted);
        const answer = typeof reply === "function" ? reply(granted) : reply;
        if (answer instanceof Error) throw answer;
        return answer;
      },
      getURL: (path) => `chrome-extension://websentinel-id/${path}`
    },
    permissions: {
      request: async (permissions) => {
        calls.push(["request", permissions]);
        if (failing) throw new Error("not in a gesture");
        granted = grants;
        return grants;
      },
      remove: async (permissions) => {
        calls.push(["remove", permissions]);
        if (failing) throw new Error("couldn't");
        granted = false;
        return true;
      }
    },
    tabs: { create: async (options) => opened.push(options) },
    downloads: { show: (id) => shown.push(id) }
  };
  const module = await loadPage(new URL("../extension/popup/downloads-line.js", import.meta.url).href, {
    document: page.document,
    describeFindingType: presentation.describeFindingType,
    describeFindingContext: presentation.describeFindingContext,
    createSeverityBadge: presentation.createSeverityBadge,
    describeDownloadChecks: presentation.describeDownloadChecks,
    chrome,
    // ask-worker.js, which popup.html loads first (decision 0035).
    ...askWorkerGlobals(chrome, clock)
  });
  if (clock?.onStart) clock.onStart(page);
  await module.downloadsLineShown;
  const byId = (id) => page.byId[id];
  return {
    module,
    status: () => byId("downloads-status").textContent,
    items: () => (byId("downloads-list").hidden ? [] : byId("downloads-list").children),
    toggle: () => (byId("downloads-toggle").hidden ? null : byId("downloads-toggle").textContent),
    clickToggle: () => byId("downloads-toggle").dispatch("click"),
    note: () => (byId("downloads-note").hidden ? null : byId("downloads-note").textContent),
    checkFileShown: () => !byId("downloads-check-file").hidden,
    clickCheckFile: () => byId("downloads-check-file").dispatch("click"),
    calls,
    asked,
    opened,
    shown,
    setGrants: (value) => (grants = value)
  };
}

test("popup.html has the section and loads its script after presentation.js", () => {
  for (const id of ["downloads-status", "downloads-list", "downloads-toggle", "downloads-check-file", "downloads-note"]) {
    assert.ok(POPUP_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(POPUP_HTML.indexOf('src="presentation.js"') < POPUP_HTML.indexOf('src="downloads-line.js"'));
});

// Decision 0051 §3.1: the popup's one Settings button, at the top, took
// the place of this section's.
test("the section has no Settings button of its own", () => {
  const section = /<section class="downloads">[\s\S]*?<\/section>/.exec(POPUP_HTML)[0];
  assert.doesNotMatch(section, /Settings/);
  assert.ok(!POPUP_HTML.includes('id="downloads-settings"'));
});

const OFF = "Off. Turn it on to check each finished download's file type. Your browser may ask you to allow it.";
const checks = (on) => (on ? { type: "download-checks", enabled: true, checked: 0, findings: [] } : { type: "download-checks", enabled: false });

test("off: says so, says the browser may ask, and offers Turn on download checks", async () => {
  const section = await openSection({ type: "download-checks", enabled: false });
  assert.equal(section.status(), OFF);
  assert.equal(section.toggle(), "Turn on download checks");
  assert.equal(section.note(), null);
  // Decision 0050: the browser may not ask, so never "will ask".
  assert.doesNotMatch(section.status(), /will ask/);
});

// Decision 0051 §3.2: the settings page's switch, in the popup too.
test("Turn on download checks asks the browser, then shows what the worker says", async () => {
  const section = await openSection(checks);
  await section.clickToggle();
  assert.deepEqual(section.calls, [["request", PERMISSIONS]]);
  assert.deepEqual(section.asked, [false, true], "asked again after the grant");
  assert.equal(section.status(), `On. No download has been checked ${"since the browser or WebSentinel last started, or the checks were turned on"}.`);
  assert.equal(section.toggle(), "Turn off download checks");
  assert.equal(section.note(), null);
});

test("Turn off download checks gives the permission back, then shows Off", async () => {
  const section = await openSection(checks, undefined, { granted: true });
  assert.equal(section.toggle(), "Turn off download checks");
  await section.clickToggle();
  assert.deepEqual(section.calls, [["remove", PERMISSIONS]]);
  assert.deepEqual(section.asked, [true, false]);
  assert.equal(section.status(), OFF);
  assert.equal(section.toggle(), "Turn on download checks");
});

test("a request the browser doesn't grant says so; a failed call changes nothing", async () => {
  const declined = await openSection(checks, undefined, { grants: false });
  await declined.clickToggle();
  assert.equal(declined.status(), OFF);
  assert.equal(declined.toggle(), "Turn on download checks");
  assert.equal(declined.note(), "The browser didn't grant the permission.");

  const failing = await openSection(checks, undefined, { granted: true, failing: true });
  await failing.clickToggle();
  assert.deepEqual(failing.asked, [true], "not asked again: nothing changed");
  assert.equal(failing.toggle(), "Turn off download checks");
  assert.equal(failing.note(), "WebSentinel couldn't change this. Try again.");
});

// A note from an earlier press goes with the next one.
test("a press clears the last press's note", async () => {
  const section = await openSection(checks, undefined, { grants: false });
  await section.clickToggle();
  assert.equal(section.note(), "The browser didn't grant the permission.");
  section.setGrants(true);
  await section.clickToggle();
  assert.equal(section.toggle(), "Turn off download checks");
  assert.equal(section.note(), null);
});

test("popup.html starts the switch and its note hidden, beside Check a file", () => {
  assert.match(POPUP_HTML, /<button id="downloads-toggle" type="button" hidden><\/button>\s*<button id="downloads-check-file"/);
  assert.match(POPUP_HTML, /<p id="downloads-note" class="downloads-note" hidden><\/p>/);
});

// The popup's words are the settings page's (downloads/download-switch.js).
test("the switch's words are the settings page's", async () => {
  const { DOWNLOAD_SWITCH_TEXT } = await import("../extension/downloads/download-switch.js");
  assert.deepEqual({ ...DOWNLOAD_SWITCH_TEXT }, {
    turnOn: "Turn on download checks",
    turnOff: "Turn off download checks",
    declined: "The browser didn't grant the permission.",
    failed: "WebSentinel couldn't change this. Try again."
  });
});

// The count lives in session storage: a browser restart, reloading or
// turning off WebSentinel, and turning the checks off each empty it. The
// sentence names all three, not just the browser (Brave check, 2026-10-26).
const SINCE = "since the browser or WebSentinel last started, or the checks were turned on";

test("on: nothing checked yet, or downloads checked with nothing to report", async () => {
  assert.equal(
    (await openSection({ type: "download-checks", enabled: true, checked: 0, findings: [] })).status(),
    `On. No download has been checked ${SINCE}.`
  );
  const checked = await openSection({ type: "download-checks", enabled: true, checked: 3, findings: [] });
  assert.equal(
    checked.status(),
    `Checked 3 downloads ${SINCE}. None was a different kind of file than its name or address suggested. That doesn't mean they're safe.`
  );
  assert.equal(checked.toggle(), "Turn off download checks");
  assert.equal(
    (await openSection({ type: "download-checks", enabled: true, checked: 1, findings: [] })).status().split(".")[0],
    `Checked 1 download ${SINCE}`
  );
});

test("each finding: badge, name, context, reasons, time, and Show in folder only when the file is there", async () => {
  const at = new Date(2026, 9, 26, 14, 32).getTime();
  const section = await openSection({
    type: "download-checks",
    enabled: true,
    checked: 2,
    findings: [
      { id: 7, at, exists: true, finding: FINDING },
      { id: 5, at, exists: false, finding: FINDING }
    ]
  });

  assert.equal(section.status(), `Checked 2 downloads ${SINCE}.`);
  const [first, second] = section.items();
  assert.match(first.text, /Severity: Medium/);
  assert.match(first.text, /Downloaded file doesn't match its name or address/);
  assert.match(first.text, /A program named or linked like a document is a common way to get one opened by mistake\./);
  for (const reason of FINDING.reasons) assert.ok(first.text.includes(reason), reason);
  assert.match(first.text, /Finished at /);

  const showButton = first.children.find((child) => child.tagName === "BUTTON");
  assert.equal(showButton.textContent, "Show in folder");
  await showButton.dispatch("click");
  assert.deepEqual(section.shown, [7]);
  assert.equal(second.children.some((child) => child.tagName === "BUTTON"), false);
});

// Decision 0047 §4.1: the file check needs no permission, so its button is
// there whether the checks are on, off or unanswered.
test("Check a file opens the file check in a new tab, whatever the checks' state", async () => {
  assert.match(POPUP_HTML, /<button id="downloads-check-file" type="button">Check a file<\/button>/);
  for (const reply of [
    { type: "download-checks", enabled: false },
    { type: "download-checks", enabled: true, checked: 0, findings: [] },
    new Error("no worker")
  ]) {
    const section = await openSection(reply);
    assert.ok(section.checkFileShown());
    await section.clickCheckFile();
    assert.deepEqual(section.opened, [{ url: "chrome-extension://websentinel-id/file-check/file-check.html" }]);
  }
});

test("no answer from the worker says so, with no switch: there's no state to switch from", async () => {
  for (const reply of [new Error("no worker"), undefined, { type: "download-checks-error" }]) {
    const section = await openSection(reply);
    assert.equal(section.status(), "WebSentinel couldn't read its download checks.");
    assert.equal(section.toggle(), null);
    await section.clickToggle();
    assert.deepEqual(section.calls, []);
  }
});

// Decision 0035: a worker that never answers.
test("with no answer, after 15 seconds, the section says it couldn't read its download checks", async () => {
  const clock = limitClock((page) => page.byId["downloads-status"].textContent);
  const section = await openSection(new Promise(() => {}), clock);
  await clock.done;
  assert.deepEqual(clock.seen.ms, [15000]);
  assert.notEqual(clock.seen.before, "WebSentinel couldn't read its download checks.", "not before the limit");
  assert.equal(section.status(), "WebSentinel couldn't read its download checks.");
});

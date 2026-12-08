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

async function openSection(reply, clock) {
  const page = fakePage({ "downloads-status": "p", "downloads-list": "ul", "downloads-settings": "button", "downloads-check-file": "button" });
  const presentation = vm.createContext({ document: page.document });
  vm.runInContext(PRESENTATION, presentation);
  const shown = [];
  const opened = [];
  let optionsOpened = 0;
  const chrome = {
    runtime: {
      sendMessage: async (message) => {
        assert.deepEqual(message, { type: "download-checks" });
        if (reply instanceof Error) throw reply;
        return reply;
      },
      openOptionsPage: () => (optionsOpened += 1),
      getURL: (path) => `chrome-extension://websentinel-id/${path}`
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
    settingsShown: () => !byId("downloads-settings").hidden,
    clickSettings: () => byId("downloads-settings").dispatch("click"),
    checkFileShown: () => !byId("downloads-check-file").hidden,
    clickCheckFile: () => byId("downloads-check-file").dispatch("click"),
    opened,
    shown,
    optionsOpened: () => optionsOpened
  };
}

test("popup.html has the section and loads its script after presentation.js", () => {
  for (const id of ["downloads-status", "downloads-list", "downloads-settings", "downloads-check-file"]) {
    assert.ok(POPUP_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(POPUP_HTML.indexOf('src="presentation.js"') < POPUP_HTML.indexOf('src="downloads-line.js"'));
});

test("off: says so, and offers the settings page", async () => {
  const section = await openSection({ type: "download-checks", enabled: false });
  assert.equal(section.status(), "Off. Turn it on in settings to check each finished download's file type.");
  assert.ok(section.settingsShown());
  await section.clickSettings();
  assert.equal(section.optionsOpened(), 1);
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
  assert.equal(checked.settingsShown(), false);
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

test("no answer from the worker says so", async () => {
  for (const reply of [new Error("no worker"), undefined, { type: "download-checks-error" }]) {
    assert.equal((await openSection(reply)).status(), "WebSentinel couldn't read its download checks.");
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

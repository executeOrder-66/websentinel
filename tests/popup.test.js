// Tests for extension/popup/popup.js -- which renders, and must not compute.
//
// popup.js is a classic script that reads the DOM and chrome.runtime at load
// time, so it runs here in a node:vm sandbox with a fake of each, after
// presentation.js, the way popup.html loads them. The fake DOM is only as
// rich as popup.js needs; the popup's real rendering is checked by the
// browser smoke tests in docs/phases.md.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";
import { limitClock } from "./helpers/ask-worker.js";

const POPUP_SOURCES = ["popup/presentation.js", "popup/ask-worker.js", "popup/popup.js"].map((file) =>
  readFileSync(path.join(EXTENSION_ROOT, file), "utf8")
);
const POPUP_HTML = readFileSync(path.join(EXTENSION_ROOT, "popup/popup.html"), "utf8");
const INITIAL_PAGE_STATUS = POPUP_HTML.match(/<p id="page-status">([^<]*)<\/p>/)[1];

function fakeElement() {
  const declarations = {};
  return {
    textContent: "",
    hidden: false,
    className: "",
    children: [],
    style: { declarations, setProperty: (name, value) => (declarations[name] = value) },
    handlers: {},
    addEventListener(type, handler) { this.handlers[type] = handler; },
    appendChild(child) { this.children.push(child); },
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; }
  };
}

// Loads the popup's scripts, clicks Scan Page, and returns the DOM it
// rendered into plus the tabs it asked to open.
async function scanWith(sendMessage, clock = { setTimeout, clearTimeout }) {
  const nodes = {
    "scan-button": fakeElement(),
    "page-status": fakeElement(),
    "status-severity": fakeElement(),
    status: fakeElement(),
    "findings-section": fakeElement(),
    "findings-list": fakeElement(),
    "findings-note": fakeElement(),
    "report-button": fakeElement()
  };
  nodes["page-status"].textContent = INITIAL_PAGE_STATUS;
  nodes["report-button"].hidden = true;
  nodes["status-severity"].hidden = true;

  const opened = [];
  const context = vm.createContext({
    // ask-worker.js's time limit (decision 0035).
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    console: { ...console, error() {} },
    document: { getElementById: (id) => nodes[id], createElement: fakeElement },
    chrome: {
      runtime: { sendMessage, getURL: (file) => `chrome-extension://abc/${file}` },
      tabs: { create: (options) => opened.push(options.url) }
    }
  });

  for (const source of POPUP_SOURCES) {
    vm.runInContext(source, context);
  }

  const clicked = nodes["scan-button"].handlers.click();
  if (clock.onClick) clock.onClick(nodes);
  await clicked;
  return { ...nodes, opened };
}

function summary(overrides = {}) {
  return {
    type: "scan-response",
    tabId: 7,
    report: "saved",
    page: { host: "youtube.com", protocol: "https:" },
    counts: { elements: 1, links: 1, buttons: 2, forms: 1, iframes: 0 },
    score: 0,
    findings: [],
    ...overrides
  };
}

function part(findingItem, className) {
  return findingItem.children.find((child) => child.className === className)?.textContent;
}

// The one line under a finding's label: a severity badge, then
// " · 3 parts of the page", read as "High · 3 parts of the page".
function meta(findingItem) {
  return findingItem.children
    .find((child) => child.className === "finding-meta")
    .children.map((span) => span.textContent)
    .join("");
}

function badge(findingItem) {
  return findingItem.children.find((child) => child.className === "finding-meta").children[0];
}

// The headline's severity line: a badge, then its label. Text pieces are
// strings; elements contribute their textContent.
function headlineSeverity(nodes) {
  const line = nodes["status-severity"];
  return line.hidden ? null : line.children.map((child) => (typeof child === "string" ? child : child.textContent)).join("");
}

test("before any scan, the page line says it hasn't been scanned", () => {
  assert.equal(INITIAL_PAGE_STATUS, "Not scanned yet");
});

test("popup.html loads presentation.js before popup.js", () => {
  assert.ok(POPUP_HTML.indexOf('src="presentation.js"') < POPUP_HTML.indexOf('src="popup.js"'));
});

test("with no findings, the headline is the score alone", async () => {
  const nodes = await scanWith(async () => summary());

  assert.equal(nodes["page-status"].textContent, "youtube.com");
  assert.equal(nodes.status.textContent, "Risk score: 0/100.");
  assert.equal(headlineSeverity(nodes), null, "no badge without findings");
});

test("with findings, the headline names the highest severity, then the score", async () => {
  const nodes = await scanWith(async () =>
    summary({
      score: 50,
      findings: [
        { type: "new-tab-opener-access", severity: "low", count: 1 },
        { type: "suspicious-url-structure", severity: "high", count: 9 }
      ]
    })
  );

  assert.equal(headlineSeverity(nodes), "Highest severity: High");
  assert.equal(nodes["status-severity"].children[0].className, "severity-badge severity-high");
  assert.equal(nodes.status.textContent, "Risk score: 50/100.");
});

test("each finding type gets one line, highest severity first, without reasons", async () => {
  const nodes = await scanWith(async () =>
    summary({
      score: 75,
      findings: [
        { type: "new-tab-opener-access", severity: "low", count: 1 },
        { type: "text-destination-mismatch", severity: "medium", count: 3 },
        { type: "suspicious-url-structure", severity: "high", count: 9 }
      ]
    })
  );

  const lines = nodes["findings-list"].children;
  assert.deepEqual(
    lines.map((line) => part(line, "finding-type")),
    [
      "Unusual link address",
      "Link text names a different site",
      "Link lets the new tab redirect this page"
    ]
  );
  // Severity and count share one line, so six finding types fit without
  // the popup scrolling as far (2026-10-09 smoke test).
  assert.equal(meta(lines[0]), "Severity: High · 9 parts of the page");
  assert.equal(meta(lines[1]), "Severity: Medium · 3 parts of the page");
  assert.equal(meta(lines[2]), "Severity: Low · 1 part of the page");
  // Red, orange and yellow fills, with the level written in each.
  assert.deepEqual(
    lines.map((line) => [badge(line).className, badge(line).style.declarations.background]),
    [
      ["severity-badge severity-high", "#c62828"],
      ["severity-badge severity-medium", "#ef6c00"],
      ["severity-badge severity-low", "#fbc02d"]
    ]
  );
  assert.equal(lines[0].children.length, 2, "label and one meta line, nothing else");
  assert.equal(part(lines[0], "finding-reasons"), undefined);
});

// The new-tab rule runs per tab opened, not per element (decision 0004).
test("a new-tab finding counts tabs, not elements", async () => {
  const nodes = await scanWith(async () =>
    summary({ score: 25, findings: [{ type: "new-tab-after-press", severity: "medium", count: 2 }] })
  );
  const [line] = nodes["findings-list"].children;

  assert.equal(part(line, "finding-type"), "New tab opened right after a click");
  assert.equal(meta(line), "Severity: Medium · 2 new tabs");
});

test("an unknown finding type falls back to its raw type rather than vanishing", async () => {
  const nodes = await scanWith(async () =>
    summary({ score: 10, findings: [{ type: "some-future-type", severity: "low", count: 1 }] })
  );

  assert.equal(part(nodes["findings-list"].children[0], "finding-type"), "some-future-type");
});

// Hard boundary #4: an empty list must not read as a clean bill of health.
test("no findings says so without calling the page safe", async () => {
  const nodes = await scanWith(async () => summary());
  const message = nodes["findings-list"].children[0].textContent;

  assert.match(message, /That doesn't mean the page is safe\./);
  assert.doesNotMatch(message.replace("doesn't mean the page is safe", ""), /\bsafe\b/i);
});

test("a kept report is offered, and opens the report page for that tab", async () => {
  const nodes = await scanWith(async () =>
    summary({ score: 10, findings: [{ type: "new-tab-opener-access", severity: "low", count: 1 }] })
  );

  assert.equal(nodes["report-button"].hidden, false);
  assert.match(nodes["findings-note"].textContent, /not proof of harm/);

  nodes["report-button"].handlers.click();
  assert.deepEqual(nodes.opened, ["chrome-extension://abc/report/report.html?tab=7"]);
});

test("a kept report is offered even when nothing was found", async () => {
  const nodes = await scanWith(async () => summary());

  assert.equal(nodes["report-button"].hidden, false);
  assert.equal(nodes["findings-note"].hidden, true);
});

test("no report offered for a private window or a failed save, and the note says why", async () => {
  const privateNodes = await scanWith(async () => summary({ report: "private-window" }));
  const failedNodes = await scanWith(async () => summary({ report: "not-saved" }));

  for (const nodes of [privateNodes, failedNodes]) {
    assert.equal(nodes["report-button"].hidden, true);
    nodes["report-button"].handlers.click();
    assert.deepEqual(nodes.opened, []);
  }
  assert.match(privateNodes["findings-note"].textContent, /private windows/);
  assert.match(failedNodes["findings-note"].textContent, /couldn't be kept/);
});

test("pages with no host fall back to their protocol, never a blank line", async () => {
  const fileNodes = await scanWith(async () => summary({ page: { host: "", protocol: "file:" } }));
  const missingNodes = await scanWith(async () => summary({ page: undefined }));

  assert.equal(fileNodes["page-status"].textContent, "file:");
  assert.equal(missingNodes["page-status"].textContent, "Unknown page");
});

test("a failed scan says so on both lines, and offers no report", async () => {
  const errorNodes = await scanWith(async () => ({ type: "scan-error", message: "Unable to contact the page." }));
  const thrownNodes = await scanWith(async () => { throw new Error("no receiver"); });
  const silentNodes = await scanWith(async () => undefined);

  assert.equal(errorNodes["page-status"].textContent, "Not scanned");
  assert.equal(errorNodes.status.textContent, "Unable to contact the page.");
  assert.equal(errorNodes["report-button"].hidden, true);
  // No answer, or a failed request, is said as such (decision 0035).
  for (const nodes of [thrownNodes, silentNodes]) {
    assert.equal(nodes["page-status"].textContent, "Not scanned");
    assert.equal(nodes.status.textContent, "WebSentinel didn't answer. Reloading it from the browser's extensions page may help.");
  }
});

// Decision 0035: a worker that never answers. After 15 seconds, and not
// before, the popup says WebSentinel didn't answer.
test("Scan Page with no answer says so after 15 seconds, and not before", async () => {
  const clock = limitClock((nodes) => nodes.status.textContent);
  const nodes = await scanWith(() => new Promise(() => {}), clock);
  await clock.done;
  assert.deepEqual(clock.seen, { ms: [15000], before: "Sending scan request..." });
  assert.equal(nodes.status.textContent, "WebSentinel didn't answer. Reloading it from the browser's extensions page may help.");
  assert.equal(nodes["page-status"].textContent, "Not scanned");
  assert.equal(nodes["report-button"].hidden, true);
});

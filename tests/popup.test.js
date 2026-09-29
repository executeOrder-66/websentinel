// Tests for extension/popup/popup.js -- which renders, and must not compute.
//
// popup.js is a classic script that reads the DOM and chrome.runtime at load
// time, so it runs here in a node:vm sandbox with a fake of each. The fake
// DOM is only as rich as popup.js needs; the popup's real rendering is
// checked by the browser smoke tests in docs/phases.md.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { EXTENSION_ROOT } from "./helpers/content-script-sandbox.js";

const POPUP_SOURCE = readFileSync(path.join(EXTENSION_ROOT, "popup/popup.js"), "utf8");
const INITIAL_PAGE_STATUS = readFileSync(path.join(EXTENSION_ROOT, "popup/popup.html"), "utf8")
  .match(/<p id="page-status">([^<]*)<\/p>/)[1];

function fakeElement() {
  return {
    textContent: "",
    hidden: false,
    className: "",
    children: [],
    handlers: {},
    addEventListener(type, handler) { this.handlers[type] = handler; },
    appendChild(child) { this.children.push(child); },
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; }
  };
}

// Loads popup.js, clicks Scan Page, and returns the DOM it rendered into.
async function scanWith(sendMessage) {
  const nodes = {
    "scan-button": fakeElement(),
    "page-status": fakeElement(),
    status: fakeElement(),
    "findings-section": fakeElement(),
    "findings-list": fakeElement()
  };
  nodes["page-status"].textContent = INITIAL_PAGE_STATUS;

  vm.runInContext(
    POPUP_SOURCE,
    vm.createContext({
      console: { ...console, error() {} },
      document: { getElementById: (id) => nodes[id], createElement: fakeElement },
      chrome: { runtime: { sendMessage } }
    })
  );

  await nodes["scan-button"].handlers.click();
  return nodes;
}

function observations(overrides = {}) {
  return {
    page: { host: "youtube.com", protocol: "https:" },
    elementCount: 1,
    links: [{}],
    buttons: [{}, {}],
    forms: [{}],
    iframes: [],
    ...overrides
  };
}

function part(findingItem, className) {
  return findingItem.children.find((child) => child.className === className).textContent;
}

test("before any scan, the page line says it hasn't been scanned", () => {
  assert.equal(INITIAL_PAGE_STATUS, "Not scanned yet");
});

test("after a scan: page host, singular/plural counts, and the score", async () => {
  const nodes = await scanWith(async () => ({
    observations: observations(),
    findings: [],
    risk: { score: 0 }
  }));

  assert.equal(nodes["page-status"].textContent, "youtube.com");
  assert.equal(
    nodes.status.textContent,
    "Observed 1 element, 1 link, 2 buttons, 1 form, 0 iframes. Risk score: 0/100."
  );
});

test("a finding renders its label, severity, count, and reasons", async () => {
  const nodes = await scanWith(async () => ({
    observations: observations(),
    findings: [
      { type: "new-tab-opener-access", severity: "low", score: 10, count: 1, reasons: ["Reason A"] },
      { type: "suspicious-url-structure", severity: "high", score: 40, count: 9, reasons: ["B", "C"] }
    ],
    risk: { score: 50 }
  }));

  const [single, several] = nodes["findings-list"].children;

  assert.equal(part(single, "finding-type"), "New tab can reach back to this page");
  assert.equal(part(single, "finding-severity"), "Severity: low");
  assert.equal(part(single, "finding-count"), "Matched 1 element on this page.");
  assert.equal(part(several, "finding-count"), "Matched 9 elements on this page.");
  assert.equal(several.children.find((c) => c.className === "finding-reasons").children.length, 2);
});

test("an unknown finding type falls back to its raw type rather than vanishing", async () => {
  const nodes = await scanWith(async () => ({
    observations: observations(),
    findings: [{ type: "some-future-type", severity: "low", score: 10, count: 1, reasons: [] }],
    risk: { score: 10 }
  }));

  assert.equal(part(nodes["findings-list"].children[0], "finding-type"), "some-future-type");
});

// Hard boundary #4: an empty list must not read as a clean bill of health.
test("no findings says so without calling the page safe", async () => {
  const nodes = await scanWith(async () => ({ observations: observations(), findings: [], risk: { score: 0 } }));
  const message = nodes["findings-list"].children[0].textContent;

  assert.match(message, /not the same as the page being safe/);
  assert.doesNotMatch(message.replace("not the same as the page being safe", ""), /\bsafe\b/i);
});

test("pages with no host fall back to their protocol, never a blank line", async () => {
  const fileNodes = await scanWith(async () => ({
    observations: observations({ page: { host: "", protocol: "file:" } }),
    findings: [],
    risk: { score: 0 }
  }));
  const missingNodes = await scanWith(async () => ({
    observations: observations({ page: undefined }),
    findings: [],
    risk: { score: 0 }
  }));

  assert.equal(fileNodes["page-status"].textContent, "file:");
  assert.equal(missingNodes["page-status"].textContent, "Unknown page");
});

test("a failed scan says so on both lines", async () => {
  const errorNodes = await scanWith(async () => ({ type: "scan-error", message: "Unable to contact the page." }));
  const thrownNodes = await scanWith(async () => { throw new Error("no receiver"); });

  assert.equal(errorNodes["page-status"].textContent, "Not scanned");
  assert.equal(errorNodes.status.textContent, "Unable to contact the page.");
  assert.equal(thrownNodes["page-status"].textContent, "Not scanned");
  assert.equal(thrownNodes.status.textContent, "Unable to request a scan.");
});

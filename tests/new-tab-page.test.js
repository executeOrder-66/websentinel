// Regression test over tests/fixtures/new-tab-page.html's cases, which live
// in tests/fixtures/new-tab-cases.js so the page and this test read the
// same definitions (decision 0004 §3).
//
// The browser builds a case from the definitions and a person presses on
// it; here each case's elements become fake elements, each press becomes
// the trusted (or, for "wait", forged) events the browser would deliver,
// and the worker's tab-opened message is sent when the case says a tab
// opens. Then the real observer's log goes through the real
// collectFindings(). Whether a tab really opens, and which events the
// browser really sends, is what the Brave smoke test checks.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  loadScannerScripts,
  evaluate,
  fakeDocument,
  FakeElement,
  FakeEvent,
  FakeHTMLFormElement,
  FAKE_EXTENSION_ID
} from "./helpers/content-script-sandbox.js";
import { collectFindings } from "../extension/detection/collect-findings.js";

const PAGE_URL = "http://localhost:8000/new-tab-page.html";
const html = readFileSync(new URL("./fixtures/new-tab-page.html", import.meta.url), "utf8");
const casesSource = readFileSync(new URL("./fixtures/new-tab-cases.js", import.meta.url), "utf8");

const casesContext = vm.createContext({});
vm.runInContext(casesSource, casesContext);
const CASES = JSON.parse(JSON.stringify(vm.runInContext("NEW_TAB_CASES", casesContext)));

function fakeElement(tag, attributes = {}) {
  const element =
    tag === "form"
      ? Object.assign(Object.create(FakeHTMLFormElement.prototype), { __attributes: new Map(Object.entries(attributes)) })
      : Object.assign(new FakeElement(), { __attributes: attributes });

  element.__tagName = tag.toUpperCase();
  return element;
}

// The case's elements, each with its parent chain up to <html>, as the page
// builds them. A shadow child's parent on the composed path is its host.
function buildCase(testCase) {
  const htmlElement = fakeElement("html");
  const body = Object.assign(fakeElement("body"), { __parent: htmlElement });
  const area = Object.assign(fakeElement("div", { id: "case-area" }), { __parent: body });
  const built = { body };

  for (const spec of testCase.elements) {
    const element = fakeElement(spec.tag, spec.attrs ?? {});
    element.__parent = spec.parent ? built[spec.parent] : area;

    if (spec.tag === "form") {
      for (const name of spec.clobber ?? []) {
        Object.defineProperty(element, name, { value: fakeElement("input", { type: "hidden", name }) });
      }
    }

    if (spec.tag === "button" || spec.tag === "input") {
      let owner = element.__parent;
      while (owner && owner.__tagName !== "FORM") owner = owner.__parent;
      Object.assign(element, { type: spec.attrs?.type ?? "submit", form: owner ?? null });
    }

    built[spec.id] = element;
  }

  return built;
}

function pathOf(element) {
  const path = [];
  for (let node = element; node; node = node.__parent) path.push(node);
  return [...path, { nodeName: "#document" }, { window: true }];
}

function event(type, path, fields = {}) {
  return Object.assign(new FakeEvent(), {
    type,
    isTrusted: true,
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    __path: path,
    ...fields
  });
}

// What the browser delivers for each way of pressing (decision 0004 §2).
// For a plain press, the click goes to the element the press and the
// release share. When the page opens a tab on mousedown, the release isn't
// on the pressed element: in Brave (2026-10-12, case page-wide) the click
// after a press on the same-tab link landed on <html>, so that's modelled
// for every press in a document-mousedown case.
const EVENTS = {
  press: (path, testCase) => [
    event("pointerdown", path),
    event("click", testCase.handler === "document-mousedown" ? path.slice(-3) : path)
  ],
  middle: (path) => [event("pointerdown", path, { button: 1 })],
  modified: (path) => [event("pointerdown", path, { ctrlKey: true }), event("click", path, { ctrlKey: true })],
  "context-menu": (path) => [event("pointerdown", path, { button: 2 })],
  key: (path) => [event("keydown", path, { button: undefined })],
  wait: (path) => [event("pointerdown", path, { isTrusted: false }), event("click", path, { isTrusted: false })]
};

function runPress(testCase, press) {
  const listeners = {};
  const messageListeners = [];
  const built = buildCase(testCase);
  const base = testCase.base ? fakeElement("base", { target: testCase.base }) : null;
  const sandbox = loadScannerScripts({
    location: new URL(`${PAGE_URL}?case=${testCase.id}`),
    // A fixed clock: the press and the tab are logged in the same instant,
    // so every age is 0 ms however busy the machine is. The real clock
    // gave 1 ms once, with the full suite running (2026-10-20).
    performance: { now: () => 1000 },
    HTMLFormElement: FakeHTMLFormElement,
    chrome: { runtime: { id: FAKE_EXTENSION_ID, onMessage: { addListener: (listener) => messageListeners.push(listener) } } },
    window: {
      addEventListener: (type, listener) => (listeners[type] ??= []).push(listener)
    },
    document: Object.assign(fakeDocument({ url: `${PAGE_URL}?case=${testCase.id}` }), {
      __querySelector: (selector) => (selector === "base[target]" ? base : null)
    })
  });

  for (const pressEvent of EVENTS[press.how](pathOf(built[press.on]), testCase)) {
    for (const listener of listeners[pressEvent.type] ?? []) listener(pressEvent);
  }
  if (press.opensTab) {
    for (const listener of messageListeners) listener({ type: "tab-opened-from-here" }, { id: FAKE_EXTENSION_ID }, () => {});
  }

  return collectFindings({ newTabs: evaluate(sandbox, "newTabsOpenedFromThisPage()") });
}

test("the page loads the case definitions before its own script", () => {
  assert.ok(html.indexOf('src="new-tab-cases.js"') < html.indexOf("const chosen ="));
});

test("every case is well formed", () => {
  const handlers = ["document-mousedown", "document-keydown", "button-click", "forged", null];

  for (const testCase of CASES) {
    const ids = testCase.elements.map((element) => element.id);
    assert.ok(handlers.includes(testCase.handler), testCase.id);
    assert.ok(testCase.presses.length > 0, testCase.id);
    for (const press of testCase.presses) {
      assert.ok(press.on === "body" || ids.includes(press.on), `${testCase.id}: ${press.on}`);
      assert.ok(Object.keys(EVENTS).includes(press.how), `${testCase.id}: ${press.how}`);
      assert.ok(["medium", "low", "none"].includes(press.expected), `${testCase.id}: ${press.expected}`);
    }
  }
  // More presses that must report nothing than ones that must report.
  const presses = CASES.flatMap((testCase) => testCase.presses);
  assert.ok(presses.filter((press) => press.expected === "none").length > presses.length / 2);
});

for (const testCase of CASES) {
  for (const press of testCase.presses) {
    test(`case "${testCase.id}", ${press.how} on ${press.on}: ${press.expected === "none" ? "no finding" : `one ${press.expected} finding`}`, () => {
      const findings = runPress(testCase, press);

      if (press.expected === "none") {
        assert.deepEqual(findings, []);
        return;
      }

      assert.deepEqual(
        findings.map(({ type, severity, count }) => ({ type, severity, count })),
        [{ type: "new-tab-after-press", severity: press.expected, count: 1 }]
      );
    });
  }
}

test("the findings' reasons describe the press", () => {
  const byId = Object.fromEntries(CASES.map((c) => [c.id, c]));
  const [onText, onLink] = byId["page-wide"].presses;

  assert.deepEqual(runPress(byId["page-wide"], onText)[0].reasons, [
    'A new tab opened within 0 ms of a click on some text on this page.',
    "That click wasn't on a link, button or form field.",
    "This shows only the timing, not what opened the tab."
  ]);
  assert.equal(runPress(byId["page-wide"], onLink)[0].reasons[1], "That click was on a link that opens in this same tab.");
  assert.equal(
    runPress(byId["key-anywhere"], byId["key-anywhere"].presses[0])[0].reasons[0],
    'A new tab opened within 0 ms of a key press on this page.'
  );
});
